// Small render helpers shared by the editor, catalogue and calculation views.
(() => {
  const K = BuildKit;
  const e = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const multiline = (s) => e(s).replace(/\n/g, "<br>");
  const name = (x) => x?.ru || x?.en || "";
  const fmt = (v, n = 2) =>
    Number.isFinite(v)
      ? v.toLocaleString("ru-RU", { maximumFractionDigits: n })
      : "—";
  const asset = (key) =>
    window.inlineAssets?.[key] ??
    new URL("assets/" + key + ".webp", document.baseURI).href;
  const btn = (a, text, key = "", cls = "", title = "", disabled = false) =>
    `<button type="button" data-act="${e(a)}" data-key="${e(key)}" class="${e(cls)}"${title ? ` title="${e(title)}" aria-label="${e(title)}"` : ""}${disabled ? " disabled" : ""}>${text}</button>`;
  const opt = (options, value) =>
    Object.entries(options)
      .map(
        ([k, v]) =>
          `<option value="${e(k)}"${k === String(value) ? " selected" : ""}>${e(v)}</option>`,
      )
      .join("");
  const select = (field, label, options, value, cls = "", disabled = false) =>
    `<label class="bp-field ${cls}">${e(label)}<select data-field="${e(field)}" aria-label="${e(label)}"${disabled ? " disabled" : ""}>${opt(options, value)}</select></label>`;
  const field = (
    key,
    label,
    value,
    min = 0,
    max = 100,
    placeholder = "",
    step = 1,
    disabled = false,
  ) =>
    `<label class="bp-field">${e(label)}<input aria-label="${e(label)}" type="number" inputmode="${step !== 1 ? "decimal" : "numeric"}" data-field="${e(key)}" value="${e(value)}" min="${min}" max="${max}" step="${step}" placeholder="${e(placeholder)}"${disabled ? " disabled" : ""}></label>`;
  const toggle = (key, label, value, disabled = false) =>
    `<label class="bp-check"><input type="checkbox" data-field="${e(key)}" ${value ? "checked" : ""} ${disabled ? "disabled" : ""}>${e(label)}</label>`;
  const tabs = (a, labels, key) =>
    `<div class="bp-tabs">${Object.entries(labels)
      .map(
        ([k, v]) =>
          `<button type="button" data-act="${e(a)}" data-key="${e(k)}" aria-pressed="${String(key) === k}">${e(v)}</button>`,
      )
      .join("")}</div>`;
  const icon = (info, kind = "item") => {
    const i = info?.icon;
    if (!(i >= 0))
      return '<i aria-hidden="true" class="bp-icon bp-empty">◇</i>';
    const last = kind === "item" ? 35 : 30;
    return `<i class="bp-icon bp-${kind}" style="background-position:${((i % 32) / 31) * 100}% ${(Math.floor(i / 32) / last) * 100}%" aria-hidden="true"></i>`;
  };
  const sourceLink = (x) =>
    x.url
      ? `<a class="bp-ref" href="https://poe2db.tw/ru/${e(encodeURIComponent(x.url))}" target="_blank" rel="noopener noreferrer" title="Открыть в PoE2DB">${e(x.en)} ↗</a>`
      : e(x.en);
  const gemTypes = {
    Support: "Поддержка",
    Buff: "Усиление",
    Warcry: "Боевой клич",
    Minion: "Приспешник",
    Totem: "Тотем",
    Attack: "Атака",
    Spell: "Чары",
    Meta: "Мета",
    Mark: "Метка",
    Banner: "Знамя",
    Shapeshift: "Превращение",
    Trap: "Ловушка",
    Link: "Связь",
    Blocking: "Блок",
    Channelling: "Поддерживаемое",
    Trigger: "Срабатывание",
  };
  const weaponTypes = {
    "Any Melee Martial Weapon or Unarmed": "Ближний бой или без оружия",
    "Any Martial Weapon": "Любое боевое оружие",
    "Any Martial Weapon, Unarmed": "Боевое оружие или без оружия",
    Unarmed: "Без оружия",
    "Dual Swords": "Два меча",
    "Dual Daggers": "Два кинжала",
    "Any Melee Martial Weapon": "Любое оружие ближнего боя",
    "Any non-Talisman Melee Martial Weapon":
      "Оружие ближнего боя, кроме талисмана",
    "Any Shield": "Любой щит",
    "Armoured Shield": "Бронированный щит",
    "Dagger & Parrying Shield": "Кинжал и щит для парирования",
  };
  const weaponText = (s) =>
    weaponTypes[s] ||
    (s || "")
      .split(", ")
      .map((k) => K.types[k] || weaponTypes[k] || k)
      .join(", ");
  const passiveSockets = () =>
    state.ids
      .filter((id) => nodes[id]?.isJewelSocket)
      .map((id) => "Jewel " + id);
  const extraRing = () =>
    state.ids.includes(K.unlocks.ring) || !!state.loadout?.gear?.["Ring 3"];
  const allSlots = () => ({
    ...K.slots,
    ...(extraRing() ? { "Ring 3": "Кольцо 3" } : {}),
    ...Object.fromEntries(passiveSockets().map((s) => [s, K.slotLabel(s)])),
  });
  function baseStats(b) {
    const w = b.weapon,
      a = b.armour,
      stats = [];
    if (w) {
      for (const [type, label] of Object.entries({
        Physical: "Физ.",
        Fire: "Огонь",
        Cold: "Холод",
        Lightning: "Молния",
        Chaos: "Хаос",
      }))
        if (w[type + "Max"])
          stats.push(
            label + " " + fmt(w[type + "Min"]) + "–" + fmt(w[type + "Max"]),
          );
      if (w.AttackRateBase) stats.push(fmt(w.AttackRateBase) + " атак/с");
      if (w.CritChanceBase) stats.push("Крит " + fmt(w.CritChanceBase) + "%");
    }
    if (a) {
      for (const [type, label] of Object.entries({
        Armour: "Броня",
        Evasion: "Уклонение",
        EnergyShield: "ЭЩ",
        BlockChance: "Блок",
      }))
        if (a[type])
          stats.push(
            label + " " + fmt(a[type]) + (type === "BlockChance" ? "%" : ""),
          );
    }
    return stats.join(" · ");
  }
  const requirements = (b) =>
    [
      b.level ? "Ур. " + b.level : "",
      ...(b.req || []).map((v, i) =>
        v ? ["Сил", "Лов", "Инт"][i] + " " + v : "",
      ),
    ]
      .filter(Boolean)
      .join(" · ");
  const statText = (data, key, values) => {
    const text = data[key] || "",
      ru = data[key === "en" ? "ru" : key + "Ru"];
    if (!ru) return K.roll(text, values);
    if (K.ranges(ru).length === K.ranges(text).length)
      return K.roll(ru, values);
    if (/^Grants Skill: Level/.test(text) && values?.length === 1)
      return ru + " · ур. " + values[0];
    return K.roll(ru) + " (" + K.roll(text, values) + ")";
  };
  function itemTitle(item) {
    const b = K.base(item),
      d = K.info(item);
    return [
      name(d),
      name(b) !== name(d) ? name(b) : "",
      requirements(b),
      baseStats(b),
      statText(d, "implicit", item.implicit),
      statText(d, "explicit", item.explicit),
      ...item.mods.map((r) => statText(K.affix(r.id), "en", r.values)),
      ...item.runes.map((k) => name(K.affix(k))),
    ]
      .filter(Boolean)
      .join("\n");
  }
  const numNames = {
    enemyLevel: "Уровень врага",
    enemyArmour: "Броня",
    enemyEvasion: "Уклонение",
    enemyFireResist: "Огонь, %",
    enemyColdResist: "Холод, %",
    enemyLightningResist: "Молния, %",
    enemyChaosResist: "Хаос, %",
    conditionShockEffect: "Эффект шока, %",
    enemyDistance: "Расстояние",
    multiplierRage: "Свирепость",
    multiplierNearbyEnemies: "Врагов рядом",
    multiplierCombo: "Комбо",
    multiplierWitheredStackCount: "Истощение",
  };
  function equipment(p) {
    const slot = (s) => {
      const item = p.gear[s],
        o = K.info(item);
      const locked =
        s === "Weapon 2" && K.occupiesBoth(p.gear["Weapon 1"], state.ids);
      const text = o ? name(o) : locked ? "Занято оружием" : "+ Выбрать";
      return btn(
        "slot",
        `${o ? icon(o) : '<i class="bp-plus" aria-hidden="true">' + (locked ? "·" : "+") + "</i>"}<span><span class="bp-hint">${e(K.slotLabel(s))}</span><span class="bp-slotname">${e(text)}</span></span>`,
        s,
        "bp-slot " + (item?.rarity || "bp-vacant"),
        o ? itemTitle(item) : K.slotLabel(s) + " · " + text,
        locked && !o,
      );
    };
    const counts = by("count").textContent + " / " + by("limit").textContent;
    const exampleHint =
      state.ids.length || state.asc
        ? "При смене уровня обновим вещи и камни примера. Ваше дерево сохранится."
        : "При смене уровня подберём экипировку, камни и дерево для вашего класса.";
    const jewels = passiveSockets();
    return `<div class="bp-card bp-gear">
    <div class="bp-portrait"><div class="bp-char">
     ${select("hero", "Класс", Object.fromEntries(Object.entries(classes).map(([k, v]) => [k, v.name])), state.hero, "bp-hero")}
     ${field("level", "Уровень", p.level, 1, 100)}
    </div>
    ${select("asc", "Восхождение", Object.fromEntries([...asc.options].map((o) => [o.value, o.value ? o.text : "Без восхождения"])), state.asc, "bp-asc")}
    </div>
    <div class="bp-pad">
     ${btn("levelGuide", (state.progression ? "Маршрут прокачки" : "Подобрать билд") + " · ур. " + p.level + " →", "", "bp-level-guide")}
     <div class="bp-upgrades" id="bpUpgrades">${p.example && !state.progression && !state.character ? exampleHint : ""}</div>
     <div class="bp-row bp-title"><h2>Экипировка</h2>${btn("tree", "Дерево · " + counts + " ↗", "", "bp-link")}</div>
     <div class="bp-inventory">${Object.keys(K.slots).slice(0, 10).map(slot).join("")}${extraRing() ? slot("Ring 3") : ""}</div>
     <details class="bp-fold" id="bpExtras"><summary>Флаконы и обереги · ${
       Object.keys(K.slots)
         .slice(10)
         .filter((s) => p.gear[s]).length
     } / 5</summary><div class="bp-inventory">${Object.keys(K.slots).slice(10).map(slot).join("")}</div></details>
     <details class="bp-fold" id="bpJewels"><summary>Самоцветы · ${jewels.filter((s) => p.gear[s]).length} / ${jewels.length}</summary>
       ${jewels.length ? `<div class="bp-inventory">${jewels.map(slot).join("")}</div>` : "<p>Сначала выберите гнездо самоцвета на дереве.</p>" + btn("tree", "Открыть дерево", "", "bp-link")}
     </details>
    </div>
   </div>`;
  }
  function skills(p) {
    const g = p.skills[p.main],
      d = g && K.gem(g.id);
    const list = p.skills
      .map((r, i) => {
        const x = K.gem(r.id);
        const source = K.grantKind(r);
        const kind =
          source === "tree"
            ? "С дерева"
            : source
              ? "От предмета"
              : "Ур. " + r.level;
        return `<div class="bp-active-row ${p.main === i ? "bp-current" : ""}">${btn("main", `${icon(x, "gem")}<span><span>${e(name(x))}</span><span class="bp-hint">${e(gemTypes[x.type] || x.type)} · ${kind}${r.include ? " · Σ" : ""}${r.enabled ? "" : " · выкл."}</span></span>`, i, "bp-grow", name(x) + " · Сделать основным")}
     ${i === p.main ? '<span class="bp-rune">Основное</span>' : toggle("enabled:" + i, "Вкл.", r.enabled)}${btn("dropSkill", "×", i, "bp-x", "Убрать " + name(x))}</div>`;
      })
      .join("");
    return `<div class="bp-card bp-pad bp-skills">
     <div class="bp-row bp-title"><h2>Умения</h2>${btn("pickSkill", "+ Умение", "", "bp-outline", "Добавить умение", p.skills.length >= 16)}</div>
     ${list || "<p>Выберите основное умение. В расчёте будут учтены его уровень, камни поддержки, предметы и дерево.</p>" + btn("pickSkill", "Выбрать умение", "", "gold")}
     <div id="bpGranted"></div>
     ${
       g
         ? `<div class="bp-divider"></div>
     <div class="bp-geminfo">
       <div class="bp-row"><h3>${e(name(d))}</h3>${sourceLink(d)}</div>
       <div class="bp-tags">${e(d.tags || gemTypes[d.type])}</div>
       ${d.weapon ? '<div class="bp-required">Нужно оружие · ' + e(weaponText(d.weapon)) + "</div>" : ""}
       ${d.desc ? `<details id="bpDesc"><summary>Описание умения</summary><p>${multiline(d.desc)}</p></details>` : ""}
     </div>
     ${K.grantKind(g) ? '<p id="bpGrantInfo">Проверяю источник умения…</p>' : `<div class="bp-fields">${field("gemLevel", "Уровень камня", g.level, 1, Math.min(40, d.max + 1))}${field("gemQuality", "Качество, %", g.quality, 0, 30)}</div>`}
     <div id="bpModes"></div>
     <div class="bp-row bp-support-title"><h3>Камни поддержки</h3><span class="bp-hint">${g.supports.length} / 5</span></div>
     ${g.supports
       .map((s, i) => {
         const x = K.gem(s.id);
         return `<div class="bp-support">${icon(x, "gem")}<div class="bp-grow"><details id="bpSupport${i}"><summary>${e(name(x))}</summary><p>${multiline(x.desc || x.tags)}</p>${sourceLink(x)}</details><span class="bp-hint" id="bpLink${i}"></span></div>${toggle("support:" + i, "Вкл.", s.enabled)}${btn("dropSupport", "×", i, "bp-x", "Убрать " + name(x))}</div>`;
       })
       .join("")}
     ${g.supports.length < 5 ? btn("pickSupport", "+ Добавить поддержку", "", "bp-add") : ""}
     <details class="bp-fold" id="bpMulti"><summary>Суммарный урон ${g.include ? "· включено" : ""}</summary>
       ${toggle("include", "Включить в суммарный DPS", g.include)}
       ${g.include ? field("count", "Число источников", g.count, 1, 100) : ""}
       <p>Отметьте каждое одновременно работающее умение. Сумма зависит от указанного числа источников и не учитывает ротацию.</p>
     </details>`
         : ""
     }
    </div>`;
  }
  function config(p) {
    const opts = p.config;
    const nums = (keys) =>
      `<div class="bp-fields">${keys.map((k) => field("cfg:" + k, numNames[k], opts[k], ...K.numericConfig[k], "Авто")).join("")}</div>`;
    const flags = (keys) =>
      `<div class="bp-checks">${keys.map((k) => toggle("cfg:" + k, K.flags[k], opts[k])).join("")}</div>`;
    return `<div class="bp-card bp-pad"><div class="bp-title"><h2>Противник</h2></div>
    ${select("cfg:enemyIsBoss", "Тип противника", K.bosses, opts.enemyIsBoss)}
    <p>Пустые поля рассчитываются автоматически. Заданные значения заменяют параметры выбранного противника.</p>
    ${nums(Object.keys(numNames).filter((k) => k.startsWith("enemy")))}
    <h3>Состояние врага</h3>
    ${flags(Object.keys(K.flags).filter((k) => k.startsWith("conditionEnemy")))}
    ${nums(["conditionShockEffect", "multiplierWitheredStackCount"])}
   </div>
   <div class="bp-card bp-pad"><div class="bp-title"><h2>Персонаж</h2></div>
     ${select("cfg:resistancePenalty", "Штраф к сопротивлениям стихий", Object.fromEntries([0, -10, -20, -30, -40, -50, -60].map((n) => [n, n + "%"])), opts.resistancePenalty)}
     ${toggle("quests", "Бонусы кампании по умолчанию в PoB", p.quests)}
     ${p.quests ? "" : select("questSpirit", "Дух за задания", { 0: "Без наград", 30: "+30", 40: "+40", 60: "+60", 70: "+70", 100: "+100" }, p.questSpirit || 0)}
     <h3>Условия и заряды</h3>
     ${flags(Object.keys(K.flags).filter((k) => !k.startsWith("conditionEnemy")))}
     ${nums(["multiplierRage", "multiplierNearbyEnemies", "multiplierCombo"])}
     ${
       K.purpleFlames(p, state) != null
         ? `${field("cfg:purpleFlameStacks", "Фиолетовые огни Чаюлы", opts.purpleFlameStacks, ...K.numericConfig.purpleFlameStacks, "0")}
          <p>Укажите от 0 до 10 собранных огней. С «Осознанными снами» для фиолетовых огней используется «Выбор силы».</p>`
         : ""
     }
     <p>Заряды, ослабления и счётчики влияют на результат, когда выбранное умение, дерево или предметы их используют.</p>
     ${btn("resetConfig", "Сбросить условия боя")}
   </div>`;
  }
  window.BuildUI = {
    e,
    multiline,
    name,
    fmt,
    asset,
    btn,
    opt,
    select,
    field,
    toggle,
    tabs,
    icon,
    sourceLink,
    gemTypes,
    weaponText,
    allSlots,
    passiveSockets,
    baseStats,
    requirements,
    statText,
    itemTitle,
    equipment,
    skills,
    config,
  };
})();
