// A workbench is a disposable copy. Only "apply" replaces a slot in the saved plan.
(() => {
  const K = BuildKit,
    {
      e,
      multiline,
      name,
      btn,
      opt,
      select,
      field,
      tabs,
      toggle,
      icon,
      allSlots,
      sourceLink,
      requirements,
      baseStats,
      statText,
      itemTitle,
    } = BuildUI;
  const sources = K.sources;
  const sides = { 0: "Оба типа", 1: "Префиксы", 2: "Суффиксы" };
  const tags = {
    attack: "Атака",
    damage: "Урон",
    physical: "Физический",
    fire: "Огонь",
    cold: "Холод",
    lightning: "Молния",
    chaos: "Хаос",
    life: "Здоровье",
    resource: "Ресурсы",
    defences: "Защита",
    mana: "Мана",
    crit: "Критический удар",
    critical: "Критический удар",
    speed: "Скорость",
    resistance: "Сопротивление",
    caster: "Чары",
    attribute: "Характеристики",
    elemental: "Стихии",
    minion: "Приспешники",
    gem: "Камни",
    flask: "Флаконы",
    physical_damage: "Физический урон",
    elemental_damage: "Урон стихиями",
    defense: "Защита",
    bleed: "Кровотечение",
    poison: "Яд",
    jewellery: "Бижутерия",
    curse: "Проклятия",
    aura: "Аура",
  };
  const verbs = {
    transmute: "Обычный → волшебный с одним свойством",
    augment: "Добавляет свойство волшебному предмету",
    regal: "Волшебный → редкий, добавляет свойство",
    alchemy:
      "Обычный или волшебный → редкий с четырьмя свойствами. Исходные свойства заменяются",
    exalt: "Добавляет свойство редкому предмету",
    chaos: "Заменяет одно случайное свойство редкого предмета",
    annul: "Удаляет одно случайное свойство",
    divine: "Меняет значения в границах текущих уровней свойств",
    fracture: "Закрепляет одно случайное свойство на редком предмете",
  };
  const chooseSlots = () => {
    const slots = allSlots();
    if (!Object.keys(slots).some((s) => s.startsWith("Jewel ")))
      slots["Jewel 0"] = "Самоцвет · просмотр";
    return slots;
  };
  const rangeLabel = (a, b) => (a === b ? String(a) : a + "…" + b);
  const create = (slot, item) => ({
    slot,
    item: structuredClone(item),
    log: [],
    mode: item?.unique ? "special" : "add",
    show: "yes",
    q: "",
    side: "0",
    tag: "",
    source: "",
    sort: "type",
    grade: 0,
    replace: "",
    message: "",
  });
  function applyIssue(c, p) {
    if (c.slot === "Jewel 0")
      return "Выберите гнездо на дереве для установки самоцвета.";
    if (c.slot === "Ring 3" && !state.ids.includes(K.unlocks.ring))
      return "Для третьего кольца нужна «Разверстая пядь».";
    if (c.slot === "Weapon 2")
      return K.handIssue(p.gear["Weapon 1"], c.item, state.ids);
    return "";
  }
  function edit(c, item, note) {
    if (c.item) c.log.push({ item: c.item, note });
    if (c.log.length > 60) c.log.shift();
    c.item = item;
    c.message = note;
    c.replace = "";
  }
  function undo(c) {
    const last = c.log.pop();
    if (last) {
      c.item = last.item;
      c.message = "Отменено · " + last.note;
      c.replace = "";
    }
  }
  function values(key, template, values, locked = false) {
    const inputs = K.ranges(template)
      .map(([a, b, scale], n) => {
        const lo = Math.min(a, b),
          hi = Math.max(a, b);
        if (lo === hi) return "";
        const v = values[n],
          k = key + ":" + n;
        return `<label class="bp-range"><span>${e(rangeLabel(a, b))}</span><input aria-label="Разброс ${e(rangeLabel(a, b))}" type="range" data-field="range:${k}" min="${lo}" max="${hi}" step="${1 / scale}" value="${v}" ${locked ? "disabled" : ""}><input aria-label="Значение ${n + 1} · ${e(rangeLabel(a, b))}" type="number" data-field="value:${k}" value="${v}" min="${lo}" max="${hi}" step="${1 / scale}" ${locked ? "disabled" : ""}></label>`;
      })
      .join("");
    return inputs ? `<div class="bp-rolls">${inputs}</div>` : "";
  }
  function modRow(item, r, n) {
    const m = K.affix(r.id),
      label = K.sideName(m.side) + " · ур. " + m.lvl;
    return `<div class="bp-currentmod">
    <div class="bp-row"><span class="bp-hint">${n + 1}. ${label}${m.source ? " · " + e(sources[m.source] || m.source) : ""}</span><div class="bp-actions">
    ${btn("lock", r.locked ? "Закреплено" : "Закрепить", n, "bp-tiny " + (r.locked ? "bp-locked" : ""), r.locked ? "Разрешить замену" : "Защитить от удаления и переброса в симуляции", item.corrupt)}
    ${btn("removeMod", "×", n, "bp-x", "Снять свойство", r.locked || item.corrupt)}</div></div>
    <div class="bp-explicit">${multiline(statText(m, "en", r.values))}</div>
    ${values(n, m.en, r.values, r.locked || item.corrupt)}
   </div>`;
  }
  function itemCard(c, p) {
    const x = c.item,
      slot = c.slot,
      worn = p.gear[slot];
    const base = K.base(x),
      info = K.info(x),
      issue = applyIssue(c, p);
    const warn =
      slot === "Weapon 1" && K.handIssue(x, p.gear["Weapon 2"], state.ids);
    const action = `<div class="bp-row bp-title">${select("slot", "Ячейка", chooseSlots(), slot)}${btn("pickItem", x ? "Сменить предмет" : "+ Предмет", slot, "bp-outline")}</div>`;
    const footer = worn
      ? btn(
          "unequip",
          "Снять предмет",
          slot,
          "bp-link",
          "Снять · " + name(K.info(worn)),
        )
      : "";
    if (!x)
      return `<div class="bp-card bp-pad">${action}
     <div class="bp-placeholder"><h3>Свободная ячейка</h3><p>Найдите базу или уникальный предмет. Можно также вставить текст, скопированный из игры.</p>${btn("pickItem", "Выбрать из каталога", slot, "gold")}${btn("pasteItem", "Вставить из игры", slot)}</div></div>`;
    const attrs = baseStats(base);
    const fixed = (key, cls) =>
      info[key]
        ? `<div class="${cls}">${multiline(statText(info, key, x[key]))}${values(key, info[key], x[key], x.corrupt)}</div>`
        : "";
    const rarities = { ...K.rarity };
    if (!x.unique) {
      delete rarities.unique;
      if (K.limited(base)) delete rarities.rare;
    }
    const active = K.limited(base)
      ? toggle("itemActive", "Эффект активен", x.active)
      : "";
    const over =
      x.mods.some((r) => K.affix(r.id).lvl > x.ilvl) ||
      [1, 2].some((s) => K.taken(x, s) > K.cap(x, s));
    return `<div class="bp-card bp-pad bp-workpiece">${action}
    <div class="bp-object ${x.rarity}">${icon(info)}<div><h2>${e(name(info))}</h2>${sourceLink(info)}
    <div class="bp-hint">${e(x.unique ? name(base) : K.types[base.type])} · ${e(requirements(x.unique ? { ...base, level: Math.max(base.level || 0, info.level || 0) } : base))}</div></div></div>
    ${attrs ? '<div class="bp-base">База · ' + e(attrs) + "</div>" : ""}
    <div class="bp-fields bp-itemfields">
      ${select("rarity", "Редкость", rarities, x.rarity, "", !!x.unique || x.corrupt)}
      ${field("ilvl", "Ур. предмета", x.ilvl, 1, 100, "", 1, x.corrupt)}
      ${base.quality ? field("quality", "Качество, %", x.quality, 0, 30, "", 1, x.corrupt) : ""}
    </div>
    ${active}<div id="bpLocal"></div>
    ${x.corrupt ? '<div class="bp-issues">Осквернённый или отражённый предмет. Изменения недоступны.</div>' : ""}
    ${x.unknown?.length ? `<div class="bp-issues">Не распознано, исключено из расчёта${x.unknown.map((t) => "<div>" + e(t) + "</div>").join("")}${btn("discardUnknown", "Убрать эти строки", "", "bp-link")}</div>` : ""}
    ${over ? '<div class="bp-issues">Уровень или редкость не подходят для выбранных свойств. Уберите лишние или измените параметры.</div>' : ""}
    ${info.choices ? select("choice", "Встроенное умение", Object.fromEntries([...(x.choice === -1 ? [["-1", "Не определено"]] : []), ...info.choices.map((pair, i) => [i, pair[1]])]), x.choice, "", x.corrupt) : ""}
    ${fixed("implicit", "bp-implicit")}${fixed("explicit", "bp-fixed bp-explicit")}
    ${
      x.unique
        ? ""
        : `<div class="bp-row bp-cap"><span>Префиксы ${K.taken(x, 1)} / ${K.cap(x, 1)}</span><span>Суффиксы ${K.taken(x, 2)} / ${K.cap(x, 2)}</span></div>
     ${x.mods.map((m, i) => modRow(x, m, i)).join("") || "<p>Выберите свойство из списка или примените сферу.</p>"}`
    }
    ${x.runes.map((id, i) => `<div class="bp-row bp-insert"><span>${e(K.affix(id).name)}<br>${multiline(K.affix(id).ru)}</span>${btn("dropRune", "×", i, "bp-x", "Убрать вставку", x.corrupt)}</div>`).join("")}
    ${base.sockets ? btn("runes", "Руны и вставки · " + x.runes.length + " / " + base.sockets, "", "bp-link") : ""}
    ${issue || warn ? '<div class="bp-issues">' + e(issue || warn + " Предмет в левой руке будет снят.") + "</div>" : ""}
    ${worn ? '<div class="bp-worn" title="' + e(itemTitle(worn)) + '">Сейчас надето · ' + e(name(K.info(worn))) + "</div>" : ""}
    <div class="bp-actions bp-apply">${btn("apply", worn ? "Применить" : "Надеть", "", "gold", "", !!issue || over)}${btn("cancel", "Отмена")}${footer}</div>
   </div>`;
  }
  function currencies(c) {
    return `<details class="bp-currency" id="bpCurrency" open><summary>Симуляция крафта</summary>
     ${tabs("grade", K.orbGrades, c.grade)}
     <div class="bp-orbs">${Object.entries(K.materials)
       .map(([k, label]) => {
         const err = K.unavailable(c.item, k, c.grade),
           floor = K.floorFor(k, c.grade);
         const orb = K.db().orbs?.[k + (floor ? c.grade : 0)];
         const title = [
           floor ? K.orbGrades[c.grade] + " " + label.toLowerCase() : label,
           verbs[k],
           err,
         ]
           .filter(Boolean)
           .join(" · ");
         return btn(
           "orb",
           icon(orb) +
             "<span>" +
             e(label) +
             (floor ? " · " + floor + "+" : "") +
             "</span>",
           k,
           "bp-orb",
           title,
           !!err,
         );
       })
       .join("")}</div>
     <p>Симулятор равновероятно выбирает доступные свойства. В игре шансы зависят от весов. Закреплённые строки защищены в симуляции.</p>
    </details>`;
  }
  function grouping(m) {
    return [
      m.source,
      m.side,
      ...(m.families || []),
      K.normal(m.en).replace(
        /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g,
        "#",
      ),
    ].join("|");
  }
  function orbFloor(c) {
    if (c.mode === "special") return 0;
    return K.floorFor(
      c.mode === "chaos"
        ? "chaos"
        : c.item.rarity === "magic"
          ? "augment"
          : "exalt",
      c.grade,
    );
  }
  function candidates(c) {
    const x = c.item,
      special = c.mode === "special",
      floor = orbFloor(c),
      scenario = K.scenarios(x, c.mode, floor);
    const rows = scenario.rows.filter((r) =>
      special ? !!r.m.source : !r.m.source,
    );
    const groups = new Map(),
      allTags = new Set(),
      origins = new Set();
    for (const row of rows) {
      const m = row.m;
      (m.tags || []).forEach((t) => allTags.add(t));
      if (m.source) origins.add(m.source);
      const key = grouping(m);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
      if (c.mode === "chaos" && c.replace !== "") {
        row.possible = row.possible.filter((i) => String(i) === c.replace);
        if (!row.possible.length)
          row.why =
            K.reason(K.remove(x, +c.replace), row.id, { min: floor }) ||
            row.why ||
            "Не подходит для этой замены";
      }
      if (m.source === "socketable") {
        row.why = x.corrupt
          ? "Осквернено"
          : !K.base(x).sockets
            ? "Нет гнёзд для рун"
            : x.runes.length >= K.base(x).sockets
              ? "Все гнёзда заняты"
              : m.lvl > x.ilvl
                ? "Нужен ур. предмета " + m.lvl
                : "";
        row.possible = row.why ? [] : [-1];
      }
      if (special && ![1, 2].includes(m.side) && m.source !== "socketable") {
        row.why = "Справочно · особое правило получения";
        row.possible = [];
      }
    }
    for (const group of groups.values()) {
      group.sort((a, b) => b.m.lvl - a.m.lvl);
      group.forEach((row, i) => {
        row.tier = group.length > 1 ? i + 1 : null;
      });
    }
    return { rows, groups, allTags, origins };
  }
  function list(c, data) {
    const query = K.normal(c.q).split(" ").filter(Boolean);
    const matches = new Set(
      data.rows.filter(
        ({ m }) =>
          (!Number(c.side) || m.side === Number(c.side)) &&
          (!c.tag || m.tags?.includes(c.tag)) &&
          (!c.source || m.source === c.source) &&
          query.every((q) =>
            K.normal(
              [
                m.name,
                m.english,
                m.ru,
                m.en,
                sources[m.source],
                ...(m.tags || []),
                ...(m.tags || []).map((t) => tags[t]),
              ].join(" "),
            ).includes(q),
          ),
      ),
    );
    const yes = [...matches].filter((r) => r.possible.length).length,
      no = matches.size - yes;
    const show = c.show === "yes";
    const groups = [...data.groups.values()]
      .map((group) =>
        group.filter(
          (row) => matches.has(row) && !!row.possible.length === show,
        ),
      )
      .filter((group) => group.length)
      .sort((a, b) => (a[0].m.side || 0) - (b[0].m.side || 0));
    function renderTier({ m, id, why, tier, possible }) {
      const replacement =
        c.mode === "chaos" && possible.length
          ? "Вместо " + possible.map((i) => "№" + (i + 1)).join(", ")
          : "";
      const source = m.source
        ? sources[m.source] || m.source
        : K.sideName(m.side);
      const header = [
        tier ? "T" + tier : "",
        source,
        m.lvl ? "Ур. " + m.lvl : "",
        m.name,
      ]
        .filter(Boolean)
        .join(" · ");
      const meta = m.tags?.map((t) => tags[t] || t).join(" · ");
      return `<div class="bp-candidate" data-mod="${e(id)}">
      <div class="bp-grow">
       <span class="bp-hint">${e(header)}</span>
       <div class="bp-prop" title="${e(m.en)}">${multiline(m.ru || m.en)}</div>
       ${why ? '<span class="bp-warn">' + e(why) + "</span>" : replacement ? '<span class="bp-up">' + e(replacement) + "</span>" : ""}
       ${meta || m.weight ? `<div class="bp-tagline">${e(meta)}${m.weight ? " · вес " + m.weight : ""}</div>` : ""}
      </div>
      ${why ? "" : btn("addMod", c.mode === "chaos" ? "Заменить" : "+", id, "bp-modadd", (c.mode === "chaos" ? "Заменить на " : "Добавить ") + (m.ru || m.en))}
     </div>`;
    }
    return `${tabs("availability", { yes: "Доступны · " + yes, no: "Исключены · " + no }, c.show)}
     <div class="bp-modlist" id="bpModList">${
       groups
         .map((rows) => {
           return `<div class="bp-group">${renderTier(rows[0])}${rows.length > 1 ? `<details id="bpTiers${e(rows[0].id)}"><summary>Другие уровни · ${rows.length - 1}</summary>${rows.slice(1).map(renderTier).join("")}</details>` : ""}</div>`;
         })
         .join("") ||
       `<div class="bp-blank"><p>${!matches.size ? "Подходящих свойств нет. Измените поиск или фильтры." : show ? "Нет доступных вариантов. Во вкладке «Исключены» указаны причины." : "Все найденные свойства доступны."}</p>${btn("clearSearch", "Сбросить фильтры", "", "bp-link")}</div>`
     }</div>`;
  }
  function picker(c) {
    if (!c.item)
      return `<div class="bp-card bp-pad"><h2>Свойства предмета</h2><p>От базы, редкости и уровня предмета зависят возможные префиксы, суффиксы и их значения.</p></div>`;
    const data = candidates(c);
    const tagOptions = {
      "": "Все теги",
      ...Object.fromEntries(
        [...data.allTags].sort().map((t) => [t, tags[t] || t]),
      ),
    };
    const originOptions = {
      "": "Все источники",
      ...Object.fromEntries([...data.origins].map((t) => [t, sources[t] || t])),
    };
    const replacements = {
      "": "Любое свойство",
      ...Object.fromEntries(
        c.item.mods.flatMap((r, i) =>
          r.locked
            ? []
            : [
                [
                  i,
                  "№" +
                    (i + 1) +
                    " · " +
                    statText(K.affix(r.id), "en", r.values),
                ],
              ],
        ),
      ),
    };
    const floor = orbFloor(c);
    const floorHint = !floor
      ? ""
      : floor > c.item.ilvl
        ? "Для этой сферы нужен уровень предмета от " + floor + "."
        : "Минимум для " +
          (c.mode === "chaos"
            ? "хаоса"
            : c.item.rarity === "magic"
              ? "усиления"
              : "возвышения") +
          " — ур. " +
          floor +
          ". Для группы с более низким пределом остаётся её высший доступный уровень.";
    const desc =
      c.mode === "chaos"
        ? "Сфера снимает одно случайное свойство и добавляет новое. Выберите строку, чтобы проверить конкретный исход."
        : c.mode === "special"
          ? "Эти свойства не выпадают при обычном перебросе. Здесь их можно примерить вручную. Условия особых рецептов не моделируются."
          : "Показаны свойства, которые может получить эта база. T1 — старший уровень в группе. Вес — относительная величина из базы данных.";
    return `<div class="bp-card bp-pad bp-modpicker">
      <div class="bp-row bp-title"><h2>Свойства</h2>${btn("undoItem", "↶ Отменить", "", "bp-link", "Отменить изменение предмета", !c.log.length)}</div>
      ${c.message ? '<div class="bp-note" role="status">' + e(c.message) + "</div>" : ""}
      ${currencies(c)}
      ${tabs("craftMode", { add: "Добавить", chaos: "Сфера хаоса", special: "Особые" }, c.mode)}
      <p>${desc} ${floorHint}</p>
      ${c.mode === "chaos" ? select("replace", "Если исчезнет", replacements, c.replace) : ""}
      <input type="search" class="bp-search" id="bpModQuery" value="${e(c.q)}" placeholder="Поиск свойства, тега или названия" aria-label="Поиск свойства">
      <div class="bp-filters">
       ${select("side", "Тип", sides, c.side)}${select("tag", "Тег", tagOptions, c.tag)}
       ${c.mode === "special" ? select("source", "Источник", originOptions, c.source) : select("sort", "Сортировка", { type: "По типу", level: "По уровню", weight: "По весу" }, c.sort)}
      </div>
      <div id="bpCandidates">${list(c, data)}</div>
    </div>`;
  }
  function change(c, key, value) {
    const x = c.item;
    const [op, group, index] = key.split(":");
    if (["side", "tag", "sort", "source", "replace"].includes(key)) {
      c[key] = value;
      return true;
    }
    if (!x) return false;
    if (op === "range" || op === "value") {
      const next = structuredClone(x);
      const fixed = group === "implicit" || group === "explicit";
      const row = fixed ? next[group] : next.mods[+group].values;
      const template = fixed
        ? K.info(next)[group]
        : K.affix(next.mods[+group].id).en;
      const [a, b, scale] = K.ranges(template)[index];
      const v =
        Math.round(K.num(value, Math.min(a, b), Math.max(a, b)) * scale) /
        scale;
      row[index] = v;
      edit(c, next, "Значение изменено на " + v);
    } else if (key === "choice") {
      const next = {
        ...x,
        choice: K.int(value, 0, K.base(x).choices.length - 1),
      };
      next.implicit = K.clampValues(K.info(next).implicit, x.implicit);
      edit(c, next, "Выбрано · " + K.base(x).choices[next.choice][1]);
    } else if (key === "itemActive")
      edit(
        c,
        { ...x, active: value },
        value ? "Эффект включён" : "Эффект отключён",
      );
    else if (key === "ilvl" || key === "quality") {
      const v = key === "quality" ? K.int(value, 0, 30) : K.int(value, 1, 100);
      edit(
        c,
        { ...x, [key]: v },
        key === "quality" ? "Качество · " + v + "%" : "Уровень предмета · " + v,
      );
    } else if (key === "rarity") {
      const next = { ...x, rarity: value };
      if ([1, 2].some((s) => K.taken(next, s) > K.cap(next, s)))
        throw Error("Сначала уберите лишние свойства для этой редкости.");
      edit(c, next, "Редкость · " + K.rarity[value]);
    } else return false;
    return true;
  }
  function action(c, act, key, replacement) {
    const x = c.item;
    if (act === "undoItem") undo(c);
    else if (act === "grade") c.grade = Number(key);
    else if (act === "clearSearch" || act === "craftMode" || act === "runes") {
      Object.assign(c, {
        q: "",
        side: "0",
        tag: "",
        source: "",
        sort: "type",
        replace: "",
      });
      if (act !== "clearSearch") {
        c.mode = act === "runes" ? "special" : key;
        c.show = "yes";
        if (act === "runes") c.source = "socketable";
      }
    } else if (act === "availability") c.show = key;
    else if (act === "discardUnknown")
      edit(c, { ...x, unknown: [] }, "Нераспознанные строки удалены");
    else if (act === "orb") {
      const next = K.simulate(x, key, Math.random, c.grade);
      const before = x.mods.filter(
          (r) => !next.mods.some((n) => n.id === r.id),
        ),
        after = next.mods.filter((r) => !x.mods.some((n) => n.id === r.id));
      const describe = (r) => statText(K.affix(r.id), "en", r.values);
      edit(
        c,
        next,
        [
          K.materials[key] +
            (K.floorFor(key, c.grade) ? " · " + K.orbGrades[c.grade] : "") +
            (key === "fracture"
              ? " · закреплено №" + (next.mods.findIndex((m) => m.locked) + 1)
              : ""),
          ...before.map((r) => "убрано «" + describe(r) + "»"),
          ...after.map((r) => "добавлено «" + describe(r) + "»"),
        ].join(" · "),
      );
    } else if (act === "dropRune")
      edit(
        c,
        { ...x, runes: x.runes.filter((_, i) => i !== +key) },
        "Вставка удалена",
      );
    else if (act === "removeMod") {
      const next = K.remove(x, +key);
      if ([1, 2].some((s) => K.taken(next, s) > K.cap(next, s)))
        throw Error("Сначала уберите свойства сверх лимита.");
      edit(c, next, "Свойство удалено");
    } else if (act === "lock") {
      const next = structuredClone(x),
        r = next.mods[+key];
      r.locked = !r.locked;
      edit(
        c,
        next,
        r.locked ? "Свойство защищено в симуляции" : "Защита снята",
      );
    } else if (act === "addMod") {
      const m = K.affix(key);
      const scenario = candidates(c).rows.find((row) => row.id === key);
      if (!scenario?.possible.length)
        throw Error(scenario?.why || "Недоступное свойство.");
      if (m.source === "socketable")
        edit(c, { ...x, runes: [...x.runes, key] }, "Добавлено · " + m.name);
      else {
        if (scenario.possible.length > 1 && replacement == null)
          return { choices: scenario.possible };
        const index = replacement ?? scenario.possible[0];
        if (!scenario.possible.includes(index))
          throw Error("Эта замена невозможна.");
        edit(
          c,
          K.addMod(x, key, index),
          index === -1
            ? "Свойство добавлено"
            : "Заменено свойство №" + (index + 1),
        );
      }
    } else return false;
    return true;
  }
  window.BuildCraft = {
    chooseSlots,
    create,
    applyIssue,
    itemCard,
    picker,
    change,
    action,
    search(c) {
      by("bpCandidates").innerHTML = list(c, candidates(c));
    },
  };
})();
