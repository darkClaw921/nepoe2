(() => {
  const K = BuildKit,
    { e, fmt, name, btn, select, field, weaponText, passiveSockets } = BuildUI;
  const damageTypes = {
    Physical: "Физический",
    Fire: "Огонь",
    Cold: "Холод",
    Lightning: "Молния",
    Chaos: "Хаос",
  };
  const labels = {
    Base: "Основной",
    Projectile: "Снаряд",
    Projectiles: "Снаряды",
    Beam: "Разряд",
    Melee: "Ближний бой",
    "Damage over Time": "Периодический урон",
    "Cold-Infused": "С насыщением холодом",
    "Fire-Infused": "С насыщением огнём",
    "Lightning-Infused": "С насыщением молнией",
    Explosion: "Взрыв",
    Hit: "Удар",
    Wave: "Волна",
    Aftershock: "Повторный толчок",
    Impact: "Попадание",
    Area: "Область",
    Strike: "Удар",
    Slam: "Удар по земле",
    Arrow: "Стрела",
    Pulse: "Импульс",
    Initial: "Начальный",
    Chain: "Цепь",
    Shockwave: "Ударная волна",
    Buff: "Усиление",
    Aura: "Аура",
    "Minion Info": "Приспешник",
  };
  const asList = (arr = []) =>
    Object.fromEntries(arr.map((n, i) => [i + 1, labels[n] || n]));
  function modes(p, r) {
    const g = p.skills[p.main],
      el = by("bpModes");
    if (!g || !el || !r) return;
    const mode = r.modes[(g.active || 1) - 1] || r.modes[0];
    el.innerHTML =
      (r.modes.length > 1
        ? select(
            "active",
            "Активное действие",
            asList(r.modes.map((m) => m.name)),
            g.active || 1,
          )
        : "") +
      (mode?.sets.length > 1
        ? select("set", "Эффект умения", asList(mode.sets), g.set || 1)
        : "") +
      (mode?.parts.length > 1
        ? select("part", "Часть умения", asList(mode.parts), g.part || 1)
        : "") +
      (r.maxStages > 0
        ? field("stages", "Число стадий", g.stages || 1, 1, r.maxStages)
        : "");
    g.supports.forEach((s, i) => {
      const status = by("bpLink" + i);
      if (!status) return;
      status.textContent = s.enabled
        ? r.linked[i]
          ? "Усиливает умение"
          : "Не действует на этот эффект"
        : "Отключён";
      status.className =
        "bp-hint " + (s.enabled ? (r.linked[i] ? "bp-up" : "bp-warn") : "");
    });
  }
  function warnings(p, r) {
    const list = [],
      s = r.stats,
      g = p.skills[p.main],
      d = g && K.gem(g.id);
    if (g && !r.missingMain && (r.disabled || r.reason)) {
      const reason = /[Ww]eapon|[Hh]and/.test(r.reason)
        ? "Не подходит оружие" +
          (d.weapon ? " · требуется " + weaponText(d.weapon) : "")
        : r.reason || "Проверьте требования умения";
      list.push(reason);
    }
    if (!g) list.push("Выберите умение, чтобы рассчитать урон.");
    if (g && !K.grantKind(g) && r.level > g.level)
      list.push("С бонусами уровень умения " + r.level + ".");
    for (const [key, title] of Object.entries({
      Str: "силы",
      Dex: "ловкости",
      Int: "интеллекта",
    })) {
      if (s[key] < s["Req" + key])
        list.push(
          "Не хватает " +
            title +
            " · нужно " +
            s["Req" + key] +
            ", есть " +
            s[key] +
            ".",
        );
    }
    for (const [key, l] of Object.entries({
      Life: "здоровья",
      Mana: "маны",
      Spirit: "духа",
    }))
      if (s[key + "Unreserved"] < 0)
        list.push(
          "Не хватает " + l + " · " + fmt(-s[key + "Unreserved"]) + ".",
        );
    for (const [key, x] of Object.entries(p.gear)) {
      if (x.unknown?.length)
        list.push(
          K.slotLabel(key) +
            " · не учтены строки из описания (" +
            x.unknown.length +
            ").",
        );
      if (key.startsWith("Jewel ") && !passiveSockets().includes(key))
        list.push(K.slotLabel(key) + " · гнездо не выделено.");
      const req = K.info(x).level || K.base(x).level;
      if (req > p.level)
        list.push(name(K.info(x)) + " · нужен уровень " + req + ".");
    }
    const hands = K.handIssue(
      p.gear["Weapon 1"],
      p.gear["Weapon 2"],
      state.ids,
    );
    if (hands) list.push("Левая рука не учтена. " + hands);
    if (p.gear["Ring 3"] && !state.ids.includes(K.unlocks.ring))
      list.push("Третье кольцо не учтено. Для него нужна «Разверстая пядь».");
    for (const w of r.warnings) {
      const [type, key, ...parts] = w.split(":");
      if (type === "grant") {
        list.push(
          name(K.gem(key.replace("Metadata/Items/Gems/SkillGem", ""))) +
            (parts[0] === "tree"
              ? " · нужен соответствующий узел дерева."
              : " · нет предмета, который даёт это умение."),
        );
        continue;
      }
      list.push(
        {
          slot: K.slotLabel(key) + " · не учтено.",
          mod:
            K.slotLabel(key) + " · PoB не распознал «" + parts.join(":") + "».",
          asc: "Восхождение не распознано.",
          node: "Узел " + key + " не найден в PoB.",
          gem: "Не удалось учесть камень из группы " + key + ".",
        }[type] || w,
      );
    }
    const lines = [...new Set(list)].map((t) => "<div>" + e(t) + "</div>");
    return lines.length
      ? '<div class="bp-issues">' +
          lines.slice(0, 2).join("") +
          (lines.length > 2
            ? "<details><summary>Ещё сообщений · " +
              (lines.length - 2) +
              "</summary>" +
              lines.slice(2).join("") +
              "</details>"
            : "") +
          "</div>"
      : "";
  }
  function delta(n, old, unit = "", bad = false, percent = false) {
    const diff = n - old;
    if (!Number.isFinite(diff) || Math.abs(diff) < 0.005) return "";
    const suffix = unit === "%" ? " п. п." : unit;
    const val =
      percent && old
        ? fmt(Math.abs((diff / old) * 100), 1) + "%"
        : fmt(Math.abs(diff)) + suffix;
    return `<span class="bp-delta ${diff > 0 !== bad ? "bp-up" : "bp-down"}" title="Было ${fmt(old)}${e(unit)}">${diff > 0 ? "+" : "−"}${val}</span>`;
  }
  function data(p, r) {
    if (!r) return {};
    const a = r.minion || r.stats,
      hasSkill = p.skills.length > 0 && !r.missingMain;
    return {
      ...r.stats,
      ...Object.fromEntries(
        [
          "CombinedDPS",
          "AverageDamage",
          "Speed",
          "CritMultiplier",
          "CritChance",
          "HitChance",
          "AverageHit",
          "TotalDPS",
          "TotalDotDPS",
          "BleedDPS",
          "IgniteDPS",
          "PoisonDPS",
          "TotalPoisonDPS",
          "ProjectileCount",
          "AreaOfEffectRadiusMetres",
          "FreezeChance",
          "ShockChance",
          "BleedChance",
          "IgniteChance",
          "PoisonChance",
          "PreEffectiveCritChance",
          "HitSpeed",
          "CullMultiplier",
          "AccuracyHitChance",
          "ImpaleDPS",
          "Cooldown",
          "Time",
          "CastRate",
          "ManaCost",
          "ManaPerSecondCost",
        ].map((k) => [k, hasSkill ? (a[k] ?? r.stats[k] ?? 0) : null]),
      ),
      CritMultiplier: hasSkill ? (a.CritMultiplier || 0) * 100 : null,
      Movement: ((r.stats.EffectiveMovementSpeedMod ?? 1) - 1) * 100,
      CombinedDPS:
        r.disabled || r.missingMain ? 0 : hasSkill ? a.CombinedDPS || 0 : null,
      ManaBalance:
        (r.stats.ManaRegen || 0) -
        (hasSkill ? r.stats.ManaPerSecondCost || 0 : 0),
    };
  }
  function statRows(rows, stats, prior) {
    return rows
      .map(([k, title, u = "", bad = false, hide = false]) => {
        const v = stats[k] ?? 0;
        if (hide && !v && !prior?.[k]) return "";
        return `<div class="bp-stat"><span>${e(title)}</span>${prior ? delta(v, prior[k] ?? 0, u, bad) : ""}<b>${stats[k] === null ? "—" : fmt(v) + u}</b></div>`;
      })
      .join("");
  }
  const resistances = Object.entries(damageTypes)
    .slice(1)
    .map(([k, n]) => [k + "Resist", n, "%"]);
  const resources = [
    ["Life", "Здоровье"],
    ["EnergyShield", "Энерг. щит"],
    ["Mana", "Мана"],
    ["SpiritUnreserved", "Свободный дух"],
  ];
  const offence = [
    ["AverageDamage", "Средний урон удара"],
    ["Speed", "Действий в секунду"],
    ["HitChance", "Шанс попадания", "%"],
    ["CritChance", "Шанс крит. удара", "%"],
    ["CritMultiplier", "Крит. множитель", "%"],
  ];
  const defense = [
    ["Armour", "Броня"],
    ["PhysicalDamageReduction", "Снижение физ. урона", "%"],
    ["Evasion", "Уклонение"],
    ["EvadeChance", "Шанс уклонения", "%"],
    ["BlockChance", "Шанс блока", "%"],
    ["TotalEHP", "Эффективное здоровье"],
  ];
  const conditionals = [
    ["BleedDPS", "Кровотечение"],
    ["IgniteDPS", "Поджог"],
    ["TotalPoisonDPS", "Яд"],
    ["ImpaleDPS", "Прокол"],
    ["Cooldown", "Перезарядка", " с", true],
    ["ProjectileCount", "Снаряды"],
    ["AreaOfEffectRadiusMetres", "Радиус", " м"],
    ["IgniteChance", "Поджог", "%"],
    ["ShockChance", "Шок", "%"],
    ["FreezeChance", "Заморозка", "%"],
    ["PoisonChance", "Отравление", "%"],
    ["BleedChance", "Кровотечение", "%"],
  ].map(([k, v, u, b]) => [k, v, u, b, true]);
  const regen = [
    ["LifeRegen", "Здоровье / с"],
    ["EnergyShieldRegen", "Энерг. щит / с"],
    ["ManaRegen", "Мана / с"],
    ["ManaCost", "Цена умения", "", true],
    ["ManaPerSecondCost", "Расход маны / с", "", true],
    ["ManaBalance", "Баланс маны / с"],
    ["Spirit", "Всего духа"],
  ];
  const attributes = [
    ["Str", "Сила"],
    ["Dex", "Ловкость"],
    ["Int", "Интеллект"],
    ["Movement", "Скорость передвижения", "%"],
  ];
  function hitTypes(r) {
    if (r.missingMain) return {};
    const hand = r.minion ? r.minionHand : r.mainHand;
    return hand && Object.keys(hand).length ? hand : r.minion || r.stats;
  }
  function damageBar(r) {
    const a = hitTypes(r),
      rows = Object.entries(damageTypes)
        .map(([k, label]) => ({ k, label, val: a[k + "HitAverage"] || 0 }))
        .filter((o) => o.val > 0);
    const total = rows.reduce((n, x) => n + x.val, 0);
    if (!total) return "";
    return `<div class="bp-damage"><div class="bp-meter">${rows.map(({ k, val }) => `<div class="bp-t-${k}" style="width:${(val / total) * 100}%"></div>`).join("")}</div><div class="bp-legend">${rows.map(({ k, label, val }) => `<span><i class="bp-t-${k}"></i>${label} ${fmt((val / total) * 100, 1)}%</span>`).join("")}</div></div>`;
  }
  function numbersTable(a) {
    return `<div class="bp-table"><table><thead><tr><th>Тип</th><th>База</th><th title="Суммарное увеличение">Рост</th><th title="Произведение множителей">Множ.</th><th>Удар</th></tr></thead><tbody>${Object.entries(
      damageTypes,
    )
      .map(([k, label]) => {
        const lo = a[k + "SummedMinBase"],
          hi = a[k + "SummedMaxBase"];
        const min = a[k + "Min"],
          max = a[k + "Max"];
        return !lo && !hi && !min && !max
          ? ""
          : `<tr><td><i class="bp-t-${k}"></i>${label}</td><td>${fmt(lo, 1)}–${fmt(hi, 1)}</td><td>${fmt(a[k + "HitIncreased"] || 0, 1)}%</td><td>×${fmt(a[k + "HitMore"] ?? 1)}</td><td>${fmt(min, 1)}–${fmt(max, 1)}</td></tr>`;
      })
      .join("")}</tbody></table></div>`;
  }
  function details(p, r, prior) {
    const s = data(p, r),
      rows = (arr) => statRows(arr, s, prior),
      hit = hitTypes(r),
      hasHit =
        p.skills.length &&
        Object.keys(damageTypes).some((k) => hit[k + "HitAverage"]);
    return `<div class="bp-card bp-pad">
     <h2>Урон умения</h2>
     ${rows([["CombinedDPS", "Урон в секунду"], ["TotalDPS", "От ударов в секунду"], ["TotalDotDPS", "Периодический в секунду"], ...offence, ...conditionals])}
     <div id="bpImpact"></div>
     ${
       hasHit
         ? `<h3>Обычный удар${Object.keys(r.mainHand).length ? " · основная рука" : ""}</h3>${damageBar(r)}${numbersTable(hit)}
      ${Object.keys(r.offHand).length ? "<h3>Левая рука</h3>" + numbersTable(r.offHand) : ""}
      <p>База после преобразования урона. Рост складывает увеличения и снижения. Множитель объединяет модификаторы «больше» и «меньше». Итоговый диапазон учитывает защиту противника до критического удара.</p>`
         : ""
     }
      ${r.full?.length ? "<h3>Умения в сумме</h3>" + r.full.map((x) => '<div class="bp-stat"><span>' + e(x.name) + " × " + fmt(x.count ?? 1) + "</span><b>" + fmt((x.dps || 0) * (x.count ?? 1)) + "</b></div>").join("") + rows([["FullDPS", "Суммарный DPS"]]) : ""}
      <h3>Ресурсы в бою</h3>${rows(regen)}
    </div>
    <div class="bp-card bp-pad">
     <h2>Выживаемость</h2>${rows([...resources, ...defense])}
     <h3>Максимальный пережитый удар</h3>${rows(Object.entries(damageTypes).map(([k, v]) => [k + "MaximumHitTaken", v]))}
     <h3>Сопротивления</h3>${rows(resistances)}
     <h3>До ограничения</h3>${rows(resistances.map(([k, v, u]) => [k + "Total", v, u]))}
     <h3>Характеристики</h3>${rows(attributes)}
     <p>Оценка защиты зависит от уровня и характеристик выбранного врага. Условия можно изменить на вкладке «Бой».</p>
    </div>`;
  }
  function summary(p, r, prior, preview, view, pinned) {
    const s = data(p, r),
      g = p.skills[p.main],
      d = g && K.gem(g.id);
    const rows = (arr) => statRows(arr, s, prior);
    return `<div class="bp-total">
    <div class="bp-row"><span class="bp-overline">${preview ? "Примерка" : r.minion ? "Приспешник" : "Урон в секунду"}</span>${preview ? '<span class="bp-hint">к надетому</span>' : btn("pin", pinned ? "Снять сравнение" : "Сравнить", "", "bp-link", pinned ? "Снять сравнение" : "Запомнить текущие показатели для сравнения")}</div>
    <div class="bp-dps"><b id="bpDps" data-value="${s.CombinedDPS ?? ""}">${fmt(s.CombinedDPS, 1)}</b> DPS ${prior && s.CombinedDPS !== null ? delta(s.CombinedDPS, prior.CombinedDPS, "", false, true) : ""}</div>
    ${pinned && !preview ? '<div class="bp-hint">Сравнение с ' + fmt(prior?.CombinedDPS, 1) + " DPS</div>" : ""}
    <div class="bp-hitname">${d ? e(name(d)) + (r.level ? " · ур. " + e(r.level) : "") : "Без умения"}</div>
    ${s.FullDPS > 0 ? rows([["FullDPS", "Σ Отмеченные умения"]]) : ""}
    ${g && view !== "details" ? damageBar(r) : ""}
   </div>
   <div class="bp-pad">
    ${warnings(p, r)}
    ${g ? rows(offence) : ""}
    <div class="bp-divider"></div>
    ${rows(resources)}
    ${rows([
      ["Armour", "Броня"],
      ["Evasion", "Уклонение"],
      ["TotalEHP", "Эффект. здоровье"],
    ])}
    <h3>Сопротивления</h3>${rows(resistances)}
    <div class="bp-attrs">${["Str", "Dex", "Int"].map((k, i) => `<div class="bp-attr${i}"><span>${["Сила", "Ловкость", "Интеллект"][i]}</span><b>${fmt(s[k])}</b>${prior ? delta(s[k], prior[k]) : ""}</div>`).join("")}</div>
    ${!preview && view !== "details" ? btn("view", "Подробные расчёты →", "details", "bp-full") : ""}
    <div class="bp-foot">Расчёт <a href="https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2" target="_blank" rel="noopener noreferrer">Path of Building 2</a> · PoE 2 1.0<br>${e(K.bosses[p.config.enemyIsBoss])} · ${p.config.resistancePenalty}% к стихиям</div>
   </div>`;
  }
  function impact(p, r, items) {
    if (!items)
      return btn("impact", "Вклад предметов, умений и дерева", "", "bp-full");
    const source = data(p, r),
      done = items.filter((v) => v.result || v.error).length;
    const value = (n, before) => {
      if (!Number.isFinite(n) || !Number.isFinite(before)) return "—";
      return delta(n, before, "", false, true) || "0%";
    };
    const rows = items
      .map(({ label, title, result, error }) => {
        const stats = result && data(p, result);
        return `<tr><td><span class="bp-hint">${e(label)}</span><br>${e(title)}</td>${stats ? `<td>${value(stats.CombinedDPS, source.CombinedDPS)}</td><td>${value(stats.TotalEHP, source.TotalEHP)}</td>` : `<td colspan="2">${error ? "Нет данных" : "…"}</td>`}</tr>`;
      })
      .join("");
    return `<div class="bp-row"><h3>Если убрать из сборки</h3>${btn("impact", done === items.length ? "Свернуть" : "Отмена", "", "bp-link")}</div>
     ${
       rows
         ? `<p>Проверено ${done} из ${items.length}. Каждая строка показывает изменение относительно текущей сборки. Условные бонусы зависят друг от друга, поэтому проценты не складываются.</p>
     <div class="bp-table"><table><thead><tr><th>Что убрать</th><th>DPS</th><th title="Эффективное здоровье">Эфф. здоровье</th></tr></thead><tbody>${rows}</tbody></table></div>`
         : "<p>В сборке пока нет дополнительных источников бонусов.</p>"
     }`;
  }
  function itemStats(slot, r, base) {
    const area = by("bpLocal"),
      v = r?.items?.[slot],
      old = base?.items?.[slot];
    if (!area) return;
    area.replaceChildren();
    if (!v) return;
    const rows = statRows(
      [
        ["TotalDPS", "DPS оружия"],
        ["PhysicalDPS", "Физический DPS"],
        ["ElementalDPS", "Стихийный DPS"],
        ["ChaosDPS", "DPS хаосом"],
        ["AttackRate", "Атак в секунду"],
        ["CritChance", "Базовый крит", "%"],
        ["Armour", "Броня"],
        ["Evasion", "Уклонение"],
        ["EnergyShield", "Энерг. щит"],
        ["BlockChance", "Шанс блока", "%"],
      ].filter(([k]) => v[k] || old?.[k]),
      v,
      old,
    );
    const ranges = Object.entries(damageTypes)
      .filter(([type]) => v[type + "Max"])
      .map(
        ([type, title]) =>
          '<div class="bp-stat"><span>' +
          title +
          "</span><b>" +
          fmt(v[type + "Min"]) +
          "–" +
          fmt(v[type + "Max"]) +
          "</b></div>",
      )
      .join("");
    if (rows || ranges)
      area.innerHTML =
        '<div class="bp-local"><span class="bp-hint">С учётом качества и свойств предмета</span>' +
        ranges +
        rows +
        "</div>";
  }
  function granted(p, r) {
    const area = by("bpGranted");
    if (!area) return;
    const actions = new Map();
    const current = p.skills[p.main],
      source = by("bpGrantInfo");
    let found;
    for (const grant of r.grants || []) {
      const label =
        grant.kind === "tree"
          ? nodes[grant.node]?.name || "Дерево"
          : name(K.info(p.gear[grant.slot])) || K.slotLabel(grant.slot || "");
      const id = Object.keys(K.db().gems).find(
        (id) => K.gem(id).effect === grant.id,
      );
      if (!id) continue;
      if (
        source &&
        K.gem(current.id).effect === grant.id &&
        K.grantKind(current) === grant.kind &&
        (!found || found.level < grant.level)
      )
        found = { ...grant, label };
      if (
        p.skills.some((g) => g.id === id) ||
        p.skills.length >= 16 ||
        actions.get(id)?.level >= grant.level
      )
        continue;
      const level = K.int(grant.level, 1, K.gem(id).max);
      actions.set(id, {
        level,
        button: btn(
          "granted",
          "+ " + e(name(K.gem(id))) + " · ур. " + level,
          id + ":" + level + ":" + grant.kind,
          "bp-link",
          "Рассчитать умение · " + label,
        ),
      });
    }
    if (source) {
      source.textContent = found
        ? found.label +
          " · ур. " +
          found.level +
          ". Уровень рассчитывается автоматически." +
          (found.noSupports ? " Камни поддержки недоступны." : "")
        : "Умение не действует. Верните источник, чтобы восстановить связку.";
      const support = document.querySelector('#build [data-act="pickSupport"]');
      if (support) support.disabled = !found || !!found.noSupports;
    }
    area.innerHTML = actions.size
      ? '<div class="bp-hint">Умения от предметов и дерева</div>' +
        [...actions.values()].map((a) => a.button).join("")
      : "";
  }
  window.BuildResults = {
    modes,
    data,
    summary,
    details,
    delta,
    itemStats,
    granted,
    impact,
  };
})();
