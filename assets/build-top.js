// Presets are loaded on demand. Browsing, filtering and comparing
// never put the selected tree or equipment in the player's draft.
(() => {
  const K = BuildKit,
    L = BuildLevel;
  const { e, fmt, name, icon, asset, btn, opt } = BuildUI;
  const query = new URLSearchParams(location.search);
  const compact = matchMedia("(max-width: 900px)");
  const key = "poe-favorite-guides";
  const stored = read(key);
  const favorites = new Set(Array.isArray(stored) ? stored : []);
  const filters = {
    hero: "",
    stage: "",
    style: "",
    search: "",
    stars: false,
    focus: "",
  };
  const goals = {
    "": ["Все билды", "Любой этап", ["Первые карты", "Эндгейм"]],
    acts: ["Быстрые акты", "Любой старт", ["С нуля", "С экипировкой"]],
    endgame: ["Топ эндгейма", "Любая цель", ["Карты", "Боссы"]],
  };
  const roles = { maps: "Карты", boss: "Боссы", both: "Карты и боссы" };
  const startType = (row) => (row.acts.prepared ? "С экипировкой" : "С нуля");
  const inFocus = (row) => !filters.focus || !!row[filters.focus];
  function matchesStage(row) {
    if (!filters.stage) return true;
    if (filters.focus === "acts") return startType(row) === filters.stage;
    if (filters.focus === "endgame")
      return (
        row.endgame.role === "both" || roles[row.endgame.role] === filters.stage
      );
    return filters.stage === stage(row.build.loadout);
  }
  const paths = {
    star: '<path d="m12 3 2.8 5.6 6.2.9-4.5 4.4 1.1 6.1-5.6-2.9L6.4 20l1.1-6.1L3 9.5l6.2-.9Z"/>',
    search: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',
    link: '<path d="m10 13.8 4-4m-6.3 1.4-2.4 2.4a4 4 0 0 0 5.6 5.6l3-3M16.4 13l2.3-2.5a4 4 0 0 0-5.6-5.7L10 8"/>',
    all: '<path d="m12 1 4.5 6-4.5 5-4.5-5zM6.5 8l4.5 5-4.5 5L2 13zm11 0 4.5 5-4.5 5-4.5-5zM12 14l4 5-4 4-4-4z"/>',
    back: '<path d="m14 6-6 6 6 6"/>',
    arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
    compare: '<path d="M4 8h15l-4-4m5 12H5l4 4"/>',
    acts: '<path d="M14 2 4 14h7l-1 8 10-13h-7z"/>',
    endgame:
      '<path d="M3 3l4 1 11 12-2 2L4 7zM14 20l6-6m-3 3 4 4M14 9l3-5 4-1-1 4-5 5M4 14l6 6m-7 1 6-6"/>',
  };
  const svg = (id) =>
    `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">${paths[id]}</svg>`;
  const stage = (p) => (p.level <= 82 ? "Первые карты" : "Эндгейм");
  const buildSource = [
    "9SKY · 20.12.2026",
    "https://ninthskygames.com/en/poe2/guides/poe2-build-tier-list",
  ];
  const classSource = [
    "9SKY · 20.12.2026",
    "https://ninthskygames.com/en/poe2/guides/poe2-ascendancy-tier-list",
  ];
  // Only entries with an absolute count in the 20 December softcore snapshot.
  const ladder = {
    Duelist1: 28989,
    Monk3: 17328,
    Shadow2: 11956,
    Ranger1: 7577,
    Witch1: 7185,
    Mercenary3: 7175,
    Warrior1: 5455,
    Shadow1: 5231,
    Witch2: 3769,
    Duelist2: 3729,
    Huntress2: 3228,
    Ranger3: 2667,
    Sorceress1: 2628,
    Witch3: 2400,
    Mercenary1: 2159,
    Druid2: 1950,
    Huntress3: 1793,
    Warrior3: 1680,
  };
  function popularity(row) {
    const population = ladder[row.target?.build.asc || row.build.asc];
    if (!population) return "";
    return `<div class="bt-popularity">
      Восхождение «${e(row.ascName)}» выбрали <b>${fmt((population * 100) / 124079, 1)}%</b> игроков в выборке.
      ${link(classSource)}
    </div>`;
  }
  const plural = new Intl.PluralRules("ru");
  const count = (n, one, few, many) =>
    n + " " + ({ one, few, many }[plural.select(n)] || many);
  let catalog,
    loading,
    selected,
    displayed,
    recommended,
    pendingCharacter,
    selectedNode,
    mapped,
    mappedGuide,
    profile =
      query.get("tab") === "top" ? L.settings(Object.fromEntries(query)) : null,
    previewLevel = false,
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
      row.keywords,
      row.style,
      row.element,
      row.id,
      heroName,
      ascName,
      DATA.aliases[hero],
      DATA.aliases[asc],
      stage(p),
      row.acts && "быстрые акты кампания прокачка " + startType(row),
      row.endgame && "эндгейм " + roles[row.endgame.role],
      ...(row.steps || [])
        .flatMap((s) => s.skills)
        .concat(Object.values(row.levelSupports || {}).flat())
        .flatMap((id) => {
          const g = K.gem(id);
          return [g.ru, g.en];
        }),
      ...Object.values(row.swaps || {})
        .flat()
        .flatMap(([, , id]) => {
          const item = K.db().uniques[id];
          return [item.ru, item.en];
        }),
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
    if (pendingCharacter) return forCharacter(...pendingCharacter);
    const id = query.get("tab") === "top" && query.get("build");
    const slug =
      query.get("tab") === "top" && query.get("class")?.toLowerCase();
    selected = catalog.find((r) => r.id === id);
    const mode = query.get("tab") === "top" && query.get("focus");
    if (["acts", "endgame"].includes(mode) && (!selected || selected[mode]))
      filters.focus = mode;
    if (selected) {
      detail = true;
      filters.hero = filters.focus ? "" : selected.build.hero;
    } else if (id) {
      toast("Билд не найден. Открыта вся подборка.");
    } else if (slug) {
      filters.hero = heroKeys.find((k) => heroSlug(k) === slug) || "";
    }
  }
  function forCharacter(hero, level, progression) {
    if (!catalog) {
      pendingCharacter = [hero, level, progression];
      return;
    }
    pendingCharacter = null;
    previewLevel = false;
    profile = L.settings({ ...progression, level, treeOnly: false });
    Object.assign(filters, {
      hero,
      focus: "",
      style: "",
      stage: "",
      stars: false,
      search: "",
    });
    selected =
      profile &&
      catalog.find((r) => r.id === profile.guide && r.build.hero === hero);
    detail = !!profile;
    compare = false;
    scroll = 0;
  }
  function writeLevel(link, active = true) {
    if (active && filters.focus) link.searchParams.set("focus", filters.focus);
    else link.searchParams.delete("focus");
    for (const key of ["level", "bonus", "ascend"]) {
      link.searchParams.delete(key);
      if (active && profile?.[key] != null)
        link.searchParams.set(key, profile[key]);
    }
  }
  const url = (row) => {
    const link = new URL(
      location.protocol === "file:" ? "https://nepoe2.ru/" : location.pathname,
      location.href,
    );
    link.searchParams.set("tab", "top");
    if (row) link.searchParams.set("build", row.id);
    writeLevel(link);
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
    writeLevel(link, tab === "top");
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
    catalog.filter((item) => inFocus(item) && (!id || item.build.hero === id))
      .length;
  function rail() {
    return ["", ...heroKeys]
      .map((id) => {
        const label = id ? classes[id].name : "Все классы";
        const n = total(id);
        return `<button type="button" data-act="btHero" data-key="${id}" aria-pressed="${filters.hero === id}" title="${e(label)} · ${n}" ${n ? "" : "disabled"}>
        ${id ? `<img alt="" src="${e(asset(id))}" draggable="false"/>` : svg("all")}
        <span>${e(label)}</span></button>`;
      })
      .join("");
  }
  function control(type, label, values) {
    return `<select id="bt-${type}" aria-label="${label}" data-bt="${type}"><option value="">${label}</option>${opt(Object.fromEntries(values.map((s) => [s, s])), filters[type])}</select>`;
  }
  function goalControl() {
    const [, label, choices] = goals[filters.focus];
    return control("stage", label, choices);
  }
  function collections() {
    return `<div class="bt-collections">
      <div class="bt-goals" role="group" aria-label="Цель сборки">
        ${Object.entries(goals)
          .map(
            ([key, [label]]) =>
              `<button type="button" data-act="btFocus" data-key="${key}" aria-pressed="${filters.focus === key}">${key ? svg(key) : ""}${label}</button>`,
          )
          .join("")}
      </div>
      <span id="btEdition">${edition()}</span>
    </div>`;
  }
  function edition() {
    if (filters.focus === "endgame")
      return `124 079 персонажей · ${link(buildSource)}`;
    if (filters.focus === "acts") return "Акты I–VI · Обновлено 21.12.2026";
    return "Conquerors of Wraeclast · 21.12.2026";
  }
  const ownLevel = () =>
    !state.loadout?.example && L.settings(state.loadout)?.level;
  function levelBar() {
    return `<div id="btLevelBar" role="group" aria-label="Подбор по уровню">
      <div class="bt-level-form">
        <label for="btLevel">Мой уровень</label>
        <input id="btLevel" type="number" inputmode="numeric" min="1" max="100" step="1" placeholder="1–100" value="${profile?.level ?? ""}" required/>
        ${btn("btMatch", "Подобрать", "", "bp-outline")}
      </div>
      <div id="btRewards">${rewards()}</div>
    </div>`;
  }
  function rewards() {
    const level = ownLevel();
    if (!profile)
      return `<span>${filters.focus === "acts" ? "Показан старт с 1-го уровня. Укажите свой уровень или выберите шаг в карточке." : "Покажем, какие узлы брать по порядку и чем играть на вашем уровне."}</span>
      ${level ? btn("btMine", e(classes[state.hero].name) + " · ур. " + level + " →", "", "bp-link") : ""}`;
    const auto = L.budget({ level: profile.level });
    const choice = (
      id,
      key,
      label,
      max,
    ) => `<label>${label}<select id="${id}" aria-label="${label}">
      <option value="">Авто · ${auto[key]}</option>${Array.from({ length: max / 2 + 1 }, (_, i) => `<option value="${i * 2}" ${profile[key] === i * 2 ? "selected" : ""}>${i * 2}</option>`).join("")}
    </select></label>`;
    return (
      choice("btBonus", "bonus", "Очки кампании", 24) +
      choice("btAscPoints", "ascend", "Восхождение", 8) +
      btn("btClearLevel", "Без уровня", "", "bp-link")
    );
  }
  function setLevel(match = false) {
    const el = by("btLevel");
    if (!el || !el.validity.valid) {
      if (match) el?.reportValidity();
      return;
    }
    const next = L.settings({
      level: el.value,
      bonus: by("btBonus")?.value,
      ascend: by("btAscPoints")?.value,
    });
    if (
      !match &&
      next &&
      profile &&
      ["level", "bonus", "ascend"].every((k) => profile[k] === next[k])
    )
      return;
    profile = next;
    previewLevel = false;
    const focus = document.activeElement.id;
    by("btRewards").innerHTML = rewards();
    if (["btBonus", "btAscPoints"].includes(focus))
      by(focus)?.focus({ preventScroll: true });
    if (match) {
      detail = true;
      scroll = by("build").scrollTop;
    }
    redraw(match || !detail);
    if (match && selected && compact.matches) by("build").scrollTop = 0;
    if (match && selected)
      by("btList")
        .querySelector(".bt-pick")
        ?.scrollIntoView({ block: "nearest" });
  }
  // A class or an explicitly chosen ascendancy should outweigh a small
  // difference in target levels. Break ties by the original editorial order.
  function hasMain(row) {
    if (L.unlock(row) > profile.level) return false;
    if (row.gem.tier) return true;
    const plan = L.route(row, profile);
    const p = row.build.loadout;
    return (
      plan.endgame || plan.build.ids.includes(row.grants?.[p.skills[p.main].id])
    );
  }
  function score(row) {
    const { hero, asc, loadout } = row.build;
    const available = hasMain(row);
    const own =
      hero === state.hero && (ownLevel() || state.ids.length || state.asc);
    const familiar = own
      ? state.ids.filter((id) => row.build.ids.includes(id)).length
      : 0;
    const active = own && state.loadout?.skills?.[state.loadout?.main];
    return (
      (own ? 2000 : 0) +
      (own && asc === state.asc ? 500 : 0) +
      (active && active.id === loadout.skills[loadout.main].id ? 160 : 0) +
      Math.min(50, familiar) +
      (profile.level < 65 && row.acts && !row.acts.prepared ? 60 : 0) +
      (available ? 125 : 0) -
      Math.abs(loadout.level - profile.level)
    );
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
            ${goalControl()}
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
        ${collections()}
        <div class="bt-rail" aria-label="Класс персонажа">${rail()}</div>
      </div>
      ${levelBar()}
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
    const acts = filters.focus === "acts";
    const badge =
      filters.focus === "endgame"
        ? roles[row.endgame.role]
        : acts
          ? startType(row)
          : stage(p);
    const milestone = acts && (!profile || previewLevel) ? L.unlock(row) : 0;
    const label = milestone
      ? milestone === 1
        ? "Со старта"
        : "С ур. " + milestone
      : (profile ? "Цель · " : "Ур. ") + p.level;
    const status =
      !profile || previewLevel
        ? badge
        : row === recommended
          ? "Подходит вам"
          : filters.focus
            ? badge
            : hasMain(row)
              ? "Умение доступно"
              : "С заменой";
    return `<div class="bt-row">
      <button type="button" class="bt-pick" data-act="btPick" data-key="${row.id}" aria-pressed="${row === selected}">
        <span class="bt-gem">${icon(row.gem, "gem")}</span>
        <span class="bt-label"><b>${e(row.title)}</b><span>${e(row.heroName)} · ${e(row.ascName)}</span></span>
        <span class="bt-level">${e(label)}<span class="${profile && row === recommended ? "bt-best" : ""}">${e(status)}</span></span>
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
  const nodeLabel = (id, build = displayed.build) => {
    const attr =
      build.attrs[id] ??
      (build === state ? undefined : displayed.progress?.choices[id]);
    return attr != null
      ? "+5 · " + labels[attr]
      : mapped?.graph[id]?.name || nodes[id].name;
  };
  function nodeStats(id) {
    const n = mapped.graph[id];
    return n.isGenericAttribute
      ? "Выберите характеристику при взятии узла."
      : n.stats.join(" · ") || (n.isJewelSocket ? "Гнездо для самоцвета" : "");
  }
  function shoppingList(row) {
    if (!row.swaps) return "";
    const swaps = Object.values(row.swaps)
      .flat()
      .sort(([a], [b]) => a - b);
    const items = new Map();
    for (const [level, , id] of swaps) {
      const key = level + ":" + id;
      if (!items.has(key))
        items.set(key, { level, info: K.db().uniques[id], amount: 0 });
      items.get(key).amount++;
    }
    return `<details class="bt-shopping">
      <summary>Что подготовить · ${count(swaps.length, "предмет", "предмета", "предметов")}</summary>
      <ul>${[...items.values()]
        .map(
          ({ level, info, amount }) =>
            `<li><span>Ур. ${level}</span>${icon(info)}<div>${e(name(info))}${amount > 1 ? " × " + amount : ""}<small>${e(info.en)}</small></div></li>`,
        )
        .join("")}</ul>
    </details>`;
  }
  function strategy(row) {
    const target = row.target || row;
    const { acts, endgame } = target;
    if (!acts && !endgame) return "";
    const leveling = row.progress && !row.progress.endgame;
    const campaign =
      acts &&
      (filters.focus === "acts" ||
        !endgame ||
        (filters.focus !== "endgame" && leveling));
    const heading = campaign
      ? "Быстрые акты · " + startType(row)
      : "Эндгейм · " + roles[endgame.role];
    const plan = campaign ? acts : endgame;
    const relatedId = campaign ? acts.next : endgame.from;
    const related = relatedId && catalog.find((g) => g.id === relatedId);
    const more = related
      ? btn(
          "btRelated",
          (campaign ? "После актов · " : "С чего начать · ") +
            e(related.title) +
            " →",
          (campaign ? "endgame:" : "acts:") + relatedId,
          "bp-link",
        )
      : "";
    const sample = plan.authorTime
      ? `<div class="bt-sample"><b>${e(plan.authorTime)} на шесть актов</b> у автора исходного гайда ${link(row.refs[0])}. Ваше время может отличаться.</div>`
      : plan.percent
        ? `<div class="bt-sample"><b>${plan.percent}%</b> персонажей с восхождением «${e(row.ascName)}» используют «${e(name(K.gem(plan.skill)))}». ${link(buildSource)}</div>`
        : "";
    const p = row.build.loadout;
    const current = leveling && L.stepAt(target, p.level);
    const goal = target.build.loadout.level;
    const checkpoints = (target.steps || [])
      .map(
        (step) =>
          `<button type="button" data-act="btMilestone" data-key="${step.level}" aria-pressed="${step === current}" title="${e(name(K.gem(step.skills[0])))}">Ур. ${step.level}</button>`,
      )
      .join("");
    const milestones =
      checkpoints || leveling
        ? `<div class="bt-milestones" role="group" aria-label="Этапы прокачки">${checkpoints}<button type="button" data-act="btFinal" aria-pressed="${!leveling}">Комплект · ${goal}</button></div>`
        : "";
    const tip = current
      ? `<div class="bt-switch">
      <b>${p.skills
        .filter((s) => s.enabled)
        .map((s) => e(name(K.gem(s.id))))
        .join(" · ")}</b>
      <p>${e(current.tip)}</p>
    </div>`
      : "";
    return `<section class="bt-strategy">
      <h3>${e(heading)}</h3>
      <p>${e(plan.summary)}</p>
      ${sample}${shoppingList(target)}${milestones}${tip}${more}
    </section>`;
  }
  let lastHint;
  async function showChanges(el, profile, guide) {
    if (!profile?.guide || !el) return;
    if (profile.treeOnly || (!guide && state.character)) {
      el.textContent = "Только дерево · ваши вещи и умения сохраняются.";
      return;
    }
    if (!catalog) {
      try {
        await load();
      } catch {
        el.textContent = "Не удалось загрузить рекомендации.";
        return;
      }
    }
    if (!el.isConnected) return;
    const row = catalog.find((r) => r.id === profile.guide);
    if (!row) return;
    const key = JSON.stringify([
      row.id,
      profile.level,
      profile.bonus,
      profile.ascend,
    ]);
    if (lastHint?.key !== key)
      lastHint = { key, ...L.nextChanges(guide || L.adapt(row, profile)) };
    const { gear, links } = lastHint;
    const when = (level) => (level ? "ур. " + level : "без замен");
    el.innerHTML =
      gear || links
        ? `Следующие замены по гайду<div><span>Экипировка <b>${when(gear)}</b></span><span>Поддержки <b>${when(links)}</b></span></div>`
        : "До конца гайда экипировка и поддержки не меняются.";
  }
  function instruction(row) {
    const {
        cap,
        extra,
        points,
        passive,
        ascIds,
        later,
        origin,
        reserve,
        endgame,
      } = row.progress,
      p = row.build.loadout,
      goal = row.target,
      when = L.unlock(row.target),
      gear = K.info(p.gear["Weapon 1"]);
    const extension = row.build.ids.filter((id) => !origin.has(id)).length;
    const hasGem = row.gem === goal.gem;
    const missing = cap.level >= goal.build.loadout.level && !endgame;
    const change = hasGem
      ? ""
      : goal.gem.tier
        ? "С " + when + "-го уровня переходите на «" + name(goal.gem) + "»."
        : goal.grants?.[goal.build.loadout.skills[goal.build.loadout.main].id]
          ? "Откройте «" + name(goal.gem) + "» в дереве восхождения."
          : "Переходите на «" +
            name(goal.gem) +
            "» вместе с целевым комплектом.";
    return `<div class="bt-advice">
       <div class="bt-plan-title"><b>Прокачка · ур. ${cap.level}</b>
        ${btn("btTree", "На дереве ↗", row.id, "bp-outline")}</div>
       <div class="bt-budget"><span>Пассивные <b>${L.costOf(passive)} / ${points}</b></span><span>Восхождение <b>${L.costOf(ascIds)} / ${cap.ascend}</b></span></div>
       <small>${cap.level - 1} за уровни + ${cap.bonus} за кампанию${extra ? " + " + extra + " за восхождение" : ""}. ${profile?.bonus == null || profile?.ascend == null ? "Авто оценивает награды. Укажите полученные очки вручную, если они отличаются." : "Награды заданы вручную."}${p.questSpirit ? " Учтено " + p.questSpirit + " духа за задания. Это можно изменить в редакторе." : ""}</small>
       <p><strong>${e(name(row.gem))}</strong> · ${e(name(gear))}. ${e(change)}</p>
       <div class="bp-upgrades" id="btUpgrades"></div>
       ${!endgame ? `<small>Пример для прокачки. ${missing ? "Для целевой сборки не хватает очков кампании или восхождения." : "Целевой комплект с ур. " + goal.build.loadout.level + "."}</small>` : ""}
       ${reserve ? `<p class="bt-warn">Оставьте ${count(reserve, "очко", "очка", "очков")} до перехода на целевую экипировку и восхождение. Пока пропустите ${later.map((id) => "«" + e(nodeLabel(id)) + "»").join(", ")}.</p>` : ""}
       ${extension ? `<small>После исходного дерева добавлено ${count(extension, "узел", "узла", "узлов")}. В списке они отмечены знаком +.</small>` : ""}
       <div class="bt-nav">${btn("btJump", "Порядок прокачки ↓", "btTreePreview", "bp-link")}${btn("btJump", "Предметы и умения ↓", "btGear", "bp-link")}${btn("btJump", "Урон и защита ↓", "btStats", "bp-link")}</div>
     </div>`;
  }
  function deltaTree(row) {
    if (row.build.hero !== state.hero || !state.ids.length) return "";
    const same = row.build.ids.filter((id) => state.ids.includes(id));
    const remove = state.ids.filter((id) => !same.includes(id));
    const change = same.filter((id) => row.build.attrs[id] !== state.attrs[id]);
    const names = (ids) => ids.map((id) => e(nodeLabel(id, state))).join(", ");
    return `<details class="bt-change"><summary>С вашим деревом совпадает ${same.length - change.length} · взять ${row.build.ids.length - same.length} · снять ${remove.length}${change.length ? " · изменить " + change.length : ""}</summary>
      ${remove.length ? `<p>Снять в своём дереве — ${names(remove)}</p>` : ""}
      ${change.length ? `<p>Изменить на отмеченных шагах — ${change.map((id) => `№ ${row.build.ids.indexOf(id) + 1} · ${e(nodeLabel(id))}`).join(", ")}</p>` : ""}
      <small>Уже выбранные узлы отмечены галочкой в порядке прокачки.</small></details>`;
  }
  function steps(row) {
    const { build: b, progress: route } = row;
    const { ids } = b;
    const next = route.order.slice(
      route.passive.length,
      route.passive.length + 3,
    );
    const futureAsc = route.ascOrder.slice(
      route.ascIds.length,
      route.ascIds.length + 2,
    );
    const nextNames = (items) =>
      items.map((id) => e(nodeLabel(id, row.target.build))).join(" → ");
    const current = b.hero === state.hero;
    const choices = Object.values(b.attrs);
    const attrs = labels
      .map((name, i) => {
        const n = choices.filter((value) => value === i).length;
        return n
          ? `<span><i style="--attr:${colors[i]}"></i>${e(name)} <b>${n} × 5</b></span>`
          : "";
      })
      .join("");
    const list = ids
      .map((id, i) => {
        const n = mapped.graph[id],
          extra = !route.origin.has(id);
        const picked = current && state.ids.includes(id);
        const yes = picked && state.attrs[id] === b.attrs[id];
        return (
          (n.ascendancyName && (!i || !L.isAsc(ids[i - 1]))
            ? `<strong class="bt-branch">Восхождение · ${e(row.ascName)}</strong>`
            : "") +
          btn(
            "btStep",
            `<small>${i + 1}</small><span>${e(nodeLabel(id))}${n.isFree ? " · бесплатно" : ""}${extra ? " +" : ""}</span><em>${picked ? (yes ? "✓" : "Изменить") : ""}</em><small>Ур. ${route.levels[id]}</small>`,
            id,
            "bt-route-item" +
              (n.ascendancyName ? " bt-asc" : "") +
              (n.isKeystone || n.isNotable ? " bt-major" : ""),
            i + 1 + ". " + nodeLabel(id) + " · " + nodeStats(id),
          )
        );
      })
      .join("");
    return `${
      ids.length
        ? `<div class="bt-stepper">
      ${btn("btPrev", "‹", "", "", "Предыдущий шаг")}
      <div><output id="btPosition" for="btStepRange"></output><input type="range" id="btStepRange" aria-label="Шаг прокачки" min="1" max="${ids.length}" value="1" ${ids.length === 1 ? "disabled" : ""}/></div>
      ${btn("btNext", "›", "", "", "Следующий шаг")}
     </div><div id="btStepText" aria-live="polite"></div>
     ${attrs ? `<div class="bt-attrs"><small>Выбор в узлах характеристик</small>${attrs}</div>` : ""}
     <details id="btSteps"><summary>Все шаги по порядку · ${ids.length}</summary>
       <small>Уровни шагов примерные. Очки кампании и восхождения тратьте после получения наград.</small>
       <div class="bt-order">${list}</div>
     </details>`
        : "<p>Первое очко появится на 2-м уровне. Начните от портрета класса.</p>"
    }
     ${deltaTree(row)}
     ${next.length ? `<p class="bt-soon"><b>Дальше</b> · ${nextNames(next)}</p>` : ""}
     ${futureAsc.length ? `<p class="bt-soon"><b>После испытания</b> · ${nextNames(futureAsc)}</p>` : ""}
     <div class="bt-route-buttons">
       ${btn("btTree", "Открыть на дереве ↗", row.id, "bp-outline")}
       ${current && state.loadout && !state.loadout.example ? btn("btTreeOnly", "Только дерево · оставить вещи", row.id, "bp-link") : ""}
     </div>`;
  }
  function selectStep(index, explicit = true) {
    const { ids } = displayed.build;
    const id = ids[index];
    if (!id || !by("btStepRange")) return;
    if (
      explicit ||
      (state.hero === displayed.build.hero &&
        state.ids.length &&
        !state.ids.includes(id))
    )
      selectedNode = id;
    const node = mapped.graph[id];
    by("btStepRange").value = index + 1;
    by("btPosition").textContent =
      (node.ascendancyName ? "Восхождение" : "Шаг") +
      " " +
      (index + 1) +
      " / " +
      ids.length +
      " · ур. " +
      displayed.progress.levels[id];
    by("btStepText").innerHTML =
      `<b>${e(nodeLabel(id))}</b><span>${e(nodeStats(id))}</span>`;
    const jump = by("btTreePreview").querySelector('[data-act="btTree"]');
    jump.dataset.step = id;
    jump.textContent = "Показать шаг " + (index + 1) + " на дереве ↗";
    by("btTreePreview").querySelector('[data-act="btPrev"]').disabled =
      index === 0;
    by("btTreePreview").querySelector('[data-act="btNext"]').disabled =
      index === ids.length - 1;
    by("btTreePreview")
      .querySelectorAll(".bt-here")
      .forEach((el) => el.classList.remove("bt-here"));
    const dot = by("btTreePreview").querySelector(`[data-node="${id}"]`);
    dot?.classList.add("bt-here");
    const item = by("btSteps").querySelector(`button[data-key="${id}"]`);
    item.classList.add("bt-here");
    if (by("btSteps").open) {
      const box = item.parentElement;
      if (
        item.offsetTop < box.scrollTop ||
        item.offsetTop + item.offsetHeight > box.scrollTop + box.clientHeight
      )
        box.scrollTop = item.offsetTop - box.clientHeight / 2;
    }
  }
  function treePreview(row) {
    return `<details id="btTreePreview" ${row.progress ? "open" : ""}><summary>${row.progress ? "Что брать в дереве" : "Дерево навыков"} · ${count(row.build.ids.length, "узел", "узла", "узлов")}</summary>
      <div class="bt-map"></div>
      ${row.progress ? steps(row) : btn("btTree", "Открыть билд на дереве ↗", row.id, "bp-outline")}
    </details>`;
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
      <div class="bt-role">${e(row.heroName)} ${row.progress && !row.build.asc ? "→" : "·"} ${e(row.ascName)}</div>
      <h2>${e(row.title)}</h2>
      <div class="bt-chips"><span>Ур. ${p.level}</span>${row.target && row.target.gem !== row.gem ? `<span>Сейчас · ${e(name(row.gem))}</span>` : `<span>${e(row.style)}</span><span>${e(row.element)}</span>`}</div>
      <div class="bt-buttons">
        ${btn("btApply", "Открыть билд " + svg("arrow"), row.id, "gold")}
        <button type="button" data-act="btCompare" aria-pressed="${compare}" title="Сравнить с текущей сборкой">${svg("compare")}Сравнить</button>
        ${btn("btLink", svg("link"), row.id, "bt-copy", "Скопировать ссылку на билд")}
        ${star(row)}
      </div>
    </div>
    ${strategy(row)}
    ${row.progress ? `${instruction(row)}<div class="bt-info bt-early">${treePreview(row)}</div>` : ""}
    <div id="btStats" aria-live="polite"></div>
    <div class="bt-info">
      ${row.progress && !row.progress.endgame ? "" : `<p>${e(row.play)}</p>`}
      <div class="bt-group"><b>${e(name(row.gem))}</b><span>Камни поддержки · ${support.length}</span></div>
      <div class="bt-supports">${support.map((g) => namedIcon(g, "gem")).join("")}</div>
      ${row.progress && !row.progress.endgame ? `<details class="bt-goal"><summary>Как играть в целевой сборке · ур. ${row.target.build.loadout.level}</summary><p>${e(row.play)}</p><p class="bt-tip">${e(row.focus)}</p></details>` : `<p class="bt-tip">${e(row.focus)}</p>`}
      ${row.progress ? "" : treePreview(row)}
      <details id="btGear"><summary>${count(equipment.length, "предмет", "предмета", "предметов")} · ${count(p.skills.length, "умение", "умения", "умений")}</summary>
        <div class="bt-items">${equipment.map((s) => gearEntry(s, p.gear[s])).join("")}</div>
        <div class="bt-items">${p.skills.map(skillEntry).join("")}</div>
      </details>
      <div class="bt-source">По материалам ${row.refs.map(link).join(" · ")}</div>
      ${popularity(row)}
      <details class="bt-notes"><summary>Как отобраны и рассчитаны билды</summary>
        <p>Обновлено 21 декабря 2026 года для версии 1.0. Для актов мы искали быстрые переходы между группами, ранний доступ к умениям и простую экипировку. Варианты с заранее купленными вещами отмечены отдельно. Время прохождения зависит от игрока.</p>
        <p>Для эндгейма учитывали гайды, публичные сборки PoB и данные ${link(["poe.ninja", "https://poe.ninja/poe2/builds/conquerorsofwraeclast"])} в обзорах ${link(buildSource)}. На 20 декабря в выборке 124 079 персонажей обычной торговой лиги Conquerors of Wraeclast. Доля умения рассчитана внутри восхождения, доля восхождения — по всей выборке. Эти числа показывают популярность. Порядок рекомендаций учитывает также назначение и доступность сборки.</p>
        <p>Это адаптации для нашего каталога с одним комплектом оружия. Экипировка, очки, уровни, камни и иногда восхождения изменены. В каждом билде проверены дерево, требования и основная связка. «Первые карты» — до 82 уровня включительно.</p>
        ${
          row.progress
            ? `<p>В начале списка — сборки под ваш класс, восхождение и знакомые узлы, с доступным основным умением и близким уровнем цели. Для прокачки мы составили связные маршруты по деревьям гайдов. Экипировка и камни на промежуточных уровнях служат примером. Наличие камней, слотов и предметов зависит от прохождения.</p>
          <p>Каждый уровень после первого даёт очко. До 24 очков дают задания ${link(["кампании", "https://guidesofexile.com/poe2/kampagne"])}. Ещё до 8 очков дают ${link(["испытания восхождения", "https://poe2db.tw/Ascendancy_class"])}. Очки и ${link(["дух за задания", "https://pathofexile2guides.wiki/mechanics/how-to-get-spirit/"])} по уровню оценены приблизительно.</p>`
            : ""
        }
        <p>Показан урон выбранного умения по обычной цели. Урон серий, приспешников и вторичных эффектов может отличаться. Неучтённые свойства PoB перечислены в редакторе.</p>
      </details>
    </div>`;
  }
  // Draw the two allocations separately. Ascendancies are far outside the
  // main tree. Reuse its real node positions and curves without moving it.
  function allocation(row) {
    const { build, progress } = row;
    const { graph, start, ascStart, edges } = mapped || buildGraph(build);
    const future = new Set(
      progress
        ? [
            ...progress.order.slice(
              progress.passive.length,
              progress.passive.length + 3,
            ),
            ...progress.ascOrder.slice(
              progress.ascIds.length,
              progress.ascIds.length + 2,
            ),
          ]
        : [],
    );
    const taken = new Set([start.id, ascStart?.id, ...build.ids, ...future]);
    const list = build.ids.map((id) => graph[id]);
    function mapPart(root, ascended, label) {
      if (!root) return "";
      const points = [
        root,
        ...list
          .concat([...future].map((id) => graph[id]))
          .filter((n) => !!n.ascendancyName === ascended),
      ];
      const xs = points.map((n) => n.x),
        ys = points.map((n) => n.y);
      const x = Math.min(...xs),
        y = Math.min(...ys);
      const width = Math.max(...xs) - x,
        height = Math.max(...ys) - y;
      const size = Math.max(750, width, height) / 100;
      const pad = size * 6;
      const gold = ascended ? "#c8a7fc" : "#f0c981";
      let path = "",
        upcoming = "";
      for (const [a, b, arc] of edges) {
        if (
          a.hideConnection ||
          b.hideConnection ||
          !!a.ascendancyName !== ascended ||
          !taken.has(a.id) ||
          !taken.has(b.id)
        )
          continue;
        let edge = "M" + a.x + " " + a.y;
        if (arc) {
          const [cx, cy] = arc;
          const radius = Math.hypot(a.x - cx, a.y - cy);
          const sweep =
            (a.x - cx) * (b.y - cy) - (a.y - cy) * (b.x - cx) >= 0 ? 1 : 0;
          edge += `A${radius} ${radius} 0 0 ${sweep} `;
        } else edge += "L";
        edge += b.x + " " + b.y;
        if (future.has(a.id) || future.has(b.id)) upcoming += edge;
        else path += edge;
      }
      const dots = points
        .map((n) => {
          const attr = build.attrs[n.id] ?? progress?.choices[n.id];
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
          return `<circle ${future.has(n.id) ? 'opacity=".38"' : n !== root && progress ? `data-node="${n.id}"` : ""} cx="${n.x}" cy="${n.y}" r="${size * radius}" fill="${colors[attr] || (n === root ? "#fff" : big ? gold : "#302e34")}" stroke="${gold}" stroke-width="${size * 0.35}"><title>${future.has(n.id) ? "Дальше · " : ""}${e(title)}</title></circle>`;
        })
        .join("");
      return `<div><svg viewBox="${x - pad} ${y - pad} ${width + pad * 2} ${height + pad * 2}" role="img" aria-label="${e(label)}">
        ${upcoming ? `<path d="${upcoming}" fill="none" stroke="${gold}" opacity=".35" stroke-dasharray="${size}" stroke-width="${size * 0.6}"/>` : ""}
        <path d="${path}" fill="none" stroke="${gold}" stroke-opacity=".8" stroke-width="${size * (ascended ? 1 : 0.5)}"/>${dots}
      </svg><span>${e(label)}</span></div>`;
    }
    const keys = list.filter((n) => n.isKeystone).map((n) => n.name);
    return (
      mapPart(
        start,
        false,
        "Пассивные · " +
          cost(list, false) +
          " / " +
          (progress?.points ?? limit(list)),
      ) +
      mapPart(
        ascStart,
        true,
        "Восхождение · " +
          cost(list, true) +
          " / " +
          (progress?.cap.ascend ?? 8),
      ) +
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
    const p = displayed.build.loadout;
    const a = BuildResults.data(p, result);
    const fields = [
      ["CombinedDPS", "DPS"],
      ["Life", "Здоровье"],
      ["EnergyShield", "Энерг. щит"],
      ["Mana", "Мана"],
    ];
    const skill = (g, r, tree) => {
      const flames = K.purpleFlames(g, tree);
      return (
        e(name(K.gem(g.skills[g.main]?.id))) +
        (r.minion ? " · приспешник" : "") +
        (flames
          ? " · " + count(flames, "огонь", "огня", "огней") + " Чаюлы"
          : "")
      );
    };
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
      line(a, skill(p, result, displayed.build) + " · обычный враг") +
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
              `${plan.example ? "Пример из редактора" : "Ваша сборка"} · ${skill(plan, base, state) || "без умения"} · ур. ${plan.level} · ${e(K.bosses[plan.config.enemyIsBoss])}`,
            ) +
            "<small>Разница показана относительно сборки в редакторе. У каждой сборки свои условия боя. Урон зависит от числа попаданий и активных эффектов.</small>"
          : pending
        : "");
  }
  let refresh;
  function showDetail() {
    const el = by("btPreview");
    const keepGear = displayed?.id === selected?.id && by("btGear")?.open;
    el.hidden = !selected;
    selectedNode = undefined;
    const config = profile || (filters.focus === "acts" ? { level: 1 } : null);
    displayed = selected ? L.adapt(selected, config) : null;
    if (displayed?.progress && mappedGuide !== selected) {
      mapped = buildGraph(selected.build);
      mappedGuide = selected;
    } else if (!displayed?.progress) {
      mapped = null;
      mappedGuide = null;
    }
    el.innerHTML = displayed ? preview(displayed) : "";
    if (displayed?.progress)
      showChanges(by("btUpgrades"), displayed.build.progression, displayed);
    if (keepGear && displayed) by("btGear").open = true;
    const tree = by("btTreePreview");
    if (tree) {
      const box = tree.querySelector(".bt-map");
      const paintTree = () => {
        if (tree.open && tree.isConnected && displayed && !box.hasChildNodes())
          box.innerHTML = allocation(displayed);
      };
      tree.addEventListener("toggle", paintTree);
      if (displayed.progress) {
        paintTree();
        const b = displayed.build;
        const first = b.ids.findIndex(
          (id) =>
            b.hero !== state.hero ||
            !state.ids.includes(id) ||
            state.attrs[id] !== b.attrs[id],
        );
        selectStep(Math.max(0, first), false);
        box.addEventListener("click", (ev) => {
          const key = ev.target.closest("[data-node]")?.dataset.node;
          if (key) selectStep(b.ids.indexOf(key));
        });
        by("btSteps")?.addEventListener("toggle", () =>
          selectStep(+by("btStepRange").value - 1, false),
        );
      }
    }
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
        inFocus(row) &&
        matchesStage(row) &&
        (!filters.stars || favorites.has(row.id)) &&
        terms.every((q) => row.search.includes(q)),
    );
    if (filters.focus)
      rows.sort((a, b) => a[filters.focus].order - b[filters.focus].order);
    // A checkpoint previews the current card. Only the player's own level
    // should reorder the list and mark a build as a personal recommendation.
    if (profile && !previewLevel) {
      const ranks = new Map(rows.map((r) => [r, score(r)]));
      rows.sort((a, b) => ranks.get(b) - ranks.get(a));
    }
    recommended = profile && !previewLevel ? rows[0] : null;
    if (reset || !rows.includes(selected)) selected = rows[0];
    if (!selected) detail = false;
    const prompt =
      filters.stars && !favorites.size
        ? "Отметьте звёздочкой понравившиеся билды."
        : "Попробуйте другой класс, умение или этап.";
    by("btCount").textContent =
      (classes[filters.hero]?.name || "Все классы") +
      " · " +
      rows.length +
      " из " +
      total(filters.hero) +
      (profile ? " · Ур. " + profile.level : "");
    const resetBtn = form().querySelector('[data-act="btReset"]');
    resetBtn.hidden = !Object.entries(filters).some(
      ([key, value]) => key !== "focus" && value,
    );
    by("btList").innerHTML = rows.length
      ? rows.map(entry).join("")
      : `<div class="bt-empty"><h3>${filters.stars && !favorites.size ? "В избранном пока пусто" : "Билды не найдены"}</h3><p>${prompt}</p>${btn("btReset", "Сбросить фильтры")}</div>`;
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
  function input(el) {
    if (el.id === "btLevel") return setLevel();
    if (el.id === "btQuery") return filter(el);
    if (el.id === "btStepRange") return selectStep(+el.value - 1);
  }
  function filter(el) {
    if (["btLevel", "btBonus", "btAscPoints"].includes(el.id)) {
      if (el.id === "btLevel" && !el.value && !el.validity.badInput)
        return click("btClearLevel");
      return setLevel();
    }
    const k = el.id === "btQuery" ? "search" : el.dataset.bt;
    if (!k || filters[k] === el.value) return;
    filters[k] = el.value;
    detail = false;
    redraw(true);
  }
  function resetFilters(hero = "") {
    Object.assign(filters, {
      hero,
      style: "",
      stage: "",
      search: "",
      stars: false,
    });
    by("btQuery").value = by("bt-stage").value = by("bt-style").value = "";
  }
  function previewAt(level) {
    profile = level ? { level } : null;
    previewLevel = !!level;
    by("btLevel").value = level || "";
    by("btRewards").innerHTML = rewards();
  }
  function focusOn(key) {
    filters.focus = key;
    filters.stage = "";
    if (!total(filters.hero)) filters.hero = "";
    if (previewLevel) previewAt(null);
    else by("btRewards").innerHTML = rewards();
    by("bt-stage").outerHTML = goalControl();
    by("btEdition").innerHTML = edition();
    form().querySelector(".bt-rail").innerHTML = rail();
    form()
      .querySelectorAll('[data-act="btFocus"]')
      .forEach((el) => el.setAttribute("aria-pressed", el.dataset.key === key));
  }
  function click(act, id) {
    const root = by("build");
    switch (act) {
      case "btFocus":
        if (filters.focus === id || !Object.hasOwn(goals, id)) return;
        focusOn(id);
        break;
      case "btMilestone":
      case "btFinal": {
        const final = act === "btFinal";
        const level = final ? selected.build.loadout.level : +id;
        if (!final && !selected.steps?.some((s) => s.level === level)) return;
        if (!detail) scroll = root.scrollTop;
        detail = true;
        previewAt(final && filters.focus !== "acts" ? null : level);
        redraw();
        if (compact.matches) root.scrollTop = 0;
        by("btPreview")
          .querySelector('.bt-milestones [aria-pressed="true"]')
          ?.focus({ preventScroll: true });
        return;
      }
      case "btRelated": {
        const [mode, guide] = id.split(":");
        const next = catalog.find((r) => r.id === guide && r[mode]);
        if (!next) return;
        resetFilters();
        previewAt(null);
        focusOn(mode);
        selected = next;
        detail = true;
        scroll = root.scrollTop = 0;
        redraw();
        by("btPreview").focus({ preventScroll: true });
        return;
      }
      case "btJump": {
        const target = by(id);
        if (target.tagName === "DETAILS") target.open = true;
        target.scrollIntoView({ block: "start" });
        return;
      }
      case "btPrev":
        return selectStep(+by("btStepRange").value - 2);
      case "btNext":
        return selectStep(+by("btStepRange").value);
      case "btStep":
        return selectStep(displayed.build.ids.indexOf(id));
      case "btMatch":
        return setLevel(true);
      case "btMine":
        resetFilters(state.hero);
        if (!total(state.hero)) focusOn("");
        by("btLevel").value = ownLevel();
        return setLevel(true);
      case "btClearLevel":
        previewAt(null);
        return redraw();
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
        if (displayed.progress && compare)
          by("btStats").scrollIntoView({ block: "center" });
        return refresh();
      case "btLink":
        return copy();
      case "btReset":
        resetFilters();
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
    input,
    forCharacter,
    showChanges,
    relevel: (state, level) => L.relevel(catalog, state, level),
    step: () => selectedNode,
    syncLocation,
    stats,
    selection: () => (isOpen() ? displayed : undefined),
    visible: () =>
      isOpen() && (!compact.matches || detail) ? displayed : undefined,
    comparing: () => compare,
    ready: () => !!catalog,
  };
})();
