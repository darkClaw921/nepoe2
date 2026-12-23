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
    result = by("scanResult"),
    pin = by("scanPin"),
    compare = by("scanCompare"),
    panel = by("scanMarket"),
    matches = by("scanMatches");
  const { e, icon, name } = BuildUI;
  const normalize = (s) =>
    BuildKit.normal(s)
      .replace(/[^а-яa-z0-9]+/g, " ")
      .trim();
  const entries = [],
    prices = new Map(),
    baseNames = new Map(),
    uniqueNames = new Map();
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
    for (const base of Object.values(bases)) baseNames.set(base.en, base);
    for (const item of Object.values(uniques)) uniqueNames.set(item.en, item);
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
    let base = unique ? db.bases[unique.item.base] : hit.item;
    if (!base) return;
    // The catalog has the normal and Runeforged bases. A Runemastered
    // prefix must not fall through to a substring match on the cheaper base.
    const mastered =
      baseHit &&
      baseHit.item.type === base.type &&
      /рунномастерск|runemastered|рунного мастера/i.test(rows[baseHit.index]);
    if (mastered) {
      base = {
        ...baseHit.item,
        en: "Runemastered " + baseHit.item.en,
        ru: name(baseHit.item) + " (Runemastered)",
      };
    }
    const exactBase =
      !unique ||
      !!mastered ||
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

  function sameItem(a, b) {
    return a?.item === b.item && a.base.en === b.base.en;
  }

  function category({ kind, base }) {
    if (kind === "currency") return "Currency";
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
  // Trade's "similar items" link carries the query itself, gzip + base64url.
  // Prepare the href before the tap so opening it works on mobile browsers.
  async function tradeLink(link, type, item, corrupted, filters = []) {
    const query = {
      status: { option: "securable" },
      stats: [{ type: "and", filters }],
    };
    if (type) query.type = type;
    if (item) query.name = item;
    if (corrupted != null)
      query.filters = {
        misc_filters: { filters: { corrupted: { option: String(corrupted) } } },
      };
    const url =
      "https://pathofexile2.com/trade/search/poe2/" +
      encodeURIComponent(league.value);
    const fallback =
      url +
      "?q=" +
      encodeURIComponent(JSON.stringify({ query, sort: { price: "asc" } }));
    link.href = fallback;
    try {
      const blob = new Blob([JSON.stringify(query)]);
      const stream = blob.stream().pipeThrough(new CompressionStream("gzip"));
      const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
      const code = btoa(String.fromCharCode(...bytes))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replace(/=+$/, "");
      if (link.getAttribute("href") === fallback) link.href = url + "/" + code;
    } catch {
      // Leave a plain query link on browsers without streaming compression.
    }
  }
  function itemLink(link, found, filters) {
    tradeLink(
      link,
      found.exactBase ? found.base.en : null,
      found.kind === "unique" ? found.item.en : null,
      found.kind === "currency" ? null : found.corrupted,
      filters,
    );
  }

  // Only send numeric thresholds for complete, recognised trade stats when
  // the user follows the optional "or better" link. No free-form OCR text.
  const tradeStats = [
    ["total_life", /^(?:к максимуму здоровья|to maximum life)$/],
    ["total_mana", /^(?:к максимуму маны|to maximum mana)$/],
    ["total_strength", /^(?:к силе|to strength)$/],
    ["total_dexterity", /^(?:к ловкости|to dexterity)$/],
    ["total_intelligence", /^(?:к интеллекту|to intelligence)$/],
    ["total_all_attributes", /^(?:ко всем характеристикам|to all attributes)$/],
    [
      "total_fire_resistance",
      /^% (?:к сопротивлению огню|to fire resistance)$/,
    ],
    [
      "total_cold_resistance",
      /^% (?:к сопротивлению холоду|to cold resistance)$/,
    ],
    [
      "total_lightning_resistance",
      /^% (?:к сопротивлению молнии|to lightning resistance)$/,
    ],
    [
      "total_chaos_resistance",
      /^% (?:к сопротивлению хаосу|to chaos resistance)$/,
    ],
    [
      "total_all_elemental_resistances",
      /^% (?:к сопротивлению всем стихиям|to all elemental resistances)$/,
    ],
    [
      "increased_movement_speed",
      /^% (?:увеличение скорости передвижения|increased movement speed)$/,
    ],
  ];
  function similarLink(found, keepSpace = false) {
    const link = by("scanSimilar"),
      stats = new Map();
    for (const line of found.stats) {
      const hit = /^\+?(\d{1,3})(%?\s+.+)$/.exec(line);
      if (!hit || !Number(hit[1])) continue;
      const stat = hit[2].toLowerCase().trim().replace(/\s+/g, " ");
      const entry = tradeStats.find(([, pattern]) => pattern.test(stat));
      if (!entry) continue;
      const id = "pseudo.pseudo_" + entry[0],
        min = Number(hit[1]);
      if (!stats.has(id) || min > stats.get(id).min)
        stats.set(id, { min, line });
    }
    link.hidden = !stats.size || found.kind === "currency";
    const pending = reading?.item === found;
    by("scanFilter").hidden = link.hidden && !pending && !keepSpace;
    by("scanFilterStatus").textContent = !link.hidden
      ? ""
      : pending
        ? "Читаю свойства для поиска похожих предметов…"
        : "Не удалось подобрать фильтры по свойствам.";
    if (link.hidden) return;
    by("scanThresholds").textContent = [...stats.values()]
      .map((x) => x.line)
      .join(" · ");
    itemLink(
      link,
      found,
      [...stats].map(([id, { min }]) => ({ id, value: { min } })),
    );
  }

  function money(data, row) {
    let unit = data.primary,
      value = row.value;
    if (
      (value < 1 || row.name === "Divine Orb") &&
      data.rates.exalted &&
      row.name !== "Exalted Orb"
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
    return { amount, unit, value };
  }
  function checkedAt(data) {
    return new Date(data.checked * 1000).toLocaleString("ru-RU", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  async function market(kind) {
    const url = "/prices/" + encodeURIComponent(league.value) + "/" + kind;
    const cached = prices.get(url);
    if (cached && Date.now() < cached.until) return cached.promise;
    const began = performance.now();
    const promise = fetch(url, { signal: AbortSignal.timeout(12000) }).then(
      async (r) => {
        record("Котировки · HTTP " + r.status, performance.now() - began);
        if (!r.ok) throw Error();
        return r.json();
      },
    );
    prices.set(url, { promise, until: Date.now() + 300000 });
    try {
      return await promise;
    } catch (err) {
      if (prices.get(url)?.promise === promise) prices.delete(url);
      throw err;
    }
  }
  let current = null,
    request = 0;
  async function estimate() {
    const id = ++request,
      found = current;
    if (!found) return;
    const kind = found.kind === "base" ? null : category(found);
    itemLink(by("scanTrade"), found);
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
      const { amount, value, unit } = money(data, row);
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
      const checked = checkedAt(data);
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
      if (id === request) {
        record("Не удалось получить цену");
        message(
          "Нет данных",
          "Не удалось получить цены. Проверьте объявления вручную.",
        );
      }
    }
  }
  league.onchange = () => {
    write("scan-league", league.value);
    estimate();
  };

  function comparisons(found, data) {
    const groups = [
      ["Этот предмет", []],
      ["Другие варианты", []],
      ["Уникальные на той же базе", []],
      ["Другие предметы того же типа", []],
    ];
    for (const row of data.lines) {
      if (!(row.listings > 0 && row.value > 0 && row.base)) continue;
      const sameName = found.kind === "unique" && row.name === found.item.en;
      const sameBase = row.base === found.base.en;
      const base = baseNames.get(row.base);
      const sameType =
        (base || baseNames.get(row.base.replace(/^Runemastered /, "")))
          ?.type === found.base.type;
      if (!sameName && !sameBase && !sameType) continue;
      const exact =
        sameName &&
        sameBase &&
        found.exactBase &&
        row.corrupted === found.corrupted &&
        !row.variant;
      const group = exact ? 0 : sameName ? 1 : sameBase ? 2 : 3;
      groups[group][1].push({ row, base, item: uniqueNames.get(row.name) });
    }
    for (const [index, [title, rows]] of groups.entries()) {
      if (!rows.length) continue;
      const heading = document.createElement("h3");
      heading.textContent = title;
      matches.append(heading);
      // Prefer liquid alternatives. Never use their prices for the scanned item.
      if (index === 3) rows.sort((a, b) => b.row.listings - a.row.listings);
      const shown = index === 3 ? rows.slice(0, 8) : rows;
      shown.sort((a, b) => a.row.value - b.row.value);
      for (const { row, item, base } of shown) {
        const a = document.createElement("a");
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        const variant = [
          name(base) || row.base,
          row.variant,
          row.corrupted && "Осквернено",
        ]
          .filter(Boolean)
          .join(" · ");
        a.innerHTML =
          (item?.icon != null ? icon(item) : "") +
          "<span>" +
          e(name(item) || row.name) +
          "<small>" +
          e(variant) +
          "</small></span>" +
          "<b>≈ " +
          e(money(data, row).amount) +
          " ↗<small>" +
          e(row.listings.toLocaleString("ru-RU")) +
          " объявл.</small></b>";
        tradeLink(a, row.base, row.name, row.corrupted);
        matches.append(a);
      }
    }
    if (!matches.children.length)
      matches.textContent =
        "В этой лиге подходящих котировок нет. Проверьте объявления на PoE Trade.";
  }

  let comparison = 0,
    comparedData = null;
  async function compareMarket() {
    if (!current) return;
    hold();
    comparedData = null;
    const found = current,
      id = ++comparison,
      source = by("scanSource");
    by("scanSelection").textContent =
      name(found.item) +
      (found.kind === "unique" && found.exactBase
        ? " · " + name(found.base)
        : "");
    itemLink(by("scanOffers"), found);
    similarLink(found);
    by("scanOffers").textContent =
      found.kind === "base"
        ? "Объявления на этой базе ↗"
        : "Объявления на PoE Trade ↗";
    source.textContent = league.value;
    matches.textContent = "Загружаю цены…";
    if (!panel.open) panel.showModal();
    by("scanMarketScroll").scrollTop = 0;
    record("Открыто сравнение");
    if (location.protocol === "file:") {
      matches.textContent = "Для сравнения цен откройте сканер на сайте.";
      return;
    }
    try {
      const data = await market(category(found));
      if (id !== comparison || found !== current || !panel.open) return;
      source.textContent =
        "poe.ninja · " + league.value + " · " + checkedAt(data);
      matches.replaceChildren();
      if (found.kind === "currency") {
        const row = data.lines.find(
          (r) => r.name === found.item.en && r.value > 0,
        );
        matches.textContent = row
          ? "Курс за единицу ≈ " + money(data, row).amount
          : "Для этой валюты нет курса.";
      } else {
        const hint =
          found.kind === "base"
            ? "Для редких вещей сравните свойства на PoE Trade. Ниже цены уникальных предметов."
            : "Цены по группам объявлений. Нажмите на строку, чтобы открыть лоты на PoE Trade.";
        source.append(document.createElement("br"), hint);
        comparedData = data;
        comparisons(found, data);
      }
    } catch {
      if (id !== comparison || !panel.open) return;
      record("Ошибка загрузки аналогов");
      matches.textContent =
        "Котировки недоступны. Откройте объявления на PoE Trade.";
    }
  }
  by("scanDismiss").onclick = () => panel.close();
  by("scanContinue").onclick = () => {
    panel.close();
    if (stream) release();
    else open();
  };
  compare.onclick = overlay.onclick = by("scanRelated").onclick = compareMarket;

  // Bounded, in-memory events only. No recognised text, images or identifiers.
  const events = [];
  function record(event, duration) {
    const ms = Math.round(performance.now());
    events.push({
      ms,
      event,
      duration: duration == null ? null : Math.round(duration),
    });
    if (events.length > 80) events.shift();
  }
  function refreshLog() {
    by("scanEvents").textContent =
      events
        .slice(-14)
        .map(
          (r) =>
            (r.ms / 1000).toFixed(1) +
            " с  " +
            r.event +
            (r.duration == null ? "" : " · " + r.duration + " мс"),
        )
        .join("\n") || "Событий пока нет.";
  }
  by("scanLog").ontoggle = by("scanRefresh").onclick = refreshLog;

  function clear() {
    text.setCustomValidity("");
    current = null;
    comparison++;
    comparedData = null;
    if (panel.open) panel.close();
    matches.replaceChildren();
    compare.disabled = pin.disabled = true;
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
    const expanded =
      sameItem(current, found) &&
      by("scanStats").querySelector("details")?.open;
    current = found;
    compare.disabled = false;
    pin.disabled = !stream;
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
      details.open = !!expanded;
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
  const shifts = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6];
  function changed(a, b) {
    let bright = 0;
    for (let y = 12; y < 84; y++)
      for (let i = (y * 128 + 28) * 4; i < (y * 128 + 100) * 4; i += 4)
        if (a[i] + a[i + 1] > 160) bright++;
    const limit = Math.max(58, bright * 0.32);
    for (const dy of shifts)
      shift: for (const dx of shifts) {
        let pixels = 0;
        for (let y = 12; y < 84; y++)
          for (let x = 28; x < 100; x++) {
            const i = (y * 128 + x) * 4,
              j = i + (dy * 128 + dx) * 4;
            if (
              Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) > 100 &&
              ++pixels >= limit
            )
              continue shift;
          }
        return false;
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
  function readRegion(box, title, canvas) {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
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
  let pinned = false,
    revision = 0,
    driftSince = 0,
    candidate = null;
  function setPinned(value) {
    pinned = value;
    revision++;
    candidate = null;
    pin.setAttribute("aria-pressed", String(value));
    pin.textContent = value ? "Продолжить" : "Закрепить";
  }
  function hold() {
    if (!stream || !current || pinned) return;
    setPinned(true);
    overlay.hidden = false;
    status.textContent =
      "Предмет закреплён. Нажмите «Продолжить» для сканирования.";
    record("Предмет закреплён");
  }
  function release() {
    setPinned(false);
    previous = null;
    last = stable = driftSince = 0;
    root.scrollTop = 0;
    status.textContent = aim;
    record("Сканирование продолжено");
  }
  pin.onclick = () => (pinned ? release() : hold());
  // Freeze on touch-down, before a pending recognition can replace a tapped link.
  for (const node of [result, compare, overlay]) {
    node.addEventListener("pointerdown", hold);
  }
  result.addEventListener("focusin", hold);
  root.addEventListener("scroll", () => {
    if (
      root.scrollTop > 64 &&
      result.getBoundingClientRect().top < innerHeight - 100
    )
      hold();
  });

  function stop() {
    if (stream) record("Камера выключена");
    session++;
    setPinned(false);
    driftSince = 0;
    pin.disabled = overlay.hidden = true;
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
    const interrupted = reading && panel.open && reading.item === current;
    reading = null;
    if (interrupted) similarLink(current, true);
    engine = detailEngine = null;
  }
  function close() {
    stop();
    clear();
    by("scanEdit").open = false;
  }
  const aim = "Наведите рамку на название и свойства предмета.";
  // Keep the report while the camera looks elsewhere. Only a positive reading
  // may replace it. A partial base must not erase a recognised unique title.
  function accept(found, raw, shot, elapsed) {
    const same = sameItem(current, found);
    if (same && current.exactBase && !found.exactBase) return false;
    if (!same && current && (!found.exactBase || found.kind === "base")) {
      if (
        current.kind === "unique" &&
        current.base.en === found.base.en &&
        !overlay.hidden
      )
        return false;
      if (!sameItem(candidate, found)) {
        candidate = found;
        return false;
      }
    }
    const recovered = overlay.hidden;
    reference = shot;
    driftSince = 0;
    candidate = null;
    overlay.hidden = false;
    if (!same || (found.exactBase && !current.exactBase)) {
      record("Предмет распознан", elapsed);
      show(found, raw);
      status.textContent = found.exactBase
        ? nextItem
        : "Держите обе строки названия в рамке.";
    } else {
      // A second rare on the same base can have different modifiers.
      if (
        found.stats.length &&
        (recovered ||
          !current.stats.length ||
          current.corrupted !== found.corrupted)
      )
        show(found, raw, current.corrupted !== found.corrupted);
      if (recovered) {
        record("Предмет снова в кадре", elapsed);
        status.textContent = nextItem;
      }
    }
    return true;
  }

  // Keep just the newest title's modifier crop while the slower worker is
  // loading or finishing an older item. Never resample the camera after a tap.
  let detailEngine,
    reading = null,
    detailBusy = false;
  const nextItem =
    "Нажмите «Аналоги» или наведите камеру на следующий предмет.";
  function details(id, shot, box, heading) {
    const job = { id, shot, heading, item: current, rev: revision };
    if (box) {
      if (reading?.item === current || changed(shot, sample())) return;
      job.image = readRegion(box, false, document.createElement("canvas"));
      reading = job;
    }
    if (!detailBusy) readDetails(job);
  }
  async function readDetails(job) {
    const { id, shot, item, image, heading, rev } = job,
      began = performance.now();
    const stale = () =>
      id !== session ||
      item !== current ||
      (rev !== revision && !(pinned && image && revision === rev + 1));
    detailBusy = true;
    try {
      detailEngine ??= ocr();
      const reader = await bounded(detailEngine, 30000);
      if (stale() || (!pinned && changed(shot, sample()))) return;
      const { data } = await bounded(
        reader.recognize(image || prepare()),
        15000,
      );
      if (stale() || (!pinned && changed(shot, sample()))) return;
      const raw = heading + "\n" + data.text;
      const found = identify(raw);
      const elapsed = performance.now() - began;
      if (image) {
        if (!sameItem(found, item) || !found.exactBase) return;
        if (found.stats.length) {
          record("Прочитаны свойства", elapsed);
          const changedPrice = item.corrupted !== found.corrupted;
          // Keep the item reference so a concurrent price lookup still applies.
          item.stats = found.stats;
          item.corrupted = found.corrupted;
          show(item, raw, changedPrice);
          if (changedPrice && panel.open) {
            itemLink(by("scanOffers"), item);
            if (comparedData) {
              matches.replaceChildren();
              comparisons(item, comparedData);
            }
          }
        }
        if (!pinned) status.textContent = nextItem;
      } else if (
        found &&
        (found.stats.length ||
          found.kind === "currency" ||
          (found.kind === "unique" && found.exactBase))
      ) {
        accept(found, raw, shot, elapsed);
      } else if (!current && status.textContent !== adjust) {
        record("Нет совпадения", elapsed);
        status.textContent = adjust;
      }
    } catch {
      if (!stale()) {
        record("Ошибка чтения свойств");
        if (!pinned)
          status.textContent =
            "Не удалось прочитать свойства. Наведите камеру ещё раз.";
      }
    } finally {
      if (id === session) {
        detailBusy = false;
        if (reading === job) {
          reading = null;
          if (panel.open && current === item) similarLink(item, true);
        } else if (reading) {
          if (reading.item === current) readDetails(reading);
          else reading = null;
        }
      }
    }
  }
  const adjust = "Поднесите телефон ближе и держите ровно.";
  async function tick(id, worker) {
    if (id !== session || pinned || video.readyState < 2 || !frame.clientWidth)
      return;
    const now = performance.now(),
      shot = sample(),
      rev = revision;
    const movement = difference(previous, shot);
    previous = shot;
    if (movement > 26) stable = 0;
    else stable++;

    // A single blurred frame used to clear the entire result. Instead, retry
    // the fast title pass immediately and hide only a persistently stale label.
    if (reference && changed(reference, shot)) {
      if (!driftSince) {
        driftSince = now;
        last = 0;
      }
      if (!overlay.hidden && now - driftSince >= 1250) {
        overlay.hidden = true;
        record("Предмет вне кадра");
        status.textContent = "Ищу предмет. Последняя карточка доступна ниже.";
      }
    } else driftSince = 0;
    const tracking = current?.exactBase && !driftSince && !overlay.hidden;
    if (busy || (last && now - last < (tracking ? 850 : stable ? 120 : 260)))
      return;
    busy = true;
    last = now;
    try {
      const box = titleRegion();
      if (box) {
        const { data } = await bounded(
          worker.recognize(readRegion(box, true, canvas)),
          6000,
        );
        if (id !== session || rev !== revision) return;
        const found = identify(data.text);
        if (found?.kind === "unique" && found.exactBase) {
          if (
            (!sameItem(current, found) || overlay.hidden) &&
            changed(shot, sample())
          )
            return;
          const readStats =
            !sameItem(current, found) ||
            !current.stats.length ||
            !current.exactBase ||
            overlay.hidden;
          if (
            accept(found, data.text, shot, performance.now() - now) &&
            readStats
          )
            details(id, shot, box, data.text);
          return;
        }
      }
      if (stable >= 3 && !tracking && !detailBusy) details(id, shot, null, "");
    } catch {
      if (id !== session || rev !== revision) return;
      record("Ошибка чтения кадра");
      stop();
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
        stop();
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
      record("Камера готова");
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
    if (!root.hidden && (stream || opening)) {
      stop();
      status.textContent = "Камера выключена. Включите её, чтобы продолжить.";
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspend();
  });
  window.addEventListener("pagehide", suspend);
  window.ItemScanner = {
    open,
    close,
    diagnostics: () => events.map((r) => ({ ...r })),
  };
})();
