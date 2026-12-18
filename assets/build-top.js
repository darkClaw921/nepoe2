// Presets are loaded only for the gallery. Browsing, filtering and comparing
// never put the selected tree or equipment in the player's draft.
(() => {
  const K = BuildKit;
  const { e, fmt, name, icon, asset, btn, opt } = BuildUI;
  const query = new URLSearchParams(location.search);
  const compact = matchMedia("(max-width: 900px)");
  const key = "poe-favorite-guides";
  const stored = read(key);
  const favorites = new Set(Array.isArray(stored) ? stored : []);
  const filters = { hero: "", stage: "", style: "", search: "", stars: false };
  const paths = {
    star: '<path d="m12 3 2.8 5.6 6.2.9-4.5 4.4 1.1 6.1-5.6-2.9L6.4 20l1.1-6.1L3 9.5l6.2-.9Z"/>',
    search: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',
    link: '<path d="m10 13.8 4-4m-6.3 1.4-2.4 2.4a4 4 0 0 0 5.6 5.6l3-3M16.4 13l2.3-2.5a4 4 0 0 0-5.6-5.7L10 8"/>',
    all: '<path d="m12 1 4.5 6-4.5 5-4.5-5zM6.5 8l4.5 5-4.5 5L2 13zm11 0 4.5 5-4.5 5-4.5-5zM12 14l4 5-4 4-4-4z"/>',
    back: '<path d="m14 6-6 6 6 6"/>',
    arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
    compare: '<path d="M4 8h15l-4-4m5 12H5l4 4"/>',
  };
  const svg = (id) =>
    `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">${paths[id]}</svg>`;
  const stage = (p) => (p.level <= 82 ? "Первые карты" : "Эндгейм");
  // Public top ten of the softcore trade ladder, 18 December 2026.
  // Shares are for ascendancies, never individual skills or these presets.
  const ladder = new Map([
    ["Duelist1", 22.18],
    ["Monk3", 12.81],
    ["Shadow2", 10.43],
    ["Ranger1", 6.74],
    ["Witch1", 6.24],
    ["Mercenary3", 5.31],
    ["Shadow1", 4.73],
    ["Warrior1", 3.91],
    ["Witch2", 2.92],
    ["Duelist2", 2.65],
  ]);
  function popularity(row) {
    const share = ladder.get(row.build.asc);
    if (!share) return "";
    return `<div class="bt-popularity">
      Доля восхождения «${e(row.ascName)}» в лиге · <b>${fmt(share)}%</b>
      <a href="https://poe.ninja/poe2/builds/conquerorsofwraeclast" title="Conquerors of Wraeclast · 123 810 персонажей · 18 декабря 2026" target="_blank" rel="noopener noreferrer">poe.ninja · 18.12.2026 ↗</a>
    </div>`;
  }
  const plural = new Intl.PluralRules("ru");
  const count = (n, one, few, many) =>
    n + " " + ({ one, few, many }[plural.select(n)] || many);
  let catalog,
    loading,
    selected,
    compare = false,
    detail = false,
    scroll = 0;
  const isOpen = () => !!by("btCatalog");
  const form = () => by("btCatalog");
  const heroKeys = Object.keys(classes);
  const heroSlug = (id) => DATA.aliases[id].toLowerCase();
  const lower = (text) =>
    K.normal(text)
      .replace(/[^a-zа-я0-9]+/g, " ")
      .trim();
  function index(row) {
    const build = { ...row.build, loadout: K.sanitize(row.build.loadout) };
    const { hero, asc, loadout: p } = build;
    const heroName = classes[hero].name;
    const ascName = classes[hero].asc[asc];
    const gem = K.gem(p.skills[p.main].id);
    const searchable = [
      row.title,
      row.style,
      row.element,
      row.id,
      heroName,
      ascName,
      DATA.aliases[hero],
      DATA.aliases[asc],
      stage(p),
      ...row.refs.map(([label]) => label),
      ...p.skills
        .flatMap((g) => [g, ...g.supports])
        .map((g) => K.gem(g.id))
        .flatMap((g) => [g.ru, g.en]),
      ...Object.values(p.gear)
        .flatMap((x) => [K.info(x), K.base(x)])
        .flatMap((i) => [i.ru, i.en]),
    ];
    return {
      ...row,
      build,
      gem,
      heroName,
      ascName,
      search: lower(searchable.join(" ")),
    };
  }
  async function load() {
    if (catalog) return;
    if (!window.BUILD_GUIDES) {
      loading ??= new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "assets/build-presets.js";
        script.onload = () =>
          window.BUILD_GUIDES
            ? resolve()
            : reject(Error("Файл подборки пуст."));
        script.onerror = () =>
          reject(Error("Не удалось загрузить подборку билдов."));
        document.head.append(script);
      }).finally(() => {
        loading = null;
      });
      await loading;
    }
    if (catalog) return;
    catalog = window.BUILD_GUIDES.map(index);
    const id = query.get("tab") === "top" && query.get("build");
    const slug =
      query.get("tab") === "top" && query.get("class")?.toLowerCase();
    selected = catalog.find((r) => r.id === id);
    if (selected) {
      detail = true;
      filters.hero = selected.build.hero;
    } else if (id) {
      toast("Билд не найден. Открыта вся подборка.");
    } else if (slug) {
      filters.hero = heroKeys.find((k) => heroSlug(k) === slug) || "";
    }
  }
  const url = (row) => {
    const link = new URL(
      location.protocol === "file:" ? "https://nepoe2.ru/" : location.pathname,
      location.href,
    );
    link.searchParams.set("tab", "top");
    if (row) link.searchParams.set("build", row.id);
    return link.href;
  };
  // Keep a bookmark in sync with the visible card. Links copied by the player
  // use url() instead, so they never carry a private draft from the hash.
  function syncLocation(tab = "top") {
    if (location.protocol === "file:") return;
    const link = new URL(location.href);
    if (tab !== "top" && link.searchParams.get("tab") !== "top") return;
    if (tab) link.searchParams.set("tab", tab);
    else link.searchParams.delete("tab");
    if (tab === "top" && detail && selected)
      link.searchParams.set("build", selected.id);
    else link.searchParams.delete("build");
    if (tab === "top" && !detail && filters.hero)
      link.searchParams.set("class", heroSlug(filters.hero));
    else link.searchParams.delete("class");
    if (link.href !== location.href)
      history.replaceState(history.state, "", link);
  }
  async function copy() {
    const link = url(selected);
    try {
      await navigator.clipboard.writeText(link);
      toast("Ссылка на билд скопирована");
    } catch {
      modal(
        "Ссылка на билд",
        "Скопируйте ссылку, чтобы открыть эту сборку на другом устройстве.",
      );
      const input = document.createElement("input");
      input.readOnly = true;
      input.value = link;
      body.append(input);
      input.select();
    }
  }
  const total = (id) =>
    catalog.filter((item) => !id || item.build.hero === id).length;
  function rail() {
    return ["", ...heroKeys]
      .map((id) => {
        const label = id ? classes[id].name : "Все классы";
        return `<button type="button" data-act="btHero" data-key="${id}" aria-pressed="${filters.hero === id}" title="${e(label)} · ${total(id)}">
        ${id ? `<img alt="" src="${e(asset(id))}" draggable="false"/>` : svg("all")}
        <span>${e(label)}</span></button>`;
      })
      .join("");
  }
  function control(type, label, values) {
    return `<select id="bt-${type}" aria-label="${label}" data-bt="${type}"><option value="">${label}</option>${opt(Object.fromEntries(values.map((s) => [s, s])), filters[type])}</select>`;
  }
  function page() {
    if (!catalog)
      return '<div class="bp-pad bp-loading" id="btPending" role="status">Открываю подборку билдов…</div>';
    return `<div id="btCatalog" class="${detail ? "bt-open" : ""}" role="region" aria-label="Топ билдов">
      <div class="bt-browse">
        <div class="bt-heading">
          <div class="bt-titles"><h2>Топ билдов</h2><span>PoE 2 · 1.0</span></div>
          <div class="bt-controls">
            <label class="bt-search">${svg("search")}<input type="search" autocomplete="off" placeholder="Умение, предмет, класс, автор" aria-label="Поиск по билдам" id="btQuery" value="${e(filters.search)}"/></label>
            ${control("stage", "Любой этап", ["Первые карты", "Эндгейм"])}
            ${control(
              "style",
              "Любой стиль",
              [...new Set(catalog.map((r) => r.style))].sort((a, b) =>
                a.localeCompare(b, "ru"),
              ),
            )}
            <button type="button" data-act="btStars" title="Избранные билды" aria-label="Избранные билды" aria-pressed="${filters.stars}">${svg("star")}<span>Избранное</span></button>
          </div>
        </div>
        <div class="bt-rail" aria-label="Класс персонажа">${rail()}</div>
      </div>
      <div class="bt-columns">
        <div class="bt-browse bt-index">
          <div class="bt-index-head"><span id="btCount" role="status"></span>${btn("btReset", "Сбросить фильтры", "", "bp-link")}</div>
          <div class="bt-list" id="btList" aria-label="Подборка билдов"></div>
        </div>
        <article id="btPreview" class="bp-card bt-preview" aria-label="Выбранный билд" tabindex="-1"></article>
      </div>
    </div>`;
  }
  function star(row) {
    const on = favorites.has(row.id);
    const verb = on ? "Удалить из избранного" : "В избранное";
    return `<button type="button" class="bt-star" data-act="btStar" data-key="${row.id}" aria-label="${verb} · ${e(row.title)}" title="${verb}" aria-pressed="${on}">${svg("star")}</button>`;
  }
  function entry(row) {
    const p = row.build.loadout;
    return `<div class="bt-row">
      <button type="button" class="bt-pick" data-act="btPick" data-key="${row.id}" aria-pressed="${row === selected}">
        <span class="bt-gem">${icon(row.gem, "gem")}</span>
        <span class="bt-label"><b>${e(row.title)}</b><span>${e(row.heroName)} · ${e(row.ascName)}</span></span>
        <span class="bt-level">Ур. ${p.level}<span>${stage(p)}</span></span>
      </button>${star(row)}</div>`;
  }
  const link = ([label, href]) =>
    `<a href="${e(href)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>`;
  const namedIcon = (g, kind) =>
    `<span title="${e(name(g))} · ${e(g.en)}">${icon(g, kind)}${e(name(g))}</span>`;
  function gearEntry(slot, item) {
    const info = K.info(item);
    return `<details><summary>${namedIcon(info, "item")}</summary>
      <div><b>${e(K.slotLabel(slot))} · ${e(K.rarity[item.rarity])}</b>
      ${BuildUI.multiline(BuildUI.itemTitle(item))}</div></details>`;
  }
  function skillEntry(g) {
    const info = K.gem(g.id);
    return `<details><summary>${namedIcon(info, "gem")}</summary>
      <div><b>Ур. ${g.level} · Качество ${g.quality}%${g.enabled ? "" : " · Отключено"}</b>
      ${g.supports.map((s) => e(name(K.gem(s.id))) + (s.enabled ? "" : " · Отключено")).join("<br>") || "Без камней поддержки"}</div></details>`;
  }
  function preview(row) {
    const { hero, loadout: p, ids } = row.build,
      gem = p.skills[p.main];
    const support = gem.supports.map((g) => K.gem(g.id));
    const equipment = [
      ...new Set([...Object.keys(K.slots), ...Object.keys(p.gear)]),
    ].filter((s) => p.gear[s]);
    return `<div class="bt-cover">
      <img alt="" class="bt-cover-art" src="${e(asset(hero))}"/>
      ${btn("btBack", svg("back") + "К списку", "", "bt-back")}
      <div class="bt-role">${e(row.heroName)} · ${e(row.ascName)}</div>
      <h2>${e(row.title)}</h2>
      <div class="bt-chips"><span>Ур. ${p.level}</span><span>${e(row.style)}</span><span>${e(row.element)}</span></div>
      <div class="bt-buttons">
        ${btn("btApply", "Открыть билд " + svg("arrow"), row.id, "gold")}
        <button type="button" data-act="btCompare" aria-pressed="${compare}" title="Сравнить с текущей сборкой">${svg("compare")}Сравнить</button>
        ${btn("btLink", svg("link"), row.id, "bt-copy", "Скопировать ссылку на билд")}
        ${star(row)}
      </div>
    </div>
    <div id="btStats" aria-live="polite"></div>
    <div class="bt-info">
      <p>${e(row.play)}</p>
      <div class="bt-group"><b>${e(name(row.gem))}</b><span>Камни поддержки · ${support.length}</span></div>
      <div class="bt-supports">${support.map((g) => namedIcon(g, "gem")).join("")}</div>
      <p class="bt-tip">${e(row.focus)}</p>
      <details id="btTreePreview"><summary>Дерево навыков · ${count(ids.length, "узел", "узла", "узлов")}</summary>
        <div class="bt-map"></div>
        ${btn("btTree", "Открыть билд на дереве ↗", row.id, "bp-outline")}
      </details>
      <details id="btGear"><summary>${count(equipment.length, "предмет", "предмета", "предметов")} · ${count(p.skills.length, "умение", "умения", "умений")}</summary>
        <div class="bt-items">${equipment.map((s) => gearEntry(s, p.gear[s])).join("")}</div>
        <div class="bt-items">${p.skills.map(skillEntry).join("")}</div>
      </details>
      <div class="bt-source">По материалам ${row.refs.map(link).join(" · ")}</div>
      ${popularity(row)}
      <details class="bt-notes"><summary>Как отобраны и рассчитаны билды</summary>
        <p>Подборка для версии 1.0 от 18 декабря 2026 года по гайдам и публичным сборкам PoB. Учитывали популярность направлений на ${link(["ARPG Meta", "https://arpgmeta.com/poe-2-1-0-best-builds/"])} и рекомендации ${link(["Mobalytics", "https://mobalytics.gg/poe-2/tier-list"])}. Порядок в списке не означает место в рейтинге.</p>
        <p>Доли восхождений взяты из первой десятки ${link(["poe.ninja", "https://poe.ninja/poe2/builds/conquerorsofwraeclast"])} по 123 810 персонажам торговой лиги Conquerors of Wraeclast. Для остальных доля неизвестна.</p>
        <p>Это адаптации для нашего каталога с одним комплектом оружия. Экипировка, очки, уровни, камни и иногда восхождения изменены. В каждом билде проверены дерево, требования и основная связка. «Первые карты» — до 82 уровня включительно.</p>
        <p>Показан урон выбранного умения по обычной цели. Урон серий, приспешников и вторичных эффектов может отличаться. Неучтённые свойства PoB перечислены в редакторе.</p>
      </details>
    </div>`;
  }
  // Draw the two allocations separately. Ascendancies are far outside the
  // main tree. Reuse its real node positions and curves without moving it.
  function allocation(build) {
    const { graph, start, ascStart, edges } = buildGraph(build);
    const taken = new Set([start.id, ascStart.id, ...build.ids]);
    const list = build.ids.map((id) => graph[id]);
    function mapPart(root, ascended, label) {
      const points = [
        root,
        ...list.filter((n) => !!n.ascendancyName === ascended),
      ];
      const xs = points.map((n) => n.x),
        ys = points.map((n) => n.y);
      const x = Math.min(...xs),
        y = Math.min(...ys);
      const width = Math.max(...xs) - x,
        height = Math.max(...ys) - y;
      const size = Math.max(width, height) / 100;
      const pad = size * 6;
      const gold = ascended ? "#c8a7fc" : "#f0c981";
      let path = "";
      for (const [a, b, arc] of edges) {
        if (
          a.hideConnection ||
          b.hideConnection ||
          !!a.ascendancyName !== ascended ||
          !taken.has(a.id) ||
          !taken.has(b.id)
        )
          continue;
        path += "M" + a.x + " " + a.y;
        if (arc) {
          const [cx, cy] = arc;
          const radius = Math.hypot(a.x - cx, a.y - cy);
          const sweep =
            (a.x - cx) * (b.y - cy) - (a.y - cy) * (b.x - cx) >= 0 ? 1 : 0;
          path += `A${radius} ${radius} 0 0 ${sweep} `;
        } else path += "L";
        path += b.x + " " + b.y;
      }
      const dots = points
        .map((n) => {
          const attr = build.attrs[n.id];
          const title =
            attr != null
              ? "+5 · " + labels[attr]
              : [n.name, ...(n.stats || [])].join("\n");
          const big = n === root || n.isKeystone || n.isNotable;
          const radius = ascended
            ? big
              ? 4
              : 2.3
            : n === root
              ? 2.2
              : n.isKeystone
                ? 1.7
                : n.isNotable
                  ? 1.15
                  : 0.76;
          return `<circle cx="${n.x}" cy="${n.y}" r="${size * radius}" fill="${colors[attr] || (n === root ? "#fff" : big ? gold : "#302e34")}" stroke="${gold}" stroke-width="${size * 0.35}"><title>${e(title)}</title></circle>`;
        })
        .join("");
      return `<div><svg viewBox="${x - pad} ${y - pad} ${width + pad * 2} ${height + pad * 2}" role="img" aria-label="${e(label)}">
        <path d="${path}" fill="none" stroke="${gold}" stroke-opacity=".8" stroke-width="${size * (ascended ? 1 : 0.5)}"/>${dots}
      </svg><span>${e(label)}</span></div>`;
    }
    const keys = list.filter((n) => n.isKeystone).map((n) => n.name);
    return (
      mapPart(
        start,
        false,
        "Пассивные · " + cost(list, false) + " / " + limit(list),
      ) +
      mapPart(ascStart, true, "Восхождение · " + cost(list, true) + " / 8") +
      (keys.length ? `<span>${keys.map(e).join(" · ")}</span>` : "")
    );
  }
  function stats(result, base, plan, pending) {
    const box = by("btStats");
    if (!box || !selected) return;
    if (!result) {
      box.innerHTML = pending;
      return;
    }
    const p = selected.build.loadout;
    const a = BuildResults.data(p, result);
    const fields = [
      ["CombinedDPS", "DPS"],
      ["Life", "Здоровье"],
      ["EnergyShield", "Энерг. щит"],
      ["Mana", "Мана"],
    ];
    const skill = (g, r) =>
      e(name(K.gem(g.skills[g.main]?.id))) + (r.minion ? " · приспешник" : "");
    const baseline = compare && base ? BuildResults.data(plan, base) : null;
    const delta = (k) => {
      if (!baseline) return "";
      const damage = k === "CombinedDPS";
      if (
        damage &&
        (!baseline[k] || p.config.enemyIsBoss !== plan.config.enemyIsBoss)
      )
        return "";
      return BuildResults.delta(a[k], baseline[k], "", false, damage);
    };
    const line = (s, tag) =>
      `<div class="bt-stats-line">${fields.map(([k, l]) => `<span><b>${s[k] == null ? "—" : fmt(s[k], k === "CombinedDPS" ? 1 : 0)}</b>${l}${s === a ? delta(k) : ""}</span>`).join("")}</div><div class="bt-target">${tag}</div>`;
    const ignored = result.warnings.filter((w) => w.startsWith("mod:"));
    box.innerHTML =
      line(a, skill(p, result) + " · обычный враг") +
      (ignored.length
        ? `<details class="bt-ignored"><summary>PoB не учитывает ${count(ignored.length, "свойство", "свойства", "свойств")}</summary>${ignored
            .map((w) => {
              const [, slot, ...rest] = w.split(":");
              return `<small>${e(K.slotLabel(slot))} · ${e(rest.join(":"))}</small>`;
            })
            .join("")}</details>`
        : "") +
      (compare
        ? baseline
          ? line(
              baseline,
              `${plan.example ? "Пример из редактора" : "Ваша сборка"} · ${skill(plan, base) || "без умения"} · ур. ${plan.level} · ${e(K.bosses[plan.config.enemyIsBoss])}`,
            ) +
            "<small>Разница показана относительно сборки в редакторе. У каждой сборки свои условия боя. Урон зависит от числа попаданий и активных эффектов.</small>"
          : pending
        : "");
  }
  let refresh;
  function showDetail() {
    const el = by("btPreview");
    el.hidden = !selected;
    el.innerHTML = selected ? preview(selected) : "";
    const tree = by("btTreePreview");
    if (tree)
      tree.addEventListener("toggle", () => {
        const box = tree.querySelector(".bt-map");
        if (tree.open && tree.isConnected && selected && !box.hasChildNodes())
          box.innerHTML = allocation(selected.build);
      });
    form().classList.toggle("bt-open", !!selected && detail);
    syncLocation();
    if (selected) el.scrollTop = 0;
    refresh();
  }
  function redraw(reset = false) {
    const terms = lower(filters.search).split(" ");
    const rows = catalog.filter(
      (row) =>
        (!filters.hero || filters.hero === row.build.hero) &&
        (!filters.style || filters.style === row.style) &&
        (!filters.stage || filters.stage === stage(row.build.loadout)) &&
        (!filters.stars || favorites.has(row.id)) &&
        terms.every((q) => row.search.includes(q)),
    );
    if (reset || !rows.includes(selected)) selected = rows[0];
    const prompt =
      filters.stars && !favorites.size
        ? "Отметьте звёздочкой понравившиеся билды."
        : "Попробуйте другой класс, умение или этап.";
    by("btCount").textContent =
      (classes[filters.hero]?.name || "Все классы") +
      " · " +
      rows.length +
      " из " +
      total(filters.hero);
    const resetBtn = form().querySelector('[data-act="btReset"]');
    resetBtn.hidden = !Object.values(filters).some(Boolean);
    by("btList").innerHTML = rows.length
      ? rows.map(entry).join("")
      : `<div class="bt-empty"><h3>${filters.stars && !favorites.size ? "В избранном пока пусто" : "Билды не найдены"}</h3><p>${prompt}</p>${btn("btReset", "Показать все билды")}</div>`;
    form()
      .querySelectorAll('[data-act="btHero"]')
      .forEach((el) =>
        el.setAttribute("aria-pressed", el.dataset.key === filters.hero),
      );
    form()
      .querySelector('[data-act="btStars"]')
      .setAttribute("aria-pressed", filters.stars);
    showDetail();
  }
  function mount(onSelection) {
    refresh = onSelection;
    redraw();
  }
  function filter(el) {
    const k = el.id === "btQuery" ? "search" : el.dataset.bt;
    if (!k || filters[k] === el.value) return;
    filters[k] = el.value;
    detail = false;
    redraw(true);
  }
  function click(act, id) {
    const root = by("build");
    switch (act) {
      case "btPick": {
        selected = catalog.find((r) => r.id === id);
        detail = true;
        scroll = root.scrollTop;
        by("btList")
          .querySelectorAll(".bt-pick")
          .forEach((el) =>
            el.setAttribute("aria-pressed", el.dataset.key === id),
          );
        showDetail();
        if (compact.matches) {
          root.scrollTop = 0;
          by("btPreview").focus({ preventScroll: true });
        }
        return;
      }
      case "btBack":
        detail = false;
        form().classList.remove("bt-open");
        syncLocation();
        root.scrollTop = scroll;
        by("btList")
          .querySelector('[aria-pressed="true"].bt-pick')
          ?.focus({ preventScroll: true });
        return;
      case "btHero":
        filters.hero = id;
        break;
      case "btStars":
        filters.stars = !filters.stars;
        break;
      case "btStar": {
        if (favorites.has(id)) favorites.delete(id);
        else favorites.add(id);
        write(key, [...favorites]);
        if (filters.stars) {
          if (selected?.id === id) detail = false;
          redraw();
        } else {
          const row = catalog.find((r) => r.id === id);
          for (const el of form().querySelectorAll(".bt-star")) {
            if (el.dataset.key !== id) continue;
            const keep = el === document.activeElement;
            const parent = el.parentElement;
            el.outerHTML = star(row);
            if (keep)
              parent.querySelector(".bt-star")?.focus({ preventScroll: true });
          }
        }
        return;
      }
      case "btCompare":
        compare = !compare;
        form()
          .querySelector('[data-act="btCompare"]')
          .setAttribute("aria-pressed", compare);
        return refresh();
      case "btLink":
        return copy();
      case "btReset":
        Object.assign(filters, {
          hero: "",
          style: "",
          stage: "",
          search: "",
          stars: false,
        });
        by("btQuery").value = by("bt-stage").value = by("bt-style").value = "";
        break;
      default:
        return;
    }
    detail = false;
    redraw(true);
    root.scrollTop = 0;
  }
  window.BuildTop = {
    page,
    load,
    mount,
    click,
    filter,
    syncLocation,
    stats,
    selection: () => (isOpen() ? selected : undefined),
    visible: () =>
      isOpen() && (!compact.matches || detail) ? selected : undefined,
    comparing: () => compare,
    ready: () => !!catalog,
  };
})();
