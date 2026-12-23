// The camera and OCR never leave the browser. Only a category and league go to /prices.
(() => {
  const root = by("scanner"),
    video = by("scanVideo"),
    league = by("scanLeague"),
    status = by("scanStatus"),
    start = by("scanStart"),
    text = by("scanText"),
    quote = by("scanQuote"),
    frame = by("scanFrame"),
    overlay = by("scanOverlay"),
    result = by("scanResult");
  const { e, icon, name } = BuildUI;
  const normalize = (s) =>
    BuildKit.normal(s)
      .replace(/[^а-яa-z0-9]+/g, " ")
      .trim();
  const entries = [],
    prices = new Map();
  for (const option of by("filters").elements.league.options)
    league.add(option.cloneNode(true));
  const saved = read("scan-league");
  if ([...league.options].some((o) => o.value === saved)) league.value = saved;

  async function catalog() {
    await BuildImport.load();
    if (entries.length) return;
    const { bases, uniques } = BuildKit.db();
    function add(table, kind) {
      for (const item of Object.values(table)) {
        for (const title of new Set([item.ru, item.en].filter(Boolean))) {
          entries.push({ kind, item, key: normalize(title) });
        }
      }
    }
    add(uniques, "unique");
    add(bases, "base");
    add(
      Object.entries(LOOT_BASES["Stackable Currency"]).map(([en, ru]) => ({
        ru,
        en,
      })),
      "currency",
    );
    entries.sort((a, b) => b.key.length - a.key.length);
  }

  // One misread letter is common on a TV. Only allow it on long whole lines.
  function near(a, b) {
    if (a.length < 8 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return (
      a.slice(i + (a.length >= b.length ? 1 : 0)) ===
      b.slice(i + (b.length >= a.length ? 1 : 0))
    );
  }
  function identify(raw) {
    const rows = raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 65);
    const lines = rows.map(normalize);
    const matches = [];
    for (const [index, line] of lines.entries()) {
      if (!line || line.length > 75) continue;
      const padded = " " + line + " ";
      let hit = entries.find((x) => x.key === line);
      if (!hit)
        hit = entries.find(
          (x) =>
            x.key.length >= 6 &&
            padded.includes(" " + x.key + " ") &&
            (x.kind === "base" || line.length <= x.key.length + 14),
        );
      if (!hit) hit = entries.find((x) => near(x.key, line));
      if (hit) matches.push({ ...hit, index });
    }
    const unique = matches.find((m) => m.kind === "unique");
    const currency = matches.find((m) => m.kind === "currency");
    const db = BuildKit.db();
    const baseHit = matches.find(
      (m) =>
        m.kind === "base" &&
        (!unique || (m.index > unique.index && m.index <= unique.index + 2)),
    );
    if (!unique && !baseHit && !currency) return;
    const hit = unique || currency || baseHit;
    const base = unique ? db.bases[unique.item.base] : hit.item;
    if (!base) return;
    const exactBase =
      !unique ||
      (baseHit?.item.en === base.en &&
        !/руннокован|runeforged|runemastered|рунного мастера/i.test(
          rows[baseHit.index],
        ));
    const after = (unique && baseHit ? baseHit.index : hit.index) + 1;
    const stats = [];
    for (let line of rows.slice(after, after + 20)) {
      if (/сравнить|compare|инвентарь|inventory/i.test(line)) break;
      if (
        /[а-яё]{3}/i.test(raw) &&
        /[а-яё]{3}/i.test(rows[hit.index]) &&
        !/[а-яё]{3}/i.test(line)
      )
        continue;
      line = line
        .replace(
          /^\d\s+(?=Энергетический|Требуется|Requires|Energy Shield|Фокус)/i,
          "",
        )
        .replace(/^(?:[а-яa-z|*]\s+){1,2}(?=[+\d])/i, "")
        .replace(/Энергетический шит/i, "Энергетический щит")
        .replace(/^[^а-яёa-z+\d%-]+/i, "")
        .replace(/\s+[а-яa-z|]$/i, "");
      if (
        unique &&
        stats.length &&
        !/\d|осквернено|corrupted/i.test(line) &&
        line.length > 12 &&
        /[.,!]$/.test(line)
      )
        break;
      if (
        (/\d/.test(line) && /[а-яёa-z]{3}/i.test(line)) ||
        /осквернено|corrupted/i.test(line)
      )
        stats.push(line);
    }
    const corrupted = /осквернено|corrupted/i.test(raw);
    return {
      kind: hit.kind,
      item: hit.item,
      base,
      stats,
      exactBase,
      corrupted,
    };
  }

  function category({ kind, base }) {
    if (kind === "currency") return "Currency";
    if (kind !== "unique") return null;
    if (["Belt", "Amulet", "Ring"].includes(base.type))
      return "UniqueAccessories";
    if (["Flask", "Charm", "Jewel"].includes(base.type))
      return "Unique" + base.type + "s";
    if (
      [
        "Focus",
        "Helmet",
        "Body Armour",
        "Gloves",
        "Boots",
        "Shield",
        "Quiver",
      ].includes(base.type)
    )
      return "UniqueArmours";
    return "UniqueWeapons";
  }
  function tradeLink(found) {
    const query = {
      status: { option: "securable" },
      type: found.base.en,
      stats: [{ type: "and", filters: [] }],
    };
    if (found.kind === "unique") {
      query.name = found.item.en;
      if (!found.exactBase) delete query.type;
    }
    return (
      "https://www.pathofexile.com/trade2/search/poe2/" +
      encodeURIComponent(league.value) +
      "?q=" +
      encodeURIComponent(JSON.stringify({ query, sort: { price: "asc" } }))
    );
  }
  async function market(kind) {
    const url = "/prices/" + encodeURIComponent(league.value) + "/" + kind;
    const cached = prices.get(url);
    if (cached && Date.now() < cached.until) return cached.promise;
    const promise = fetch(url, { signal: AbortSignal.timeout(12000) }).then(
      async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      },
    );
    prices.set(url, { promise, until: Date.now() + 300000 });
    try {
      return await promise;
    } catch (err) {
      prices.delete(url);
      throw err;
    }
  }
  let current = null,
    request = 0;
  async function estimate() {
    const id = ++request,
      found = current;
    if (!found) return;
    const kind = category(found);
    by("scanTrade").href = tradeLink(found);
    by("scanAsk").textContent = "";
    function message(short, detail) {
      by("scanPrice").textContent = short;
      quote.textContent = detail;
    }
    if (!kind)
      return message(
        "Сравнить",
        "Цена зависит от свойств. Сравните предметы на той же базе вручную.",
      );
    if (!found.exactBase)
      return message(
        "Уточните базу",
        "Поместите в рамку обе строки названия. У разных баз разные цены.",
      );
    if (location.protocol === "file:")
      return message("Нет сети", "Актуальные цены доступны на сайте.");
    message("Ищу цену…", "Проверяю цены в лиге " + league.value + "…");
    try {
      const data = await market(kind);
      if (id !== request) return;
      const rows = data.lines.filter(
        (r) =>
          r.name === found.item.en &&
          (kind === "Currency" ||
            (r.base === found.base.en && r.corrupted === found.corrupted)),
      );
      const row = rows[0];
      if (rows.length !== 1 || row.variant || !(row.value > 0))
        return message(
          "Нет оценки",
          "Нет однозначной цены для этого варианта в выбранной лиге.",
        );
      let unit = data.primary,
        value = row.value;
      if (
        (value < 1 || found.item.en === "Divine Orb") &&
        data.rates.exalted &&
        found.item.en !== "Exalted Orb"
      ) {
        value *= data.rates.exalted;
        unit = "exalted";
      }
      const label =
        { divine: "div", exalted: "ex", chaos: "chaos" }[unit] || unit;
      const amount =
        value.toLocaleString("ru-RU", {
          maximumSignificantDigits: value < 1 ? 2 : 3,
        }) +
        " " +
        label;
      const ask =
        kind !== "Currency" &&
        row.listings >= 10 &&
        unit === "exalted" &&
        value >= 0.5
          ? "Можно выставить за " +
            Math.round(value).toLocaleString("ru-RU") +
            " ex"
          : "";
      by("scanPrice").textContent = "≈ " + amount;
      by("scanAsk").textContent = ask.replace(
        "Можно выставить за",
        "Выставить за",
      );
      const checked = new Date(data.checked * 1000).toLocaleString("ru-RU", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
      const detail =
        kind === "Currency"
          ? "Биржевой курс за единицу"
          : "Объявлений: " + row.listings + " · Без поправки на свойства";
      quote.innerHTML =
        "<b>" +
        e(ask || "Ориентир ≈ " + amount) +
        "</b>" +
        (ask ? "Ориентир ≈ " + e(amount) + " · " : "") +
        e(detail) +
        "<small>poe.ninja · " +
        e(league.value) +
        " · " +
        e(checked) +
        "</small>";
    } catch {
      if (id === request)
        message(
          "Нет данных",
          "Не удалось получить цены. Проверьте объявления вручную.",
        );
    }
  }
  league.onchange = () => {
    write("scan-league", league.value);
    estimate();
  };

  function clear() {
    text.setCustomValidity("");
    current = null;
    request++;
    result.hidden = overlay.hidden = true;
    by("scanName").textContent =
      by("scanPrice").textContent =
      by("scanAsk").textContent =
        "";
    by("scanGuide").hidden = false;
    quote.replaceChildren();
    text.value = "";
  }
  function show(found, raw, refresh = true) {
    current = found;
    text.value = raw;
    result.hidden = overlay.hidden = false;
    by("scanGuide").hidden = true;
    const unique = found.kind === "unique";
    by("scanName").textContent = name(found.item);
    by("scanTitle").innerHTML =
      (found.item.icon != null ? icon(found.item) : "") +
      '<div><h2 class="' +
      (unique ? "unique" : "") +
      '">' +
      e(name(found.item)) +
      "</h2>" +
      e(unique ? name(found.base) : found.item.en) +
      "</div>";
    if (window.inlineAssets?.["build-items"]) {
      const sprite = by("scanTitle").querySelector(".bp-icon");
      if (sprite)
        sprite.style.backgroundImage =
          "url(" + window.inlineAssets["build-items"] + ")";
    }
    const stats = by("scanStats");
    stats.replaceChildren();
    for (const line of found.stats) {
      const p = document.createElement("p");
      p.textContent = line;
      stats.append(p);
    }
    if (unique && found.item.explicitRu) {
      const details = document.createElement("details");
      details.innerHTML =
        "<summary>Свойства по каталогу</summary>" + e(found.item.explicitRu);
      stats.append(details);
    }
    if (refresh) estimate();
  }

  let engine, library;
  async function bounded(operation, ms) {
    let timeout;
    try {
      return await Promise.race([
        operation,
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(Error("Timeout")), ms);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
  }
  async function ocr() {
    const path = new URL("assets/ocr", document.baseURI).href;
    if (!window.Tesseract) {
      library ??= new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = path + "/tesseract.min.js";
        script.onload = resolve;
        script.onerror = () => {
          library = null;
          reject(Error());
        };
        document.head.append(script);
      });
      await library;
    }
    const worker = await Tesseract.createWorker("rus+eng", 1, {
      workerPath: path + "/worker.min.js",
      corePath: path,
      langPath: path,
      errorHandler: () => {},
    });
    await worker.setParameters({ tessedit_pageseg_mode: "6" });
    return worker;
  }
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true }),
    thumb = document.createElement("canvas"),
    tiny = thumb.getContext("2d", { willReadFrequently: true });
  thumb.width = 128;
  thumb.height = 96;
  // Match the centered object-fit:cover preview. Never stretch the camera image.
  function crop() {
    const scale = Math.max(
      frame.clientWidth / video.videoWidth,
      frame.clientHeight / video.videoHeight,
    );
    const w = frame.clientWidth / scale,
      h = Math.min(frame.clientHeight / scale, w * 0.75);
    return [(video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h];
  }
  function sample() {
    tiny.drawImage(video, ...crop(), 0, 0, 128, 96);
    return tiny.getImageData(0, 0, 128, 96).data;
  }
  function difference(a, b) {
    if (!a || !b) return 0;
    let sum = 0;
    for (let y = 4; y < 44; y++)
      for (let x = 10; x < 54; x++) {
        const i = (y * 128 + x) * 8;
        sum += Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i] - b[i]);
      }
    return sum / (40 * 44 * 2);
  }
  // A changed item can occupy only a few rows of an otherwise black panel.
  // Compare the strongest differences, tolerating small handheld translations.
  function changed(a, b) {
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        let pixels = 0,
          bright = 0;
        for (let y = 12; y < 84; y++)
          for (let x = 28; x < 100; x++) {
            const i = (y * 128 + x) * 4,
              j = i + (dy * 128 + dx) * 4;
            if (a[i] + a[i + 1] > 160) bright++;
            if (Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) > 100)
              pixels++;
          }
        if (pixels < Math.max(58, bright * 0.32)) return false;
      }
    return true;
  }

  // Find the two orange lines of a unique title independently of the backdrop.
  // A 720px preview is enough to find text. Only its small bounding box goes to OCR.
  const preview = document.createElement("canvas");
  const pixels = preview.getContext("2d", { willReadFrequently: true });
  preview.width = 720;
  function titleRegion() {
    const area = crop(),
      scale = area[2] / 720;
    const height = Math.round(area[3] / scale);
    if (preview.height !== height) preview.height = height;
    pixels.drawImage(video, ...area, 0, 0, 720, height);
    const width = 360,
      offset = 180,
      end = Math.floor(height * 0.8);
    const d = pixels.getImageData(offset, 0, width, end).data;
    // A tilted screen spreads a divider over many rows. Find its slope by
    // projecting just the amber pixels and maximizing horizontal alignment.
    const points = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 135 && d[i] > d[i + 2] + 55 && d[i] > d[i + 1] + 16)
        points.push(i >> 2);
    }
    if (points.length < 80 || points.length > width * end * 0.4) return;
    let best = 0,
      slope = 0;
    const counts = new Uint16Array(end + 64);
    for (let angle = -14; angle <= 14; angle++) {
      counts.fill(0);
      for (const p of points) {
        const x = p % width,
          y = (p / width) | 0;
        counts[Math.round(y - angle * 0.01 * (x - width / 2)) + 32]++;
      }
      let score = 0;
      for (const n of counts) if (n > 65) score += n * n;
      if (score > best) {
        best = score;
        slope = angle * 0.01;
      }
    }
    const left = new Int16Array(end).fill(width),
      right = new Int16Array(end);
    counts.fill(0);
    for (const p of points) {
      const x = p % width,
        y = Math.round(((p / width) | 0) - slope * (x - width / 2));
      if (y < 0 || y >= end) continue;
      counts[y]++;
      left[y] = Math.min(left[y], x);
      right[y] = Math.max(right[y], x);
    }
    const bands = [];
    for (let y = 0; y < end; y++) {
      if (counts[y] < 9 || counts[y] > width * 0.57 || right[y] - left[y] < 31)
        continue;
      const band = bands.at(-1);
      if (!band || y - band.bottom > 2) {
        bands.push({ top: y, bottom: y, left: left[y], right: right[y] });
      } else {
        band.bottom = y;
        band.left = Math.min(band.left, left[y]);
        band.right = Math.max(band.right, right[y]);
      }
    }
    for (const [i, a] of bands.entries()) {
      const b = bands[i + 1];
      if (!b || a.bottom - a.top < 4 || b.bottom - b.top < 4) continue;
      const step = b.top - a.top;
      if (
        step < 11 ||
        step > 43 ||
        b.top - a.bottom > step * 0.8 ||
        b.bottom - a.top > step * 2.25
      )
        continue;
      // Ignore the decorative flourishes at the sides of the title.
      const columns = new Uint16Array(width);
      for (const p of points) {
        const x = p % width,
          y = ((p / width) | 0) - slope * (x - width / 2);
        if (y >= a.top && y <= b.bottom) columns[x]++;
      }
      const words = [];
      for (let x = 0; x < width; x++) {
        if (columns[x] < 2) continue;
        const word = words.at(-1);
        if (!word || x - word.end > step * 0.9)
          words.push({ start: x, end: x });
        else word.end = x;
      }
      const line = words.sort((a, b) => b.end - b.start - (a.end - a.start))[0];
      if (!line || line.end - line.start < 42) continue;
      const center = offset + (line.start + line.end) / 2;
      const half = Math.min(
        240,
        Math.max(104, (line.end - line.start) / 2 + 20),
      );
      const y = Math.max(0, a.top - 4),
        h = b.bottom - y + 3;
      return {
        area,
        center,
        step,
        scale,
        slope,
        x: center - half,
        y,
        w: 2 * half,
        h,
      };
    }
  }
  function readRegion(box, title) {
    const { area, scale, step, center } = box;
    const half = Math.min(335, Math.max(236, step * 14));
    const x = title ? box.x : Math.max(0, center - half);
    const y = title ? box.y : box.y + box.h + 3;
    const w = title ? box.w : Math.min(720 - x, 2 * half);
    const h = title ? box.h : Math.min(preview.height - y, step * 11);
    const zoom = title ? Math.min(3.3, 40 / step) : Math.min(2, 36 / step);
    canvas.width = Math.round(w * zoom);
    canvas.height = Math.round(h * zoom);
    ctx.setTransform(
      zoom / scale,
      (-box.slope * zoom) / scale,
      0,
      zoom / scale,
      -x * zoom,
      (360 * box.slope - y) * zoom,
    );
    ctx.drawImage(video, ...area, 0, 0, area[2], area[3]);
    ctx.resetTransform();
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height),
      d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      const light = title ? d[i] : Math.max(d[i], d[i + 1], d[i + 2]);
      d[i] = d[i + 1] = d[i + 2] = (190 - light) * 5;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }
  function prepare() {
    const area = crop();
    // Keep the fallback bounded too. Ignore side panels and inventory slots.
    canvas.width = 840;
    canvas.height = Math.round((canvas.width * area[3]) / area[2]);
    ctx.drawImage(
      video,
      area[0] + area[2] * 0.14,
      area[1] + area[3] * 0.08,
      area[2] * 0.72,
      area[3] * 0.72,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height),
      d = image.data;

    // Bright coloured letters on a dark tooltip, including blue modifiers.
    for (let i = 0; i < d.length; i += 4) {
      const light = Math.max(d[i], d[i + 1], d[i + 2]);
      d[i] = d[i + 1] = d[i + 2] = (190 - light) * 5;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  let resume,
    opening = false,
    stream,
    session = 0,
    timer,
    previous,
    reference,
    busy = false,
    stable = 0,
    last = 0;
  function stop() {
    session++;
    opening = false;
    resume?.reject(Error());
    resume = null;
    clearInterval(timer);
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
    canvas.width = preview.height = 0;
    tiny.clearRect(0, 0, thumb.width, thumb.height);
    previous = reference = null;
    busy = false;
    last = stable = 0;
    by("scanPrompt").hidden = false;
    start.textContent = "Включить камеру";
    start.classList.add("gold");
    for (const old of [engine, detailEngine])
      old?.then((w) => w.terminate()).catch(() => {});
    detailBusy = false;
    engine = detailEngine = null;
  }
  function close() {
    stop();
    clear();
    by("scanEdit").open = false;
  }
  const aim = "Наведите рамку на название и свойства предмета.";
  // Keep the title reader available while a slower pass reads modifiers.
  // At most one detail job can run. Obsolete frames never queue behind it.
  let detailEngine,
    detailBusy = false;
  const nextItem = "Наведите камеру на следующий предмет.";
  async function details(id, shot, box, heading, item) {
    if (detailBusy) return;
    detailBusy = true;
    try {
      detailEngine ??= ocr();
      const reader = await bounded(detailEngine, 30000);
      if (id !== session || item !== current || changed(shot, sample())) return;
      const image = box ? readRegion(box, false) : prepare();
      const { data } = await bounded(reader.recognize(image), 15000);
      if (id !== session || item !== current || changed(shot, sample())) return;
      const raw = heading + "\n" + data.text;
      const found = identify(raw);
      if (item) {
        if (found?.item !== item.item) return;
        show(found, raw, item.corrupted !== found.corrupted);
      } else if (
        found &&
        (found.stats.length ||
          found.kind === "currency" ||
          (found.kind === "unique" && found.exactBase))
      ) {
        reference = shot;
        show(found, raw);
      } else {
        status.textContent = "Поднесите телефон ближе и держите ровно.";
        return;
      }
      status.textContent = found.exactBase
        ? nextItem
        : "Держите обе строки названия в рамке.";
    } catch {
      if (id === session && current === item)
        status.textContent =
          "Не удалось прочитать свойства. Наведите камеру ещё раз.";
    } finally {
      if (id === session) detailBusy = false;
    }
  }
  async function tick(id, worker) {
    if (id !== session || video.readyState < 2 || !frame.clientWidth) return;
    const now = performance.now(),
      shot = sample();
    const movement = difference(previous, shot);
    previous = shot;
    if (movement > 26) stable = 0;
    else stable++;
    if (reference && changed(reference, shot)) {
      reference = null;
      last = 0;
      clear();
      status.textContent = aim;
    }
    if (
      busy ||
      !stable ||
      (last && now - last < (current?.exactBase ? 850 : 120))
    )
      return;
    busy = true;
    last = now;
    try {
      const box = titleRegion();
      if (box) {
        if (!current) status.textContent = "Читаю название…";
        const { data } = await bounded(
          worker.recognize(readRegion(box, true)),
          6000,
        );
        if (id !== session || changed(shot, sample())) return;
        const found = identify(data.text);
        if (found?.kind === "unique" && found.exactBase) {
          reference = shot;
          if (current?.item !== found.item || !current.exactBase) {
            show(found, data.text);
            status.textContent = "Читаю характеристики…";
          }
          if (!current.stats.length) details(id, shot, box, data.text, current);
          return;
        }
      }
      if (stable >= 3 && !detailBusy && (!current || !current.exactBase)) {
        if (current) {
          clear();
          reference = null;
        }
        details(id, shot, null, "", null);
      }
    } catch {
      if (id !== session) return;
      close();
      status.textContent =
        "Не удалось прочитать кадр. Включите камеру ещё раз.";
    } finally {
      if (id === session) busy = false;
    }
  }
  async function open() {
    close();
    const id = session;
    root.scrollTop = 0;
    if (
      location.protocol === "file:" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      status.textContent =
        "Для камеры откройте https://nepoe2.ru/?tab=scan или localhost.";
      return;
    }
    opening = true;
    start.classList.remove("gold");
    start.textContent = "Выключить камеру";
    status.textContent = "Разрешите доступ к задней камере.";
    engine = ocr();
    const ready = bounded(Promise.all([engine, catalog()]), 60000);
    ready.catch(() => {});
    try {
      const acquired = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
      });
      if (id !== session) {
        acquired.getTracks().forEach((t) => t.stop());
        return;
      }
      opening = false;
      stream = acquired;
      stream.getVideoTracks()[0].onended = () => {
        if (id !== session) return;
        close();
        status.textContent = "Камера отключена. Включите её, чтобы продолжить.";
      };
      video.muted = true;
      video.srcObject = stream;
      try {
        await video.play();
      } catch (err) {
        if (id !== session) return;
        if (err.name !== "NotAllowedError") throw err;
        // WebKit can require a user gesture for inline playback on a direct link.
        status.textContent =
          "Нажмите «Показать видео», чтобы начать сканирование.";
        start.textContent = "Показать видео";
        await new Promise((resolve, reject) => {
          resume = { resolve, reject };
        });
        start.textContent = "Выключить камеру";
      }
      if (id !== session) return;
      by("scanPrompt").hidden = true;
      status.textContent = "Загружаю распознавание…";
      const [worker] = await ready;
      if (id !== session) return;
      status.textContent = aim;
      tick(id, worker);
      timer = setInterval(() => tick(id, worker), 90);
    } catch (err) {
      if (id !== session) return;
      const playing = !!stream;
      close();
      status.textContent =
        err.name === "NotAllowedError"
          ? "Разрешите камеру в настройках сайта и повторите попытку."
          : playing
            ? "Не удалось загрузить распознавание. Проверьте соединение."
            : "Камера недоступна. Проверьте, не занята ли она.";
    }
  }
  start.onclick = () => {
    if (resume) {
      const { resolve, reject } = resume;
      resume = null;
      video.play().then(resolve, reject);
    } else if (stream || opening) {
      stop();
      overlay.hidden = true;
      status.textContent = "Камера выключена.";
    } else open();
  };
  by("scanEdit").ontoggle = () => {
    if (by("scanEdit").open) {
      stop();
      overlay.hidden = true;
      status.textContent = "Камера выключена на время правки.";
    }
  };
  text.oninput = () => text.setCustomValidity("");
  by("scanCheck").onclick = async () => {
    const id = session,
      raw = text.value;
    try {
      await catalog();
      if (id !== session) return;
      const found = identify(raw);
      clear();
      text.value = raw;
      if (!found) {
        status.textContent = "Предмет не найден. Проверьте название и базу.";
        text.setCustomValidity(status.textContent);
        text.reportValidity();
        return;
      }
      show(found, raw);
      overlay.hidden = true;
      by("scanEdit").open = false;
      status.textContent = "Оценка по введённому тексту.";
      result.scrollIntoView({ block: "nearest" });
    } catch (err) {
      status.textContent = err.message;
    }
  };
  function suspend() {
    if (!root.hidden) {
      close();
      status.textContent = "Камера выключена. Включите её, чтобы продолжить.";
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspend();
  });
  window.addEventListener("pagehide", suspend);
  window.ItemScanner = { open, close };
})();
