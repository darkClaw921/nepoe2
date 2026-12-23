(() => {
  const market = by("market"),
    form = by("filters"),
    f = form.elements,
    feed = by("listings");
  const lots = new Map(),
    sources = new Map();
  const cats = {
    "weapon.bow": ["Луки", /\bbows?\b|лук[иа]?(?= |$)/iu],
    "weapon.crossbow": ["Арбалеты", /crossbow|арбалет/i],
    "weapon.wand": ["Жезлы", /wand|жезл/i],
    "weapon.sceptre": ["Скипетры", /sceptre|скипетр/i],
    "weapon.staff": ["Посохи", /staves|staff|посох/i],
    "weapon.spear": ["Копья", /spear|копь/i],
    "weapon.dagger": ["Кинжалы", /dagger|кинжал/i],
    "armour.helmet": ["Шлемы", /helm|cap\b|шлем|корона|капюшон/i],
    "armour.chest": ["Нагрудники", /body armour|robe|vest|нагруд|доспех/i],
    "armour.boots": ["Обувь", /boots|greaves|shoes|сапог|ботин|обув|поножи/i],
    "armour.gloves": ["Перчатки", /gloves|gauntlets|mitts|перчат|рукавиц/i],
    "armour.shield": ["Щиты", /shield|щит/i],
    "armour.quiver": ["Колчаны", /quiver|колчан/i],
    "accessory.ring": ["Кольца", /\brings?\b|кольц/i],
    "accessory.amulet": ["Амулеты", /amulet|амулет/i],
    "accessory.belt": ["Пояса", /belt|пояс/i],
    jewel: [
      "Самоцветы",
      /jewel|ruby|sapphire|emerald|самоцвет|рубин|сапфир|изумруд/i,
    ],
    gem: ["Камни умений", /gem|камень|камни/i],
    "map.waystone": ["Путевые камни", /waystone|путев/i],
  };
  const coins = {
    exalted: /exalt|возвыш/i,
    divine: /divine|божествен/i,
    chaos: /chaos|хаос/i,
    regal: /regal|царей/i,
    alch: /alchemy|алхим/i,
    vaal: /vaal|ваал/i,
    mirror: /mirror|зеркал/i,
  };
  for (const [key, [title]] of Object.entries(cats))
    f.category.add(new Option(title, key));
  let paused = false,
    limit = 60,
    watches = read("market-watches") || [];
  const local =
    location.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(location.hostname);
  const el = (p, tag, text, cls = "") => {
    const v = document.createElement(tag);
    v.textContent = text;
    v.className = cls;
    p.append(v);
    return v;
  };
  const norm = (s) =>
    s.toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ").trim();
  const formatTime = (ts) => new Date(ts).toLocaleTimeString("ru-RU");
  let version = -1,
    polling = false,
    issue = "",
    initialized = false;
  const statuses = {
    loading: "Загрузка страницы торговли…",
    verify: "Подтвердите проверку Cloudflare в окне GGG",
    login: "Завершите вход в окне GGG",
    results: "Получены объявления · Live Search не подтверждён",
    live: "Live Search",
    waiting: "Проверьте параметры поиска в окне GGG",
    ready: "Можно включить Live Search",
    starting: "Запуск Live Search…",
    unknown: "Не удалось распознать объявления",
    empty: "По этому запросу нет результатов",
    error: "Проверьте окно GGG или перезапустите поиск",
    failed:
      "Не удалось запустить Chrome. Проверьте установку Chrome и Playwright.",
    rate: "Сайт торговли ограничил запросы. Повторите позже.",
  };
  async function api(action, data = {}) {
    const r = await fetch("/market/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(7000),
    });
    if (!r.ok) throw Error("Сервер торговли недоступен");
    const response = await r.json();
    if (response.error) throw Error(response.error);
    return response;
  }
  async function command(action, data) {
    try {
      await api(action, data);
      await poll();
    } catch (e) {
      toast(e.message);
    }
  }
  async function poll() {
    if (!local || polling) return;
    polling = true;
    try {
      const data = await api("state", { version });
      issue = "";
      if (data.sources) {
        version = data.version;
        sources.clear();
        lots.clear();
        for (const src of data.sources) {
          sources.set(src.tab, src);
          for (const l of src.items) {
            const key = src.tab + ":" + l.id;
            lots.set(key, {
              ...l,
              key,
              tab: src.tab,
              league: src.league,
              live: src.status === "live",
              text: norm(l.name + " " + l.details),
              lines: l.details.split("\n").map(norm),
            });
          }
        }
        render();
      } else status();
    } catch {
      issue = "Нет связи с сервером торговли";
      status();
    } finally {
      polling = false;
    }
  }
  function switchTab(on, loot = false, build = false, scan = false) {
    const tree = !on && !loot && !build && !scan;
    by("scanTab").setAttribute("aria-pressed", scan);
    by("scanner").hidden = !scan;
    if (scan) ItemScanner.open();
    else ItemScanner.close();
    by("build").hidden = !build;
    by("buildTab").setAttribute("aria-pressed", build);
    if (build) window.Planner.show();
    else window.Planner.hide(on ? "trade" : loot ? "loot" : scan ? "scan" : "");
    by("loot").hidden = !loot;
    by("lootTab").setAttribute("aria-pressed", loot);
    if (loot) openLoot();
    market.hidden = !on;
    $("main").hidden = !tree;
    by("treeTab").setAttribute("aria-pressed", tree);
    by("tradeTab").setAttribute("aria-pressed", on);
    if (on) {
      if (!initialized && local) {
        initialized = true;
        setInterval(() => {
          if (!document.hidden || sources.size) poll();
        }, 1100);
      }
      poll();
      render();
    } else if (tree) resize();
  }
  by("scanTab").onclick = () => switchTab(false, false, false, true);
  by("buildTab").onclick = () => switchTab(false, false, true);
  by("lootTab").onclick = () => switchTab(false, true);
  by("treeTab").onclick = () => switchTab(false);
  by("tradeTab").onclick = () => switchTab(true);
  function guide() {
    modal("Отслеживание лотов");
    const box = el(body, "div", "");
    box.id = "guideText";
    const ol = el(box, "ol", "");
    el(
      ol,
      "li",
      "Задайте фильтры и нажмите «Начать отслеживание». Можно запустить до пяти поисков одновременно.",
    );
    el(
      ol,
      "li",
      "Локальный сервер откроет отдельный Chrome для официального сайта GGG и попробует включить Live Search. Если нужен вход или проверка, нажмите «Окно GGG».",
    );
    el(
      ol,
      "li",
      "Дождитесь статуса Live Search. Окно GGG можно свернуть. «К лоту» покажет предмет в исходном поиске.",
    );
    el(
      ol,
      "li",
      "Фильтры ленты применяются сразу. Чтобы изменить запрос на стороне GGG, остановите его и запустите заново. Нажмите «Остановить», чтобы закрыть поиск.",
    );
    el(
      box,
      "p",
      "Планировщик читает только показанные объявления. Он не получает пароль или cookies. После 15 минут без связи с планировщиком поиск закроется.",
    );
  }
  by("guide").onclick = by("showSteps").onclick = guide;
  if (!local) {
    const u = "http://localhost:8722/?tab=trade";
    by("setup").replaceChildren();
    el(by("setup"), "h3", "Торговля доступна на локальном сайте");
    const link = el(by("setup"), "a", "Открыть торговлю");
    link.href = u;
    const start = form.querySelector("[type=submit]");
    start.textContent = "Перейти на сайт";
    start.onclick = (e) => {
      e.preventDefault();
      location.href = u;
    };
  }

  function addMod(value = "", min = "") {
    const row = el(by("mods"), "div", "", "mrow");
    const text = el(row, "input", "");
    text.placeholder = "Напр. maximum life";
    text.value = value;
    text.maxLength = 80;
    const amount = el(row, "input", "");
    amount.type = "number";
    amount.placeholder = "Мин.";
    amount.step = "any";
    amount.value = min;
    const remove = button(
      row,
      "×",
      () => {
        row.remove();
        change();
      },
      "link",
    );
    remove.type = "button";
    remove.title = "Удалить свойство";
  }
  by("addMod").onclick = () => {
    addMod();
    by("mods").lastChild.firstChild.focus();
  };
  function values() {
    const v = Object.fromEntries(new FormData(form));
    v.mods = Array.from(by("mods").children, (row) => [
      norm(row.children[0].value),
      row.children[1].value,
    ]).filter((a) => a[0]);
    return v;
  }
  function load(data) {
    form.reset();
    for (const [k, v] of Object.entries(data || {}))
      if (k !== "mods" && f.namedItem(k)) f.namedItem(k).value = v;
    by("mods").replaceChildren();
    for (const mod of data?.mods?.length ? data.mods : [["", ""]])
      addMod(...mod);
    change();
  }
  function validate(v) {
    let msg = "";
    if ((v.min || v.max) && !v.currency)
      msg = "Укажите валюту для сравнения цен.";
    if (
      (v.min && v.max && +v.min > +v.max) ||
      (v.low && v.high && +v.low > +v.high)
    )
      msg = "Нижняя граница больше верхней.";
    by("invalid").textContent = msg;
    return !msg;
  }
  function change() {
    limit = 60;
    write("market-filter", values());
    render();
  }
  form.oninput = change;
  f.term.oninput = change;
  form.onreset = (e) => {
    by("mods").replaceChildren();
    addMod();
    setTimeout(change, 0);
  };
  by("order").onchange = render;
  form.onsubmit = (e) => {
    e.preventDefault();
    const v = values();
    if (!validate(v)) return;
    const range = (lo, hi) => ({
      ...(lo && { min: +lo }),
      ...(hi && { max: +hi }),
    });
    const types = {},
      trade = {};
    if (v.category) types.category = { option: v.category };
    if (v.rarity) types.rarity = { option: v.rarity };
    if (v.low || v.high) types.ilvl = range(v.low, v.high);
    if (v.currency)
      trade.price = { option: v.currency, ...range(v.min, v.max) };
    const query = {
      status: { option: "securable" },
      stats: [{ type: "and", filters: [] }],
      filters: {
        type_filters: { filters: types },
        trade_filters: { filters: trade },
      },
    };
    if (v.term.trim()) query.term = v.term.trim();
    const label = [
      v.term,
      cats[v.category]?.[0],
      v.rarity && f.rarity.selectedOptions[0].text,
      v.currency && f.currency.selectedOptions[0].text,
    ]
      .filter(Boolean)
      .join(" · ");
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    command("start", {
      league: v.league,
      label,
      query: { query, sort: { price: "asc" } },
    }).finally(() => (btn.disabled = false));
  };
  function showWatches() {
    const holder = by("watches");
    holder.replaceChildren();
    watches.forEach((w, i) => {
      const row = el(holder, "div", "");
      button(row, w.label, () => load(w.query));
      button(row, "×", () => {
        watches.splice(i, 1);
        write("market-watches", watches);
        showWatches();
      }).title = "Удалить фильтр";
    });
  }
  by("saveWatch").onclick = () => {
    const v = values();
    if (!validate(v) || !form.reportValidity()) return;
    modal("Сохранить фильтр");
    const input = el(body, "input", "");
    input.value = v.term || cats[v.category]?.[0] || v.league;
    input.maxLength = 48;
    const save = button(
      actions(),
      "Сохранить",
      () => {
        if (!input.value.trim()) return;
        watches.unshift({ label: input.value.trim(), query: v });
        write("market-watches", watches);
        showWatches();
        dialog.close();
      },
      "gold",
    );
    input.onkeydown = (e) => {
      if (e.key === "Enter") save.click();
    };
    input.select();
  };
  function matches(l, v) {
    if (l.league !== v.league || (v.rarity && v.rarity !== l.rarity))
      return false;
    if (v.category && !cats[v.category][1].test(l.name + " " + l.type))
      return false;
    if (v.currency && !coins[v.currency].test(l.curr)) return false;
    if (
      (v.min && (l.price == null || l.price < +v.min)) ||
      (v.max && (l.price == null || l.price > +v.max))
    )
      return false;
    if (
      (v.low && (l.ilvl == null || l.ilvl < +v.low)) ||
      (v.high && (l.ilvl == null || l.ilvl > +v.high))
    )
      return false;
    if (
      !norm(v.term)
        .split(" ")
        .every((s) => l.text.includes(s))
    )
      return false;
    return v.mods.every(([word, min]) =>
      l.lines.some((line) => {
        if (!line.includes(word)) return false;
        if (!min) return true;
        const value = line.match(/[+-]?\d+(?:[.,]\d+)?/);
        return value && Number(value[0].replace(",", ".")) >= +min;
      }),
    );
  }
  function status() {
    if (market.hidden) return;
    const selected = [...sources.values()].filter(
      (s) => s.league === f.league.value,
    );
    const live = selected.filter((s) => s.status === "live");
    by("signal").classList.toggle("live", !!live.length && !paused && !issue);
    by("status").textContent =
      issue ||
      (!local
        ? "Откройте localhost:8722"
        : paused
          ? "Показ приостановлен. Объявления продолжают поступать."
          : !sources.size
            ? "Поиск не запущен"
            : !selected.length
              ? "Выберите лигу активного поиска"
              : "Поисков в лиге: " +
                selected.length +
                " · Live Search: " +
                live.length);
    const holder = by("sources");
    const key = JSON.stringify(
      [...sources.values()].map((s) => [s.tab, s.league, s.status, s.canStart]),
    );
    if (key === holder.dataset.key) return;
    holder.dataset.key = key;
    holder.replaceChildren();
    for (const s of sources.values()) {
      const row = el(holder, "div", "", "watchRow");
      const info = el(row, "div", "");
      el(info, "b", s.label || "Все предметы");
      el(
        info,
        "div",
        s.league + " · " + (statuses[s.status] || "Подключение…"),
        "fine",
      );
      const tab = s.tab;
      if (s.canStart && s.status !== "live")
        button(row, "Live Search", () => command("live", { tab }), "link");
      if (s.status !== "failed")
        button(row, "Окно GGG ↗", () => command("show", { tab }), "link");
      button(row, "Остановить", () => command("stop", { tab }), "link");
    }
  }

  function render() {
    if (market.hidden) return;
    status();
    if (paused) return;
    const v = values();
    const found = validate(v)
      ? [...lots.values()].filter((l) => matches(l, v))
      : [];
    const sort = by("order").value;
    found.sort((a, b) => {
      if (sort === "level") return (b.ilvl || 0) - (a.ilvl || 0);
      if (sort === "time") return b.time - a.time;
      const group = a.curr.localeCompare(b.curr);
      if (group && !v.currency) return group;
      if (a.price == null || b.price == null)
        return Number(a.price == null) - Number(b.price == null);
      return (sort === "cheap" ? 1 : -1) * (a.price - b.price);
    });
    by("total").textContent =
      "Подходит " +
      found.length +
      " из " +
      lots.size +
      (sort === "cheap" || sort === "rich" ? " · по валютам" : "");
    by("setup").hidden = sources.size > 0;
    const expanded = new Set(
      Array.from(
        feed.querySelectorAll("details[open]"),
        (d) => d.parentElement.dataset.key,
      ),
    );
    feed.replaceChildren();
    if (!found.length && by("setup").hidden)
      el(
        feed,
        "p",
        lots.size
          ? "Нет совпадений. Проверьте лигу и фильтры."
          : "Ожидание объявлений из поиска…",
        "fine",
      );
    for (const l of found.slice(0, limit)) {
      const card = el(feed, "article", "", "lot");
      card.dataset.key = l.key;
      const title = el(card, "div", "", "mrow");
      el(title, "h4", l.name, l.rarity);
      el(
        title,
        "span",
        l.price == null
          ? "Цена не распознана"
          : l.price + " " + (l.curr || "· валюта неизвестна"),
        "value",
      );
      const row = el(card, "div", "", "mrow");
      el(
        row,
        "p",
        [
          l.ilvl && "Ур. " + l.ilvl,
          l.seller,
          "Замечено " + formatTime(l.time),
          l.live ? "Live Search" : "Поиск",
        ]
          .filter(Boolean)
          .join(" · "),
        "fine",
      );
      button(
        row,
        "К лоту ↗",
        () => command("show", { tab: l.tab, id: l.id }),
        "link",
      );
      const d = el(card, "details", "");
      el(d, "summary", "Свойства предмета");
      el(d, "pre", l.details);
      d.open = expanded.has(l.key);
    }
    if (found.length > limit)
      button(feed, "Показать ещё", () => {
        limit += 60;
        render();
      });
  }

  by("pauseMarket").onclick = () => {
    paused = !paused;
    by("pauseMarket").textContent = paused ? "Продолжить" : "Пауза";
    render();
  };
  by("clearMarket").onclick = () => {
    for (const tab of sources.keys()) command("clear", { tab });
    paused = false;
    by("pauseMarket").textContent = "Пауза";
    lots.clear();
    render();
  };

  load(read("market-filter"));
  showWatches();

  if (
    ["build", "builds", "craft", "top"].includes(
      new URLSearchParams(location.search).get("tab"),
    )
  )
    switchTab(false, false, true);
  else if (new URLSearchParams(location.search).get("tab") === "trade")
    switchTab(true);
  else if (new URLSearchParams(location.search).get("tab") === "loot")
    switchTab(false, true);
  else if (new URLSearchParams(location.search).get("tab") === "scan")
    by("scanTab").click();
})();
