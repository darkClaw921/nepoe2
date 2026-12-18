const openLoot = (() => {
  const ui = (id) => by("loot" + id);
  const weapons = {
    1: ["Sceptres", "Wands"],
    2: ["Bows", "Quivers"],
    3: ["One Hand Swords", "Two Hand Swords"],
    4: ["Daggers", "Traps"],
    6: ["Two Hand Maces", "One Hand Maces"],
    7: ["Staves", "Foci"],
    8: ["Spears", "Bucklers"],
    9: ["Crossbows", "Traps"],
    10: ["Quarterstaves", "Staves"],
    11: ["Talismans", "Sceptres"],
  };
  const types = {
    All: "Все предметы",
    "Divine Orb": "Божественная сфера",
    "Exalted Orb": "Сфера возвышения",
    "Chaos Orb": "Сфера хаоса",
    Sceptres: "Скипетры",
    Wands: "Жезлы",
    Bows: "Луки",
    Quivers: "Колчаны",
    "One Hand Swords": "Одноручные мечи",
    "Two Hand Swords": "Двуручные мечи",
    Daggers: "Кинжалы",
    Traps: "Ловушки",
    "Two Hand Maces": "Двуручные булавы",
    "One Hand Maces": "Одноручные булавы",
    Staves: "Посохи",
    Foci: "Фокусы",
    Spears: "Копья",
    Bucklers: "Баклеры",
    Crossbows: "Арбалеты",
    Quarterstaves: "Боевые посохи",
    Talismans: "Талисманы",
    Rings: "Кольца",
    Amulets: "Амулеты",
    Belts: "Пояса",
    Boots: "Сапоги",
    Gloves: "Перчатки",
    Helmets: "Шлемы",
    "Body Armours": "Нагрудники",
    Shields: "Щиты",
    Gear: "Оружие и броня",
    Claws: "Когти",
    Flails: "Кистени",
    "One Hand Axes": "Одноручные топоры",
    "Two Hand Axes": "Двуручные топоры",
    Equipment: "Всё снаряжение, флаконы и самоцветы",
    "Stackable Currency": "Сферы и другая валюта",
    "Crest Shields": "Гербовые щиты",
    "Tower Shields": "Башенные щиты",
    Targes: "Тарджеты",
    Jewels: "Самоцветы",
    Charms: "Обереги",
    "Life Flasks": "Флаконы жизни",
    "Mana Flasks": "Флаконы маны",
    Waystones: "Путевые камни",
  };
  const examples = {
    Sceptres: "Гремящий скипетр",
    Wands: "Дымящийся жезл",
    Bows: "Длинный лук",
    Quivers: "Тяжёлый колчан",
    "One Hand Swords": "Короткий меч",
    "Two Hand Swords": "Большой меч",
    Daggers: "Ритуальный кинжал",
    Traps: "Механическая ловушка",
    "Two Hand Maces": "Тяжёлый молот",
    "One Hand Maces": "Железная булава",
    Staves: "Посох молний",
    Foci: "Резной фокус",
    Spears: "Боевое копьё",
    Bucklers: "Круглый баклер",
    Crossbows: "Осадный арбалет",
    Quarterstaves: "Боевой посох",
    Talismans: "Нефритовый талисман",
    Rings: "Золотое кольцо",
    Amulets: "Янтарный амулет",
    Belts: "Кожаный пояс",
    Boots: "Кожаные сапоги",
    Helmets: "Железный шлем",
    "Body Armours": "Кольчуга",
    Shields: "Башенный щит",
    All: "Золотое кольцо",
    Gear: "Железный шлем",
  };
  const gear = [
    ...new Set(Object.values(weapons).flat()),
    "Boots",
    "Gloves",
    "Helmets",
    "Body Armours",
    "Shields",
  ];
  const equipment = [
    "Claws",
    "Flails",
    "One Hand Axes",
    "Two Hand Axes",
    ...gear.filter((k) => k !== "Shields"),
    "Crest Shields",
    "Tower Shields",
    "Targes",
    "Rings",
    "Belts",
    "Amulets",
    "Charms",
    "Life Flasks",
    "Mana Flasks",
    "Jewels",
  ];
  const shields = ["Crest Shields", "Tower Shields", "Targes"];
  function kinds(kind) {
    if (kind === "Equipment") return equipment;
    if (kind === "Shields") return shields;
    if (kind === "Gear")
      return gear.flatMap((k) => (k === "Shields" ? shields : k));
    return [kind];
  }
  const rarity = {
    Any: "Любая",
    Normal: "Обычная",
    Magic: "Волшебная",
    Rare: "Редкая",
    Unique: "Уникальная",
    Low: "Обычная и волшебная",
  };
  const beams = {
    None: "Без луча",
    Yellow: "Жёлтый",
    Orange: "Оранжевый",
    Blue: "Синий",
    Red: "Красный",
    Green: "Зелёный",
    Purple: "Фиолетовый",
    White: "Белый",
  };
  for (const [id, items] of Object.entries({
    Kind: types,
    Rarity: rarity,
    Beam: beams,
  }))
    for (const [key, value] of Object.entries(items))
      ui(id).add(new Option(value.name || value, key));
  const modes = ["Кампания", "Карты", "Фарм"];
  const descriptions = [
    "Все сферы видны. Белое и синее снаряжение скрыто, даже с гнёздами или качеством.",
    "Скрывает обычное снаряжение без гнёзд и качества, кроме выбранных типов класса.",
    "Скрывает обычное и волшебное снаряжение без гнёзд и качества.",
  ];
  const currency = (kind) =>
    kind === "Stackable Currency" || kind.endsWith(" Orb");
  function rule(
    kind,
    rar = "Any",
    border = "#66e0d0",
    bg = "#102d30",
    text = "#dcfff8",
    size = 36,
    beam = "None",
  ) {
    return {
      kind,
      base: "",
      rar,
      border,
      bg,
      text,
      size,
      beam,
      level: 1,
      action: "Show",
      plain: false,
    };
  }
  function preset(id, mode) {
    const rules = [
      rule("Divine Orb", "Any", "#ff452c", "#fff1d3", "#aa1010", 45, "Red"),
      rule("Exalted Orb", "Any", "#ffe191", "#592a0e", "#fff4c6", 41, "Yellow"),
      rule("All", "Unique", "#e48f44", "#311b12", "#ffb46a", 40, "Orange"),
      ...weapons[id].map((k) =>
        rule(
          k,
          mode === 1 ? "Any" : "Rare",
          "#79ebe0",
          "#102f38",
          "#cdfffa",
          38,
          "Green",
        ),
      ),
      rule("All", "Rare", "#e3bf68", "#1e1b10", "#fff189", 32),
    ];
    if (mode === 0) {
      rules.push(
        rule("Stackable Currency", "Any", "#d9bd86", "#241e17", "#ffe5ae", 34),
        { ...rule("Equipment", "Low"), action: "Hide" },
      );
    } else
      rules.push({
        ...rule("Gear", mode === 1 ? "Normal" : "Low"),
        action: "Hide",
        plain: true,
      });
    return { name: classes[id].name + " · " + modes[mode], rules };
  }
  const money = "Stackable Currency";
  const groupLabels = {
    Orbs: "Все сферы",
    [money]: "Вся валюта",
    "One Hand Swords": types["One Hand Swords"],
  };
  for (const kind of [...equipment, "Waystones"].sort((a, b) =>
    types[a].localeCompare(types[b], "ru"),
  ))
    groupLabels[kind] = types[kind];
  function styleGroup(kind, base = "") {
    if (currency(kind)) return (base || kind).includes("Orb") ? "Orbs" : money;
    return kind;
  }
  function groupOverrides(f, group) {
    const styles = f.styles || {};
    return group === "Orbs" && styles[money]
      ? { ...styles[money], ...styles.Orbs }
      : styles[group];
  }
  function itemKind(group) {
    return group === "Orbs" ? money : group;
  }
  function itemKey(kind, base) {
    return JSON.stringify([kind, base.toLowerCase()]);
  }
  function overrides(f, kind, base, local) {
    const group = styleGroup(kind, base);
    const patch = groupOverrides(f, group);
    const item = f.items?.[itemKey(itemKind(group), base || kind)];
    return item || local ? { ...patch, ...local, ...item?.patch } : patch;
  }
  function appearance(f, drop) {
    const original = f.rules[drop.index];
    const patch = overrides(f, drop.kind, drop.base, original?.localStyle);
    return patch && original?.action !== "Hide"
      ? { ...original, ...patch }
      : original;
  }
  // Specialize each Show at its original priority. Hide blocks must remain ahead
  // of later group overrides, even when the item usually falls through to Show.
  function compile(f) {
    const groups = Object.keys(f.styles || {}).sort(
      (a, b) => Number(b === "Orbs") - Number(a === "Orbs"),
    );
    const blocks = [];
    // Base-specific exceptions precede group styles inside the same Show.
    const targets = [
      ...Object.values(f.items || {}).map(
        ({ kind, base, patch: itemPatch }) => ({
          kind,
          base,
          itemPatch,
          patch: groupOverrides(f, styleGroup(kind, base)),
        }),
      ),
      ...groups.map((group) => ({
        kind: itemKind(group),
        orbs: group === "Orbs",
        patch: groupOverrides(f, group),
      })),
    ];
    for (const r of [
      ...f.rules,
      { kind: "All", base: "", level: 1, rar: "Any", action: "Show" },
    ]) {
      if (r.action === "Show") {
        const exact = r.kind.endsWith(" Orb") ? r.kind : r.base.trim();
        for (const { kind, base, patch, orbs, itemPatch } of targets) {
          if (
            r.kind !== "All" &&
            !(kind === money && currency(r.kind)) &&
            !kinds(r.kind).includes(kind)
          )
            continue;
          if (base && exact && base.toLowerCase() !== exact.toLowerCase())
            continue;
          if (orbs && exact && !exact.includes("Orb")) continue;
          blocks.push(
            block(
              {
                ...r,
                ...patch,
                ...r.localStyle,
                ...itemPatch,
                kind,
                base: base || exact,
              },
              orbs && !exact,
            ),
          );
        }
      }
      blocks.push(block({ ...r, ...r.localStyle }));
    }
    return blocks.join("\n\n") + "\n";
  }
  const batchFields = {
    text: "Текст",
    bg: "Фон",
    border: "Рамка",
    size: "Размер",
    beam: "Луч света",
  };
  const inputs = {};
  // The rule editor and the group panel share the same per-base exceptions.
  function ruleTarget(r, f = filter) {
    const base = r.kind.endsWith(" Orb") ? r.kind : r.base.trim();
    let kind = r.kind.endsWith(" Orb") ? money : r.kind;
    if (base && !groupLabels[kind]) {
      kind =
        Object.keys(groupLabels).find((k) => LOOT_BASES[k]?.[base]) || kind;
    }
    const key = itemKey(kind, base);
    const group = groupOverrides(f, styleGroup(kind, base));
    const item = base ? f.items?.[key] : null;
    return {
      kind,
      base,
      key,
      group,
      item,
      style: { ...r, ...group, ...r.localStyle, ...item?.patch },
    };
  }
  function changeStyle(patch) {
    const r = filter.rules[selected];
    const { kind, base, key, group, item } = ruleTarget(r);
    if (base && (group || item)) {
      filter.items = {
        ...filter.items,
        [key]: { kind, base, patch: { ...item?.patch, ...patch } },
      };
    } else if (group || r.localStyle) {
      r.localStyle = { ...r.localStyle, ...patch };
    } else Object.assign(r, patch);
  }
  ui("Inherit").onclick = () => {
    const r = filter.rules[selected];
    const { key, item } = ruleTarget(r);
    if (item) delete filter.items[key];
    delete r.localStyle;
    simulate = false;
    save();
    render();
  };
  function batchValues() {
    const patch = {};
    for (const [key, { enable, input }] of Object.entries(inputs))
      if (enable.checked)
        patch[key] = key === "size" ? Number(input.value) : input.value;
    return patch;
  }
  function batchTarget() {
    const group = ui("BatchKind").value,
      kind = itemKind(group),
      base = ui("BatchItem").value;
    const key = base ? itemKey(kind, base) : group;
    return {
      group,
      kind,
      base,
      key,
      saved: base ? filter.items?.[key]?.patch : filter.styles?.[key],
    };
  }
  function batchSamples(group) {
    const kind = group === "Orbs" ? money : group;
    const names = Object.keys(LOOT_BASES[kind]);
    const bases =
      group === "Orbs"
        ? ["Divine Orb", "Exalted Orb", "Orb of Alchemy"]
        : group === money
          ? ["Scroll of Wisdom", "Chaos Orb", "Mirror of Kalandra"]
          : names.slice(0, 3);
    const target = ui("BatchItem").value;
    return (target ? [target] : bases).map((base, i) =>
      sample(filter, {
        kind,
        base,
        rar: kind === money ? "Any" : ["Rare", "Unique", "Rare"][i],
        plain: true,
        level: 80,
      }),
    );
  }
  function batchPreview() {
    const group = ui("BatchKind").value,
      patch = batchValues();
    const { base, key, saved } = batchTarget();
    const draft = base
      ? { ...filter, items: { ...filter.items, [key]: { patch } } }
      : { ...filter, styles: { ...filter.styles, [group]: patch } };
    const box = ui("BatchPreview");
    box.replaceChildren();
    for (const drop of batchSamples(group)) {
      const item = appearance(draft, drop);
      const tag = document.createElement(base ? "span" : "button");
      if (!base) {
        tag.title = "Настроить отдельно";
        tag.onclick = () => openItem(drop.kind, drop.base);
      }
      tag.textContent = drop.name;
      if (item?.action === "Hide") {
        tag.textContent += " · скрыто";
        tag.className = "batchHidden";
      } else if (item) {
        paint(tag, item);
        if (item.size) tag.style.fontSize = item.size * 0.5 + "px";
        if (item.beam && item.beam !== "None")
          tag.style.boxShadow = "0 0 12px " + item.beam;
      }
      box.append(tag);
    }
    inputs.size.output.textContent = inputs.size.input.value;
    ui("BatchApply").disabled = !Object.keys(patch).length && !saved;
    ui("BatchReset").disabled = !saved && !Object.keys(patch).length;
  }
  function loadBatch() {
    const select = ui("BatchKind"),
      group = select.value || "Orbs";
    select.replaceChildren();
    for (const [key, name] of Object.entries(groupLabels))
      select.add(new Option((filter.styles?.[key] ? "✓ " : "") + name, key));
    select.value = group;
    const picker = ui("BatchItem"),
      previous = picker.value,
      kind = itemKind(group);
    picker.replaceChildren(new Option("Вся группа", ""));
    const names = Object.entries(LOOT_BASES[kind]).filter(
      ([base]) => group !== "Orbs" || base.includes("Orb"),
    );
    names.sort((a, b) => a[1].localeCompare(b[1], "ru"));
    for (const [base, ru] of names) {
      const marked = filter.items?.[itemKey(kind, base)];
      picker.add(new Option((marked ? "✓ " : "") + ru + " · " + base, base));
    }
    picker.value = LOOT_BASES[kind][previous] ? previous : "";
    if (picker.selectedIndex < 0) picker.selectedIndex = 0;
    const { base, saved } = batchTarget();
    const first = batchSamples(group)[0];
    const defaults = { ...rule("All"), ...appearance(filter, first) };
    for (const [key, { enable, input }] of Object.entries(inputs)) {
      enable.checked = saved?.[key] != null;
      input.value = saved?.[key] ?? defaults[key];
    }
    ui("BatchApply").textContent = base
      ? "Применить к предмету"
      : "Применить к группе";
    ui("BatchReset").textContent = base
      ? "Вернуть стиль группы"
      : "Сбросить группу";
    ui("BatchHelp").textContent = base
      ? "Отмеченные параметры действуют только для этой базы во всех видимых редкостях. Остальные наследуются от группы и правил."
      : "Выберите предмет в списке или нажмите на пример для отдельной настройки. Индивидуальные параметры сохранятся при изменении группы.";
    const count = Object.keys(filter.styles || {}).length,
      items = Object.keys(filter.items || {}).length;
    ui("BatchCount").textContent =
      count || items
        ? "· групп " + count + " · предметов " + items
        : "· сферы, мечи и другие предметы";
    batchPreview();
  }
  for (const [key, label] of Object.entries(batchFields)) {
    const row = document.createElement("div"),
      caption = document.createElement("label"),
      enable = document.createElement("input"),
      input = document.createElement(key === "beam" ? "select" : "input"),
      output = document.createElement("output");
    enable.type = "checkbox";
    caption.append(enable, " " + label + " ", output);
    input.id = "batch-" + key;
    input.setAttribute("aria-label", label + " группы");
    if (key === "beam")
      for (const [value, name] of Object.entries(beams))
        input.add(new Option(name, value));
    else if (key === "size") {
      input.type = "range";
      input.min = 18;
      input.max = 45;
    } else input.type = "color";
    inputs[key] = { enable, input, output };
    input.oninput = () => {
      enable.checked = true;
      batchPreview();
    };
    enable.onchange = batchPreview;
    row.append(caption, input);
    ui("BatchFields").append(row);
  }
  ui("BatchKind").onchange = () => {
    ui("BatchItem").value = "";
    loadBatch();
  };
  ui("BatchItem").onchange = loadBatch;
  function openItem(kind, base) {
    ui("Batch").open = true;
    ui("BatchKind").value = styleGroup(kind, base);
    ui("BatchKind").onchange();
    ui("BatchItem").value = base;
    loadBatch();
    ui("Batch").scrollIntoView({ block: "start" });
  }
  function applyBatch(patch) {
    const { group, kind, key, base } = batchTarget();
    const field = base ? "items" : "styles";
    filter[field] = { ...filter[field] };
    const active = Object.keys(patch).length > 0;
    if (active) filter[field][key] = base ? { kind, base, patch } : patch;
    else delete filter[field][key];
    save();
    render();
    toast(
      (base ? LOOT_BASES[kind][base] : groupLabels[group]) +
        " · " +
        (active ? "Оформление применено" : "Настройки сброшены"),
    );
  }
  ui("BatchApply").onclick = () => applyBatch(batchValues());
  ui("BatchReset").onclick = () => applyBatch({});
  function block(r, orbs = false) {
    const lines = [r.action];
    if (r.kind.endsWith(" Orb")) lines.push('BaseType == "' + r.kind + '"');
    else if (r.kind !== "All")
      lines.push(
        "Class == " +
          kinds(r.kind)
            .map((k) => '"' + k + '"')
            .join(" "),
      );
    if (orbs) lines.push('BaseType "Orb"');
    if (r.base.trim()) lines.push('BaseType == "' + r.base.trim() + '"');
    if (r.rar !== "Any")
      lines.push(r.rar === "Low" ? "Rarity <= Magic" : "Rarity == " + r.rar);
    if (r.level > 1) lines.push("ItemLevel >= " + r.level);
    if (r.plain) lines.push("Sockets == 0", "Quality == 0");
    if (r.action === "Show") {
      if (r.size) lines.push("SetFontSize " + r.size);
      for (const [key, color] of Object.entries({
        Text: r.text,
        Background: r.bg,
        Border: r.border,
      }))
        if (color)
          lines.push(
            "Set" +
              key +
              "Color " +
              color
                .slice(1)
                .match(/../g)
                .map((x) => parseInt(x, 16))
                .join(" "),
          );
      if (r.beam && r.beam !== "None") lines.push("PlayEffect " + r.beam);
    }
    return lines.join("\n    ");
  }
  const key = "poe-loot-v1",
    db = read(key) || { drafts: {}, active: {} };
  // Keep edited versions of the previous campaign as personal copies.
  if (!db.campaignVersion) {
    for (const heroId of Object.keys(classes)) {
      const old = heroId + "-0";
      if (!db.drafts[old]) continue;
      db.drafts[heroId + "-user-previous"] = {
        ...db.drafts[old],
        name: db.drafts[old].name + " · Прежняя версия",
      };
      delete db.drafts[old];
    }
    db.campaignVersion = 1;
  }
  let id, current, selected, filter, lastHero;
  function save() {
    db.drafts[current] = filter;
    db.active[id] = current;
    write(key, db);
  }
  function choose(k, index = k.includes("user") ? 0 : 3) {
    clearSearch();
    simulate = false;
    ui("BatchItem").value = "";
    current = k;
    filter = db.drafts[k] || preset(id, Number(k.split("-")[1]));
    selected = index;
    db.active[id] = k;
    write(key, db);
    render();
  }
  function changeHero(next) {
    if (!ui("Catalog").hidden) closeCatalog();
    id = next;
    ui("ClassName").textContent = classes[id].name;
    for (const portrait of ui("Heroes").children)
      portrait.setAttribute("aria-pressed", portrait.dataset.hero === id);
    db.treeHero = hero.value;
    db.lootHero = id;
    choose(db.active[id] || id + "-0");
  }
  function asset(name) {
    return (
      'url("' +
      (window.inlineAssets?.[name] || "assets/" + name + ".webp") +
      '")'
    );
  }
  for (const [key, c] of Object.entries(classes)) {
    const portrait = button(ui("Heroes"), c.name, () => changeHero(key));
    portrait.dataset.hero = key;
    portrait.style.setProperty("--portrait", asset(key));
  }
  ui("Templates").style.setProperty("--backdrop", asset("art1"));
  let hiddenList = false,
    formerScroll = 0,
    results = [],
    rendered = 0;
  const grades = ["Normal", "Magic", "Rare", "Unique"];
  const catalogLabels = {
    ...types,
    "Quest Items": "Предметы заданий",
    "Uncut Gems": "Неогранённые камни",
    Augment: "Руны и усиления",
    "Map Fragments": "Фрагменты карт",
    Tablet: "Скрижали",
    Relics: "Реликвии",
    Omen: "Предзнаменования",
    "Trial Coins": "Монеты испытаний",
    "Pinnacle Keys": "Ключи боссов",
    "Vault Keys": "Ключи хранилища",
  };
  const catalogKinds = [
    "Stackable Currency",
    ...Object.keys(LOOT_BASES)
      .filter((k) => k !== "Stackable Currency")
      .sort((a, b) => catalogLabels[a].localeCompare(catalogLabels[b], "ru")),
  ];
  ui("Category").add(new Option("Все типы", ""));
  for (const kind of catalogKinds)
    ui("Category").add(new Option(catalogLabels[kind], kind));
  ui("Grade").add(new Option("Все редкости", ""));
  for (const grade of grades) ui("Grade").add(new Option(rarity[grade], grade));
  function closeCatalog() {
    ui("Catalog").hidden = true;
    ui("Editor").hidden = false;
    by("loot").scrollTop = formerScroll;
  }
  function appendPage() {
    const fragment = document.createDocumentFragment();
    for (const { kind, grade, name, base, index } of results.slice(
      rendered,
      rendered + 96,
    )) {
      const item = appearance(filter, { kind, base, index });
      const canStyle =
        !hiddenList &&
        groupLabels[styleGroup(kind, base)] &&
        LOOT_BASES[kind]?.[base];
      const card = document.createElement(
        canStyle ? "div" : filter.rules[index] ? "button" : "div",
      );
      card.className = "catalogCard";
      const tag = document.createElement("span");
      tag.textContent = name;
      tag.title = base;
      tag.dataset.grade = grade;
      if (item && !hiddenList) {
        paint(tag, item);
        if (item.size) tag.style.fontSize = item.size * 0.5 + "px";
      }
      const meta = document.createElement("span");
      meta.textContent =
        catalogLabels[kind] + (grade ? " · " + rarity[grade] : "");
      const note = document.createElement("span");
      note.textContent = filter.rules[index]
        ? "Правило " + (index + 1) + " · " + title(filter.rules[index]) + " →"
        : item
          ? "Оформление группы"
          : "Стандартный вид";
      if (filter.rules[index]) {
        const target = canStyle
          ? button(card, note.textContent, null, "catalogLink")
          : card;
        target.onclick = () => {
          closeCatalog();
          clearSearch();
          selectRule(index);
          $(".lootEdit").scrollIntoView({ block: "start" });
        };
      }
      card.prepend(tag, meta);
      if (!canStyle || !filter.rules[index]) card.append(note);
      if (canStyle)
        button(
          card,
          filter.items?.[itemKey(kind, base)]
            ? "Изменить стиль предмета"
            : "Настроить предмет",
          () => {
            closeCatalog();
            openItem(kind, base);
          },
          "catalogItem",
        );
      fragment.append(card);
    }
    rendered += fragment.childElementCount;
    ui("Results").append(fragment);
    ui("More").hidden = rendered >= results.length;
    ui("More").textContent =
      "Показать ещё · " + rendered + " из " + results.length;
  }
  function checkCatalog() {
    const level = Math.max(
      1,
      Math.min(100, Math.floor(Number(ui("ItemLevel").value)) || 1),
    );
    const query = ui("Find").value.trim().toLowerCase();
    const category = ui("Category").value,
      gradeFilter = ui("Grade").value;
    const plain = !ui("Improved").checked;
    const counts = [0, 0];
    results = [];
    function inspect(kind, base, name) {
      if (category && category !== kind) return;
      if (
        query &&
        !(name + " " + base + " " + catalogLabels[kind])
          .toLowerCase()
          .includes(query)
      )
        return;
      for (const grade of equipment.includes(kind) ||
      [
        "Waystones",
        "Relics",
        "Tablet",
        "All",
        "Gear",
        "Equipment",
        "Shields",
      ].includes(kind)
        ? grades
        : [""]) {
        if (gradeFilter && grade !== gradeFilter) continue;
        const { index } = sample(filter, {
          kind,
          base,
          level,
          plain: plain || currency(kind),
          rar: grade || "None",
        });
        const isHidden = filter.rules[index]?.action === "Hide";
        counts[Number(isHidden)]++;
        if (isHidden === hiddenList)
          results.push({ kind, base, name, grade, index });
      }
    }
    const custom = new Map(
      filter.rules
        .filter((r) => r.base.trim())
        .map((r) => [r.base.trim().toLowerCase(), r]),
    );
    for (const kind of catalogKinds) {
      for (const [base, name] of Object.entries(LOOT_BASES[kind])) {
        custom.delete(base.toLowerCase());
        inspect(kind, base, name);
      }
    }
    for (const r of custom.values())
      inspect(r.kind, r.base.trim(), r.base.trim());
    ui("Visible").textContent = "Видно · " + counts[0];
    ui("Hidden").textContent = "Скрыто · " + counts[1];
    ui("Visible").setAttribute("aria-pressed", !hiddenList);
    ui("Hidden").setAttribute("aria-pressed", hiddenList);
    ui("Explain").textContent = results.length
      ? hiddenList
        ? "В игре эти подписи скрыты. Здесь показаны исходные цвета редкости."
        : "Цвет и размер подписи зависят от правила. Нажмите на предмет с номером правила, чтобы изменить его."
      : "Нет совпадений для выбранных условий.";
    ui("Results").replaceChildren();
    rendered = 0;
    appendPage();
  }
  ui("Clear").onclick = () => {
    for (const field of ["Find", "Category", "Grade"]) ui(field).value = "";
    ui("Improved").checked = false;
    ui("ItemLevel").value = 80;
    checkCatalog();
  };
  ui("Return").onclick = closeCatalog;
  ui("More").onclick = appendPage;
  ui("Visible").onclick = () => {
    hiddenList = false;
    checkCatalog();
  };
  ui("Hidden").onclick = () => {
    hiddenList = true;
    checkCatalog();
  };
  for (const field of ["Find", "Category", "Grade", "Improved", "ItemLevel"])
    ui(field).oninput = checkCatalog;
  ui("ItemLevel").onchange = (e) =>
    (e.target.value = Math.max(
      1,
      Math.min(100, Math.floor(Number(e.target.value))),
    ));
  ui("Check").onclick = ui("Inspect").onclick = () => {
    formerScroll = by("loot").scrollTop;
    ui("CatalogTitle").textContent = filter.name || "Вся добыча";
    ui("Editor").hidden = true;
    ui("Catalog").hidden = false;
    by("loot").scrollTop = 0;
    hiddenList = false;
    ui("Clear").click();
  };
  ui("Back").onclick = () => (by("loot").scrollTop = 0);
  function samplePool() {
    const pool = [
      rule("Divine Orb"),
      rule("Exalted Orb"),
      rule("Rings", "Unique"),
      rule(weapons[id][0], "Rare"),
      rule("Helmets", "Normal"),
      rule("Boots", "Magic"),
    ];
    for (const r of pool) {
      r.plain = !currency(r.kind);
      r.level = 80;
    }
    return pool;
  }
  // Resolve the first matching rule for a representative drop, including overlap.
  function sample(f, r) {
    const kind =
      r.kind === "All" && r.base.trim()
        ? ruleTarget(r, f).kind
        : r.kind === "All"
          ? "Rings"
          : ["Gear", "Equipment"].includes(r.kind)
            ? "Helmets"
            : r.kind === "Shields"
              ? "Tower Shields"
              : r.kind;
    const base =
      r.base.trim() ||
      (kind === "Stackable Currency"
        ? "Chaos Orb"
        : currency(kind)
          ? kind
          : "");
    const quality = r.plain ? 0 : 1;
    const rar = currency(kind)
      ? "None"
      : r.rar === "Any" || r.rar === "Low"
        ? "Normal"
        : r.rar;
    const index = f.rules.findIndex(
      (x) =>
        (x.kind === "All" ||
          x.kind === kind ||
          (currency(kind) &&
            (x.kind === "Stackable Currency" || x.kind === base)) ||
          kinds(x.kind).includes(kind)) &&
        (!x.base.trim() ||
          x.base.trim().toLowerCase() === base.toLowerCase()) &&
        (x.rar === "Any" ||
          x.rar === rar ||
          (x.rar === "Low" && ["Normal", "Magic"].includes(rar))) &&
        x.level <= r.level &&
        (!x.plain || !quality),
    );
    return {
      index,
      kind,
      base,
      name:
        LOOT_BASES[kind]?.[base] ||
        r.base.trim() ||
        examples[kind] ||
        types[kind],
    };
  }
  let simulate = false;
  const title = (r) =>
    r.base.trim() ||
    (r.kind === "All"
      ? {
          Unique: "Уникальные предметы",
          Rare: "Редкие предметы",
          Normal: "Обычные предметы",
          Magic: "Волшебные предметы",
          Low: "Обычные и волшебные предметы",
        }[r.rar] || types.All
      : types[r.kind]);
  function paint(tag, item) {
    Object.assign(tag.style, {
      backgroundColor: item.bg,
      color: item.text,
      borderColor: item.border,
    });
  }
  function selectRule(i) {
    selected = i;
    simulate = false;
    render();
    if (matchMedia("(max-width:760px)").matches)
      ui("Scene").scrollIntoView({ block: "start" });
  }
  function preview(f = filter, index = selected, whole = simulate) {
    const scene = ui("Scene"),
      drops = ui("Drops");
    scene.style.backgroundImage =
      'linear-gradient(90deg,#090c12ee,#090c1255),url("' +
      (window.inlineAssets?.[id] || "assets/" + id + ".webp") +
      '")';
    drops.replaceChildren();
    ui("Single").setAttribute("aria-pressed", !whole);
    ui("Sim").setAttribute("aria-pressed", whole);
    function show(drop, example) {
      const item = appearance(f, drop);
      if (item?.action === "Hide") return false;
      const tag = button(drops, drop.name, () => {
        if (f.rules[drop.index]) {
          clearSearch();
          selectRule(drop.index);
          return;
        }
        modal(
          "Добавить правило?",
          types[example.kind] +
            " · " +
            rarity[example.rar] +
            (item
              ? ". Используется оформление группы."
              : ". Сейчас этот предмет отображается стандартно."),
        );
        const row = actions();
        button(row, "Отмена", () => dialog.close());
        button(
          row,
          "Добавить правило",
          () => {
            dialog.close();
            clearSearch();
            filter.rules.unshift(rule(example.kind, example.rar));
            selected = 0;
            save();
            selectRule(0);
          },
          "gold",
        );
      });
      tag.disabled = f !== filter;
      if (item) {
        paint(tag, item);
        if (item.size)
          tag.style.fontSize = item.size * (whole ? 0.41 : 0.57) + "px";
        if (!whole && item.beam && item.beam !== "None")
          tag.style.setProperty("--beam", item.beam);
        tag.title = f.rules[drop.index]
          ? "Правило " + (drop.index + 1) + " · " + title(item)
          : "Оформление группы";
      } else tag.title = "Стандартный вид · Добавить правило";
      return true;
    }
    const hint = ui("Hint");
    if (whole) {
      const pool = samplePool();
      let visible = 0;
      for (const r of pool) {
        if (show(sample(f, r), r)) visible++;
      }
      hint.textContent =
        (f === filter ? "Ур. 80" : f.name) +
        " · Видно " +
        visible +
        " из " +
        pool.length +
        (f === filter ? " · Нажмите на подпись для настройки" : "");
      if (!visible) drops.textContent = "Вся добыча скрыта";
    } else {
      const resolved = sample(f, f.rules[index]);
      if (!show(resolved)) drops.textContent = resolved.name + " · скрыто";
      hint.textContent =
        resolved.index !== index
          ? "Для этого примера первым сработает правило " +
            (resolved.index + 1) +
            " · " +
            title(f.rules[resolved.index])
          : "Правило " + (index + 1) + " · " + title(f.rules[index]);
    }
  }
  ui("Single").onclick = () => {
    simulate = false;
    preview();
  };
  ui("Sim").onclick = () => {
    simulate = true;
    preview();
  };
  function hover(b, f, i, whole = false) {
    b.onmouseenter = b.onfocus = () => preview(f, i, whole);
    b.onmouseleave = b.onblur = () => preview();
  }
  function library() {
    const saved = ui("Saved");
    saved.replaceChildren();
    const pool = samplePool();
    const visibleDrops = (f) =>
      pool
        .map((r) => sample(f, r))
        .filter((drop) => f.rules[drop.index]?.action !== "Hide");
    ui("Count").textContent =
      "В примере видно " + visibleDrops(filter).length + " из " + pool.length;
    modes.forEach((name, m) => {
      const k = id + "-" + m,
        f = db.drafts[k] || preset(id, m);
      const b =
        ui("Templates").children[m] ||
        button(ui("Templates"), "", () => choose(id + "-" + m));
      b.replaceChildren();
      b.setAttribute("aria-pressed", k === current);
      const scene = document.createElement("span");
      scene.className = "lootExample";
      const drops = visibleDrops(f);
      for (const drop of drops) {
        const label = document.createElement("span");
        label.textContent = drop.name;
        const match = appearance(f, drop);
        if (match) {
          paint(label, match);
          if (match.size)
            label.style.fontSize = Math.max(12, match.size * 0.37) + "px";
        }
        scene.append(label);
      }
      if (!drops.length) scene.textContent = "Вся добыча скрыта";
      const header = document.createElement("span"),
        count = document.createElement("span"),
        info = document.createElement("span");
      header.className = "lootCaption";
      count.textContent = drops.length + " из " + pool.length;
      header.append(name, count);
      info.className = "lootDescription";
      info.textContent = db.drafts[k]
        ? "Изменено · " + f.rules.length + " правил"
        : descriptions[m];
      b.append(scene, header, info);
      hover(b, f, 0, true);
      saved.add(new Option(f.name || name, k));
    });
    for (const [k, f] of Object.entries(db.drafts))
      if (k.startsWith(id + "-user"))
        saved.add(new Option(f.name || "Без названия", k));
    saved.value = current;
  }
  ui("Saved").onchange = (e) => choose(e.target.value);
  function clearSearch() {
    ui("Search").value = "";
    ui("Group").selectedIndex = 0;
  }
  function list() {
    const box = ui("Rules"),
      query = ui("Search").value.toLowerCase().trim(),
      group = ui("Group").value;
    box.replaceChildren();
    filter.rules.forEach((r, i) => {
      const category = currency(r.kind)
        ? "Валюта"
        : r.kind === "All"
          ? "Общие правила"
          : "Снаряжение";
      const hidden = r.action === "Hide";
      if (
        group === "Скрытые"
          ? !hidden
          : group !== "Все категории" && group !== category
      )
        return;
      if (
        ![
          title(r),
          types[r.kind],
          r.kind,
          examples[r.kind],
          rarity[r.rar],
          category,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)
      )
        return;
      const row = document.createElement("div");
      row.className = "lootRow";
      row.dataset.index = i;
      row.classList.toggle("active", selected === i);
      const b = button(row, "", () => selectRule(i));
      b.setAttribute("aria-pressed", selected === i);
      const number = document.createElement("span"),
        name = document.createElement("b"),
        info = document.createElement("span");
      number.textContent = i + 1;
      name.textContent = title(r);
      if (hidden) name.style.textDecoration = "line-through";
      else paint(name, ruleTarget(r).style);
      info.textContent = [
        r.kind === "All" || currency(r.kind)
          ? category
          : r.rar === "Any"
            ? "Любая редкость"
            : rarity[r.rar],
        r.level > 1 ? "от ур. " + r.level : "",
        r.plain ? "без гнёзд и качества" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      b.append(number, name, info);
      hover(b, filter, i);
      const toggle = button(
        row,
        hidden ? "Скрыто" : "Видно",
        () => {
          r.action = hidden ? "Show" : "Hide";
          selected = i;
          save();
          render();
        },
        "lootToggle",
      );
      toggle.title = (hidden ? "Показать" : "Скрыть") + " · " + title(r);
      toggle.setAttribute("aria-pressed", !hidden);
      box.append(row);
    });
    if (!box.children.length)
      button(box, "Нет совпадений · Сбросить поиск", () => {
        clearSearch();
        list();
      });
    ui("Code").textContent = compile(filter);
    preview();
  }
  ui("Search").oninput = ui("Group").onchange = list;
  for (const [label, text, bg, border] of [
    ["Золото", "#fff189", "#1e1b10", "#e3bf68"],
    ["Лёд", "#cdfffa", "#102f38", "#79ebe0"],
    ["Огонь", "#ffb46a", "#311b12", "#e48f44"],
    ["Сирень", "#f8eaff", "#382351", "#cb9afd"],
    ["Алый", "#aa1010", "#fff1d3", "#ff452c"],
  ]) {
    const b = button(ui("Palettes"), label, () => {
      changeStyle({ text, bg, border });
      simulate = false;
      save();
      render();
    });
    paint(b, { text, bg, border });
    const palette = button(ui("BatchPalettes"), label, () => {
      for (const [key, value] of Object.entries({ text, bg, border })) {
        inputs[key].input.value = value;
        inputs[key].enable.checked = true;
      }
      batchPreview();
    });
    paint(palette, { text, bg, border });
  }
  const fields = {
    Base: "base",
    Kind: "kind",
    Action: "action",
    Level: "level",
    Rarity: "rar",
    Text: "text",
    Bg: "bg",
    Border: "border",
    Size: "size",
    Beam: "beam",
    Plain: "plain",
  };
  function sync() {
    const r = filter.rules[selected];
    ui("Heading").textContent = title(r);
    ui("Style").hidden = r.action === "Hide";
    const { style, item, group } = ruleTarget(r);
    const custom = !!(item || r.localStyle);
    ui("Inheritance").hidden = !group && !custom;
    ui("StyleSource").textContent = custom
      ? item
        ? "Свой стиль предмета"
        : "Свой стиль правила"
      : "Стиль группы · правки применятся к выбранному " +
        (r.kind.endsWith(" Orb") || r.base.trim() ? "предмету" : "правилу");
    ui("Inherit").hidden = !custom;
    ui("Inherit").textContent = group
      ? "Вернуть стиль группы"
      : "Вернуть стиль правила";
    for (const [field, prop] of Object.entries(fields))
      if (Object.hasOwn(batchFields, prop)) ui(field).value = style[prop];
    ui("SizeValue").textContent = style.size;
    ui("Rarity").disabled = currency(r.kind);
    ui("PlainRow").hidden = ui("BaseRow").hidden = currency(r.kind);
  }
  function render() {
    selected = Math.min(selected, filter.rules.length - 1);
    ui("Name").value = filter.name;

    ui("Up").disabled = !selected;
    ui("Down").disabled = selected === filter.rules.length - 1;
    ui("Remove").disabled = filter.rules.length === 1;
    ui("Reset").textContent = current.includes("user")
      ? "Удалить фильтр"
      : "Восстановить заготовку";
    for (const [field, prop] of Object.entries(fields))
      ui(field)[prop === "plain" ? "checked" : "value"] =
        filter.rules[selected][prop];
    sync();
    loadBatch();
    library();
    list();
  }
  for (const [field, prop] of Object.entries(fields))
    ui(field).oninput = (e) => {
      simulate = false;
      const el = e.target,
        r = filter.rules[selected];
      const value =
        prop === "plain"
          ? el.checked
          : prop === "size" || prop === "level"
            ? Math.max(1, Math.min(100, Math.floor(Number(el.value))))
            : el.value;
      if (Object.hasOwn(batchFields, prop)) changeStyle({ [prop]: value });
      else r[prop] = value;
      if ((prop === "kind" || prop === "base") && r.localStyle) {
        Object.assign(r, r.localStyle);
        delete r.localStyle;
      }
      if (prop === "base") el.value = r.base = r.base.replace(/["\\#]/g, "");
      if (currency(r.kind)) {
        ui("Base").value = r.base = "";
        ui("Rarity").value = r.rar = "Any";
        ui("Plain").checked = r.plain = false;
      }
      save();
      sync();
      loadBatch();
      library();
      list();
    };
  ui("Level").onchange = () =>
    (ui("Level").value = filter.rules[selected].level);
  ui("Name").oninput = (e) => {
    filter.name = e.target.value;
    save();
    library();
  };
  function create(f) {
    const k = id + "-user" + Date.now();
    db.drafts[k] = f;
    choose(k);
    ui("Name").closest("details").open = true;
    ui("Name").select();
  }
  ui("New").onclick = () =>
    create({
      name: classes[id].name + " · Новый фильтр",
      rules: [rule(weapons[id][0])],
    });
  ui("Copy").onclick = () =>
    create({
      name: filter.name + " · Копия",
      rules: filter.rules.map((r) => ({ ...r })),
      styles: { ...filter.styles },
      items: { ...filter.items },
    });
  ui("Reset").onclick = () => {
    if (!confirm(ui("Reset").textContent + "? Изменения будут потеряны."))
      return;
    delete db.drafts[current];
    choose(current.includes("user") ? id + "-0" : current);
  };
  function commit() {
    save();
    render();
    ui("Rules").querySelector(".active")?.scrollIntoView({ block: "nearest" });
  }
  ui("Add").onclick = () => {
    modal("Добавить предмет");
    const search = document.createElement("input");
    search.placeholder = "Название на русском или английском";
    body.append(search);
    const choices = document.createElement("div");
    choices.id = "lootChoices";
    body.append(choices);
    function populate() {
      choices.replaceChildren();
      const query = search.value.trim().toLowerCase();
      for (const [kind, name] of Object.entries(types)) {
        if (!(name + " " + kind).toLowerCase().includes(query)) continue;
        button(choices, name, () => {
          dialog.close();
          clearSearch();
          simulate = false;
          selected = kind === "All" ? filter.rules.length : 0;
          filter.rules.splice(selected, 0, rule(kind));
          ui("Conditions").open = true;
          commit();
          selectRule(selected);
        });
      }
      if (!choices.children.length)
        choices.textContent =
          "Для точной базы выберите «Все предметы» и укажите название в условиях.";
    }
    search.oninput = populate;
    populate();
    search.focus();
  };
  ui("Remove").onclick = () => {
    filter.rules.splice(selected, 1);
    commit();
  };
  for (const [field, step] of [
    ["Up", -1],
    ["Down", 1],
  ])
    ui(field).onclick = () => {
      const rules = filter.rules;
      const [r] = rules.splice(selected, 1);
      selected += step;
      rules.splice(selected, 0, r);
      commit();
    };
  ui("Console").onclick = () => openConsoleSync(filter.name, compile(filter));
  ui("CopyCode").onclick = async () => {
    const code = ui("Code").textContent;
    try {
      await navigator.clipboard.writeText(code);
      toast("Код фильтра скопирован");
    } catch {
      modal("Код фильтра", "Скопируйте выделенный текст вручную.");
      const raw = document.createElement("textarea");
      raw.readOnly = true;
      raw.rows = 10;
      raw.value = code;
      raw.setAttribute("aria-label", "Код фильтра");
      body.append(raw);
      raw.focus();
      raw.select();
    }
  };
  ui("Export").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([ui("Code").textContent], { type: "text/plain" }),
    );
    a.download =
      (filter.name.trim().replace(/[\\/:*?"<>|]/g, "_") || "PoE2") + ".filter";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  let showConsole =
    new URLSearchParams(location.search).get("install") === "console";
  let initialView = new URLSearchParams(location.search).get("campaign");
  return () => {
    if (lastHero !== hero.value) {
      lastHero = hero.value;
      changeHero(
        db.treeHero === lastHero && classes[db.lootHero]
          ? db.lootHero
          : lastHero,
      );
    }
    if (showConsole) {
      showConsole = false;
      ui("Console").click();
    }
    if (initialView === "groups") {
      ui("Batch").open = true;
      ui("Batch").scrollIntoView({ block: "start" });
      initialView = null;
    }
    if (initialView === "visible" || initialView === "hidden") {
      choose(id + "-0");
      ui("Check").click();
      if (initialView === "hidden") ui("Hidden").click();
      initialView = null;
    }
  };
})();
