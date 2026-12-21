// Browser-side planning rules. Only catalog ids and chosen values go into a save.
// PoB handles the actual effects of those items and gems in a separate worker.
(() => {
  const slots = {
    "Weapon 1": "Оружие",
    "Weapon 2": "Левая рука",
    Helmet: "Шлем",
    "Body Armour": "Доспех",
    Gloves: "Перчатки",
    Boots: "Сапоги",
    Amulet: "Амулет",
    Belt: "Пояс",
    "Ring 1": "Кольцо 1",
    "Ring 2": "Кольцо 2",
    "Flask 1": "Флакон 1",
    "Flask 2": "Флакон 2",
    "Charm 1": "Оберег 1",
    "Charm 2": "Оберег 2",
    "Charm 3": "Оберег 3",
  };
  const types = {
    Bow: "Лук",
    Crossbow: "Самострел",
    Quarterstaff: "Боевой посох",
    Staff: "Посох",
    Wand: "Жезл",
    Sceptre: "Скипетр",
    Dagger: "Кинжал",
    Spear: "Копьё",
    Trap: "Ловушка",
    Talisman: "Талисман",
    Claw: "Коготь",
    Flail: "Кистень",
    "One Hand Mace": "Одноручная булава",
    "Two Hand Mace": "Двуручная булава",
    "One Hand Sword": "Одноручный меч",
    "Two Hand Sword": "Двуручный меч",
    "One Hand Axe": "Одноручный топор",
    "Two Hand Axe": "Двуручный топор",
    Focus: "Фокус",
    Shield: "Щит",
    Quiver: "Колчан",
    Ring: "Кольцо",
    Flask: "Флакон",
    Charm: "Оберег",
    Jewel: "Самоцвет",
    ...slots,
  };
  const rarity = {
    normal: "Обычный",
    magic: "Волшебный",
    rare: "Редкий",
    unique: "Уникальный",
  };
  const sources = {
    essence: "Сущность",
    perfect_essence: "Совершенная сущность",
    socketable: "Руны и вставки",
    bonded: "Связанные свойства",
    corrupted: "Осквернение",
    corruption_upgrade: "Усиление осквернением",
    desecrated: "Очернение",
    bloodmark: "Метка крови",
    breach_caster: "Разлом · чары",
    breach_minion: "Разлом · приспешники",
    breach_otherworldly: "Разлом · потустороннее",
    liquid: "Жидкие эмоции",
    marksman: "Меткость",
    destruction: "Разрушение",
    decay: "Разложение",
    chronomancy: "Хрономантия",
    soul: "Душа",
    berserking: "Берсерк",
  };
  const examples = {
    1: ["FourWand1", "EssenceDrain", "Contagion", "FourBodyInt1"],
    2: ["FourBow2", "LightningArrow", "LightningRod", "FourBodyDex1"],
    3: ["FourOneHandSword2", "ChargedSlash", "BloodiedBlade", "FourBodyStr1"],
    4: ["FourDagger1", "EtherealKnives", "FreezingTrap", "FourBodyDex1"],
    6: ["FourTwoHandMace2", "Boneshatter", "RollingSlam", "FourBodyStr1"],
    7: ["FourStaff3", "Spark", "IceNova", "FourBodyInt1"],
    8: ["FourSpear2", "ExplosiveSpear", "Disengage", "FourBodyDex1"],
    9: [
      "FourCrossbow2",
      "FragmentationRounds",
      "PermafrostBolts",
      "FourBodyStr1",
    ],
    10: [
      "FourQuarterstaff2",
      "FallingThunder",
      "GlacialCascade",
      "FourBodyDex1",
    ],
    11: ["Talisman2", "LunarAssault", "FuriousSlam", "FourBodyStr1"],
  };
  const weapons = new Set(
    Object.keys(types).slice(0, Object.keys(types).indexOf("Focus")),
  );
  const db = () => window.BUILD_DB;
  const has = (dict, id) => typeof id === "string" && Object.hasOwn(dict, id);
  const base = (item) => item && db().bases[item.base];
  function info(item) {
    if (!item) return;
    const def = db().uniques[item.unique] || base(item);
    const choice = def.choices?.[item.choice];
    if (!choice) return def;
    return {
      ...def,
      implicit: def.implicit + "\nGrants Skill: Level (1-20) " + choice[0],
      implicitRu:
        def.implicitRu + "\nДарует умение: Уровень (1-20) " + choice[1],
    };
  }
  const pool = (item) => db().pools[base(item).page];
  const affix = (id) => db().mods[id],
    gem = (id) => db().gems[id];
  const num = (v, min, max, def = min) =>
    Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : def;
  const int = (v, ...args) => Math.round(num(v, ...args));
  const normal = (s) =>
    String(s ?? "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[’‘]/g, "'")
      .replace(/[−–—]/g, "-")
      .replace(/\s+/g, " ")
      .trim();
  const rollPattern = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;
  const ranges = (text) =>
    [...String(text || "").matchAll(rollPattern)].map(([, lo, hi]) => [
      Number(lo),
      Number(hi),
      10 ** Math.max(0, ...[lo, hi].map((v) => v.split(".")[1]?.length || 0)),
    ]);
  const clampValues = (text, values = []) =>
    ranges(text).map(
      ([lo, hi, m], i) =>
        Math.round(
          m *
            num(values?.[i], Math.min(lo, hi), Math.max(lo, hi), (lo + hi) / 2),
        ) / m,
    );
  const roll = (text, values = []) => {
    let n = 0;
    const vals = clampValues(text, values);
    return (text || "").replace(rollPattern, () => vals[n++]);
  };
  const randomValues = (text, rand = Math.random) =>
    ranges(text).map(
      ([l, h, m]) =>
        (Math.min(l, h) * m +
          Math.floor(rand() * (Math.round(Math.abs(h - l) * m) + 1))) /
        m,
    );
  const sideName = (side) => (side === 1 ? "Префикс" : "Суффикс");
  const itemFor = (id, unique = false, ilvl = 82) => {
    const variant = unique ? db().uniques[id] : null;
    const b = db().bases[variant?.base || id];
    const extra = variant || b;
    const item = {
      base: variant?.base || id,
      rarity: unique ? "unique" : limited(b) ? "magic" : "rare",
      ilvl: Math.max(ilvl, extra.level || 1),
      quality: 0,
      implicit: clampValues(extra.implicit),
      mods: [],
      runes: [],
    };
    if (variant) {
      item.unique = id;
      item.explicit = clampValues(variant.explicit);
    } else if (b.choices) {
      item.choice = 0;
      item.implicit = clampValues(info(item).implicit);
    }
    return item;
  };
  const limited = (b) => b.type === "Flask" || b.type === "Charm";
  const slotLabel = (k) =>
    k === "Ring 3"
      ? "Кольцо 3"
      : slots[k] || (k.startsWith("Jewel ") ? "Самоцвет " + k.slice(6) : k);
  // Version 1.0 passives unlocking equipment slots.
  const unlocks = {
    giant: "32349",
    focus: "20701",
    wand: "55208",
    sceptre: "61942",
    ring: "34785",
  };
  const heavy = (b) =>
    ["Two Hand Mace", "Two Hand Axe", "Two Hand Sword"].includes(b?.type);
  function canWear(slot, b) {
    if (slot === "Weapon 1") return weapons.has(b.type);
    if (slot === "Weapon 2")
      return (
        ["Quiver", "Shield", "Focus", "Sceptre"].includes(b.type) ||
        (weapons.has(b.type) && (!b.two || heavy(b)) && b.type !== "Spear")
      );
    return b.type === slot.replace(/ \d+$/, "");
  }
  function occupiesBoth(main, ids = []) {
    const m = base(main);
    if (!m?.two || m.type === "Bow") return false;
    if (heavy(m) && ids.includes(unlocks.giant)) return false;
    if (m.type === "Talisman" && ids.includes(unlocks.sceptre)) return false;
    if (m.type === "Staff" && ids.includes(unlocks.focus)) return false;
    return true;
  }
  function handIssue(main, off, ids = []) {
    const m = base(main),
      s = base(off);
    if (!s) return "";
    if (s.type === "Quiver")
      return m?.type === "Bow" ? "" : "Колчан требует лук.";
    if (m?.type === "Bow") {
      if (s.type === "Wand" && ids.includes(unlocks.wand)) return "";
      return "Для лука нужен колчан. «Колдовская стрельба» позволяет взять жезл.";
    }
    if (m?.type === "Talisman")
      return s.type === "Sceptre" &&
        !off.unique &&
        ids.includes(unlocks.sceptre)
        ? ""
        : "Для талисмана с неуникальным скипетром нужен «Царь дикой природы».";
    if (m?.type === "Staff")
      return s.type === "Focus" && ids.includes(unlocks.focus)
        ? ""
        : "Для посоха с фокусом нужны «Орудия власти».";
    if ((heavy(s) || heavy(m)) && !ids.includes(unlocks.giant))
      return "Для двуручного оружия в одной руке нужна «Кровь гиганта».";
    if (occupiesBoth(main, ids)) return "Для этого оружия нужны обе руки.";
    if (s.type === "Wand" || s.type === "Spear")
      return "Это оружие нельзя взять в левую руку.";
    if (
      weapons.has(s.type) &&
      s.type !== "Sceptre" &&
      (!m || ["Wand", "Sceptre"].includes(m.type))
    )
      return "Для парного оружия нужен подходящий предмет в основной руке.";
    return "";
  }
  function activeSlot(plan, slot, ids) {
    if (slot.startsWith("Jewel ")) return ids.includes(slot.slice(6));
    if (slot === "Ring 3") return ids.includes(unlocks.ring);
    if (slot === "Weapon 2")
      return !handIssue(plan.gear["Weapon 1"], plan.gear["Weapon 2"], ids);
    return true;
  }
  function replace(plan, slot, item, ids = []) {
    const next = { ...plan, gear: { ...plan.gear } };
    if (item) next.gear[slot] = item;
    else delete next.gear[slot];
    if (slot === "Weapon 1" && handIssue(item, plan.gear["Weapon 2"], ids))
      delete next.gear["Weapon 2"];
    return next;
  }
  function cap(item, side) {
    if (item.unique || item.rarity === "normal") return 0;
    const b = base(item);
    const max =
      limited(b) || item.rarity === "magic" ? 1 : b.type === "Jewel" ? 2 : 3;
    const text = [
      roll(b.implicit, item.implicit),
      ...item.mods.map((m) => roll(affix(m.id).en, m.values)),
    ].join("\n");
    const target = side === 1 ? "Prefix" : "Suffix";
    const bonus = [
      ...text.matchAll(
        /([+-]\d+) (?:to )?(?:maximum |allowed )?(Prefix|Suffix)/gi,
      ),
    ]
      .filter((m) => m[2].toLowerCase() === target.toLowerCase())
      .reduce((a, m) => a + Number(m[1]), 0);
    return Math.max(0, max + bonus);
  }
  function taken(item, side) {
    return item.mods.filter((m) => affix(m.id).side === side).length;
  }
  const same = (a = [], b = []) => a.some((x) => b.includes(x));
  function reason(item, id, { min = 0, special = false } = {}) {
    const mod = affix(id),
      b = base(item);
    if (!mod || !pool(item).includes(id)) return "Другая база";
    if (item.unique) return "Уникальный предмет";
    if (item.corrupt) return "Осквернено";
    if (item.unknown?.length) return "Есть нераспознанные свойства";
    if (item.rarity === "normal") return "Сначала повысьте редкость";
    if (mod.source && !special) return sources[mod.source] || "Особый источник";
    if (![1, 2].includes(mod.side)) return "Не префикс и не суффикс";
    if (mod.lvl > item.ilvl) return "Нужен ур. предмета " + mod.lvl;
    if (min > item.ilvl) return "Для этой сферы нужен ур. предмета " + min;
    if (mod.lvl < min) {
      // A family whose last attainable tier is below the currency floor
      // keeps that tier. Otherwise a whole modifier type could disappear.
      const higher = pool(item).some((k) => {
        const x = affix(k);
        return (
          !x.source &&
          x.side === mod.side &&
          same(x.families, mod.families) &&
          x.lvl > mod.lvl &&
          x.lvl <= item.ilvl &&
          !same(x.block, b.block)
        );
      });
      if (higher) return "Ниже минимума сферы · ур. " + min;
    }
    if (same(mod.block, b.block)) return "Несовместимо с этой базой";
    for (const row of item.mods) {
      const used = affix(row.id);
      if (id === row.id || same(used.families, mod.families))
        return "Уже есть свойство этой группы";
      if (same(used.add, mod.block) || same(used.block, mod.add))
        return "Заблокировано другим свойством";
      if (mod.source === "desecrated" && used.source === "desecrated")
        return "Уже есть очернённое свойство";
    }
    if (taken(item, mod.side) >= cap(item, mod.side))
      return mod.side === 1 ? "Заняты все префиксы" : "Заняты все суффиксы";
    return "";
  }
  const remove = (item, i) => ({
    ...item,
    mods: item.mods.filter((_, n) => n !== i),
  });
  function scenarios(item, mode = "add", min = 0) {
    const options =
      mode === "chaos"
        ? item.mods
            .map((row, i) => ({ row, i }))
            .filter(
              ({ row }) =>
                !row.locked &&
                item.rarity === "rare" &&
                !item.corrupt &&
                !item.unique,
            )
            .map(({ i }) => ({ item: remove(item, i), i }))
            .filter(({ item: x }) =>
              [1, 2].every((s) => taken(x, s) <= cap(x, s)),
            )
        : [{ item, i: -1 }];
    const rows = pool(item).map((id) => {
      const m = affix(id),
        possible = [];
      let blocked;
      for (const option of options) {
        const why = reason(option.item, id, {
          min,
          special: mode === "special",
        });
        if (!why) possible.push(option.i);
        else blocked ??= why;
      }
      return {
        id,
        m,
        possible,
        why: possible.length
          ? ""
          : blocked || "Нужно редкое с заменяемым свойством",
      };
    });
    return { rows, options };
  }
  function addMod(item, id, replaceAt = -1) {
    if (replaceAt >= 0 && item.mods[replaceAt]?.locked)
      throw Error("Зафиксированное свойство нельзя заменить.");
    const next = replaceAt >= 0 ? remove(item, replaceAt) : item;
    const why = reason(next, id, { special: true });
    if (why) throw Error(why);
    return {
      ...next,
      mods: [...next.mods, { id, values: clampValues(affix(id).en) }],
    };
  }
  const materials = {
    transmute: "Сфера превращения",
    augment: "Сфера усиления",
    regal: "Сфера царей",
    alchemy: "Сфера алхимии",
    exalt: "Сфера возвышения",
    chaos: "Сфера хаоса",
    annul: "Сфера отмены",
    divine: "Божественная сфера",
    fracture: "Раскалывающая сфера",
  };
  const orbGrades = ["Обычная", "Большая", "Совершенная"];
  function floorFor(op, grade = 0) {
    if (["transmute", "augment"].includes(op)) return [0, 44, 70][grade] || 0;
    if (["regal", "exalt", "chaos"].includes(op))
      return [0, 35, 50][grade] || 0;
    return 0;
  }
  function unavailable(item, op, grade = 0) {
    if (!has(materials, op)) return "Неизвестная валюта";
    if (floorFor(op, grade) > item.ilvl)
      return "Нужен ур. предмета " + floorFor(op, grade);
    if (item.corrupt) return "Осквернённый предмет";
    if (item.unknown?.length) return "Есть нераспознанные свойства";
    if (op === "divine")
      return item.rarity === "normal" ||
        (!item.mods.some((r) => !r.locked && r.values.length) &&
          !item.explicit?.length)
        ? "Нет изменяемых значений"
        : "";
    if (item.unique) return "Уникальный предмет";
    if (op === "transmute" && item.rarity !== "normal")
      return "Нужен обычный предмет";
    if (op === "alchemy" && !["normal", "magic"].includes(item.rarity))
      return "Нужен обычный или волшебный предмет";
    if (op === "fracture") {
      if (
        item.rarity !== "rare" ||
        item.mods.filter((r) => !r.locked).length < 4
      )
        return "Нужно редкое с четырьмя доступными свойствами";
      if (item.mods.some((r) => r.locked))
        return "Уже есть закреплённое свойство";
    }
    if (["augment", "regal"].includes(op) && item.rarity !== "magic")
      return "Нужен волшебный предмет";
    if (["exalt", "chaos"].includes(op) && item.rarity !== "rare")
      return "Нужен редкий предмет";
    if (["regal", "alchemy"].includes(op) && limited(base(item)))
      return "Недоступно для этой базы";
    if (["chaos", "annul"].includes(op) && !item.mods.some((r) => !r.locked))
      return "Нет заменяемых свойств";
    if (
      ["augment", "exalt"].includes(op) &&
      [1, 2].every((s) => taken(item, s) >= cap(item, s))
    )
      return "Нет свободного места";
    return "";
  }
  function simulate(item, op, rand = Math.random, grade = 0) {
    const why = unavailable(item, op, grade);
    if (why) throw Error(why);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    let next = structuredClone(item);
    if (op === "fracture") {
      pick(next.mods).locked = true;
      return next;
    }
    if (op === "alchemy") next.mods = next.mods.filter((r) => r.locked);
    if (op === "divine") {
      if (item.unique) next.explicit = randomValues(info(item).explicit, rand);
      for (const r of next.mods)
        if (!r.locked) r.values = randomValues(affix(r.id).en, rand);
      return next;
    }
    if (["chaos", "annul"].includes(op)) {
      const choices = next.mods
        .map((m, i) => ({ m, i }))
        .filter(
          ({ m, i }) =>
            !m.locked &&
            [1, 2].every(
              (s) => taken(remove(next, i), s) <= cap(remove(next, i), s),
            ),
        );
      if (!choices.length) throw Error("Нечего снять без превышения лимита.");
      next = remove(next, pick(choices).i);
      if (op === "annul") return next;
    }
    if (op === "transmute") next.rarity = "magic";
    if (op === "regal" || op === "alchemy") next.rarity = "rare";
    const count = op === "alchemy" ? 4 - next.mods.length : 1;
    for (let n = 0; n < count; n++) {
      const rows = pool(next).filter(
        (id) => !reason(next, id, { min: floorFor(op, grade) }),
      );
      if (!rows.length) throw Error("Для этого уровня нет доступных свойств.");
      const id = pick(rows);
      next.mods.push({ id, values: randomValues(affix(id).en, rand) });
    }
    return next;
  }
  function rawItem(item) {
    const b = base(item),
      itemInfo = info(item);
    const implicit = roll(itemInfo.implicit, item.implicit)
      .split("\n")
      .filter(Boolean);
    const result = ["Rarity: " + item.rarity.toUpperCase()];
    if (item.unique) result.push(itemInfo.en);
    else if (item.rarity === "rare") result.push("Crafted Item");
    result.push(
      b.en,
      "Base Type Id: " + b.baseId,
      "Item Level: " + item.ilvl,
      "Quality: " + item.quality,
    );
    if (item.runes.length) {
      result.push("Sockets: " + item.runes.map(() => "S").join(" "));
      for (const id of item.runes) result.push("Rune: " + affix(id).english);
    }
    const runes = item.runes.flatMap((id) =>
      affix(id)
        .en.split("\n")
        .map((line) => "{rune}" + line),
    );
    result.push(
      "Implicits: " + (implicit.length + runes.length),
      ...runes,
      ...implicit,
    );
    if (item.unique) result.push(roll(itemInfo.explicit, item.explicit));
    else for (const m of item.mods) result.push(roll(affix(m.id).en, m.values));
    if (item.corrupt) result.push("Corrupted");
    return result.join("\n");
  }
  const skill = (id, level = 7) => ({
    id,
    level,
    quality: 0,
    supports: [],
    enabled: true,
    include: false,
    count: 1,
  });
  const grantKind = (g) => g && (gem(g.id)?.grant || g.grant);
  function blank() {
    return {
      level: 20,
      main: 0,
      gear: {},
      skills: [],
      quests: false,
      config: { enemyIsBoss: "None", resistancePenalty: -10 },
    };
  }
  function starter(hero) {
    const [weapon, first, second, body] = examples[hero],
      plan = blank();
    for (const [slot, id] of Object.entries({
      "Weapon 1": weapon,
      "Body Armour": body,
      "Ring 1": "FourRing1",
      Boots: "FourBootsDex1",
    })) {
      if (!has(db().bases, id)) continue;
      const item = itemFor(id, false, 20);
      const wanted =
        slot === "Weapon 1"
          ? base(item).weapon
            ? /Adds .* Physical Damage$/
            : /Spell Damage$/
          : slot === "Boots"
            ? /Movement Speed/
            : /to maximum Life$/;
      const ids = pool(item).filter(
        (id) =>
          !reason(item, id) &&
          wanted.test(affix(id).en) &&
          !affix(id).en.includes("\n"),
      );
      plan.gear[slot] = ids.length ? addMod(item, ids.at(-1)) : item;
    }
    let ring = plan.gear["Ring 1"];
    for (const name of [
      "all Attributes",
      ...([1, 7].includes(+hero)
        ? ["Intelligence"]
        : [6].includes(+hero)
          ? ["Strength"]
          : ["Dexterity"]),
    ]) {
      const id = pool(ring)
        .filter((k) => !reason(ring, k) && affix(k).en.endsWith(" to " + name))
        .at(-1);
      if (id) ring = addMod(ring, id);
    }
    plan.gear["Ring 1"] = ring;
    plan.skills = [first, second]
      .filter((id) => has(db().gems, id))
      .map((id) => skill(id, 4));
    if (+hero !== 1)
      plan.skills[0].supports.push({
        id: [2, 7, 10].includes(+hero)
          ? "AddedLightningDamageSupport"
          : "AddedFireDamageSupport",
        enabled: true,
      });
    plan.example = true;
    return plan;
  }
  function purpleFlames(plan, tree) {
    if (
      tree.ids.some((id) => +id === 50098) &&
      plan.skills.some((g) => g.enabled && g.id === "IntoTheBreach")
    )
      return plan.config.purpleFlameStacks ?? 0;
    return null;
  }
  function request(plan, tree) {
    const config = { ...plan.config };
    // The pinned PoB build still names the third +40 reward after the interlude.
    // Use its existing quest modifiers, without enabling all campaign bonuses.
    if (!plan.quests && plan.questSpirit) {
      const third = [40, 70, 100].includes(plan.questSpirit);
      const firstTwo = plan.questSpirit - (third ? 40 : 0);
      if (firstTwo >= 30) config["questAct 1FreythornKing In The Mists"] = true;
      if (firstTwo >= 60) config["questAct 3Azak BogIgnagduk"] = true;
      if (third) config["questInterlude 3Kriar VillageLythara"] = true;
    }
    const order = plan.skills
      .map((g, i) => ({ g, i }))
      .filter(({ g }) => g.enabled);
    // PoB assumes ten flames by default, even if the granted skill was
    // removed from the loadout. Only count flames the player specified.
    config.purpleFlameStacks = purpleFlames(plan, tree) ?? 0;
    const selected = order.findIndex(({ i }) => i === plan.main);
    const key = (id) => "Metadata/Items/Gems/SkillGem" + id;
    return {
      hero: +tree.hero,
      asc: tree.asc,
      ids: tree.ids.map(Number),
      attrs: tree.attrs,
      level: plan.level,
      config,
      quests: plan.quests,
      gear: Object.entries(plan.gear)
        .filter(([slot]) => activeSlot(plan, slot, tree.ids))
        .map(([slot, item]) => ({
          slot,
          text: rawItem(item),
          node: slot.startsWith("Jewel ") ? Number(slot.slice(6)) : undefined,
          active: item.active,
        })),
      main: Math.max(0, selected) + 1,
      skills: order.map(({ g }) => ({
        grant: grantKind(g),
        active: g.active,
        include: g.include,
        count: g.count,
        links: [
          {
            id: key(g.id),
            level: g.level,
            quality: g.quality,
            part: g.part,
            set: g.set,
            effect: g.effect,
            stages: g.stages,
          },
          ...g.supports.map((s) => ({ id: key(s.id), enabled: s.enabled })),
        ],
      })),
    };
  }
  const numericConfig = {
    enemyLevel: [1, 100],
    enemyArmour: [0, 1000000],
    enemyEvasion: [0, 1000000],
    enemyFireResist: [-200, 100],
    enemyColdResist: [-200, 100],
    enemyLightningResist: [-200, 100],
    enemyChaosResist: [-200, 100],
    conditionShockEffect: [0, 100],
    enemyDistance: [0, 200],
    multiplierRage: [0, 200],
    multiplierNearbyEnemies: [0, 100],
    multiplierCombo: [0, 100],
    multiplierWitheredStackCount: [0, 100],
    purpleFlameStacks: [0, 10],
  };
  const flags = {
    conditionEnemyShocked: "Шок",
    conditionEnemyIgnited: "Поджог",
    conditionEnemyFrozen: "Заморозка",
    conditionEnemyChilled: "Охлаждение",
    conditionEnemyPoisoned: "Отравление",
    conditionEnemyBleeding: "Кровотечение",
    conditionFullLife: "Полное здоровье",
    conditionLowLife: "Мало здоровья",
    conditionMoving: "В движении",
    usePowerCharges: "Заряды энергии",
    useFrenzyCharges: "Заряды ярости",
    useEnduranceCharges: "Заряды выносливости",
  };
  const bosses = {
    None: "Обычный враг",
    Boss: "Босс",
    Pinnacle: "Вершинный босс",
    Uber: "Убер-босс",
  };
  function sanitize(raw) {
    const plan = blank();
    if (!raw || typeof raw !== "object") return plan;
    plan.level = int(raw.level, 1, 100, 20);
    plan.quests = !!raw.quests;
    if (!plan.quests && [30, 40, 60, 70, 100].includes(+raw.questSpirit))
      plan.questSpirit = +raw.questSpirit;
    plan.example = !!raw.example;
    const opts = raw.config || {};
    plan.config.enemyIsBoss = has(bosses, opts.enemyIsBoss)
      ? opts.enemyIsBoss
      : "None";
    plan.config.resistancePenalty =
      Math.round(num(opts.resistancePenalty, -60, 0, -10) / 10) * 10;
    for (const [k, range] of Object.entries(numericConfig))
      if (opts[k] != null && Number.isFinite(+opts[k]))
        plan.config[k] = int(opts[k], ...range);
    for (const k of Object.keys(flags))
      if (opts[k] === true) plan.config[k] = true;
    for (const [slot, row] of Object.entries(raw.gear || {}).slice(0, 55)) {
      if (
        !row ||
        !has(db().bases, row.base) ||
        !canWear(slot, db().bases[row.base]) ||
        (!has(slots, slot) &&
          slot !== "Ring 3" &&
          !/^Jewel \d{1,6}$/.test(slot))
      )
        continue;
      const unique =
        has(db().uniques, row.unique) &&
        db().uniques[row.unique].base === row.base;
      const x = itemFor(
          unique ? row.unique : row.base,
          unique,
          int(row.ilvl, 1, 100, 82),
        ),
        b = base(x);
      x.ilvl = int(row.ilvl, 1, 100, x.ilvl);
      x.quality = b.quality ? int(row.quality, 0, 30) : 0;
      if (row.corrupt) x.corrupt = true;
      if (row.active) x.active = true;
      if (b.choices && !unique)
        x.choice = int(row.choice, -1, b.choices.length - 1, -1);
      x.implicit = clampValues(info(x).implicit, row.implicit);
      if (unique) x.explicit = clampValues(info(x).explicit, row.explicit);
      else {
        x.rarity =
          limited(b) && row.rarity !== "normal"
            ? "magic"
            : ["magic", "normal", "rare"].includes(row.rarity)
              ? row.rarity
              : "rare";
        for (const m of (Array.isArray(row.mods) ? row.mods : []).slice(
          0,
          10,
        )) {
          if (
            !m ||
            !pool(x).includes(m.id) ||
            ![1, 2].includes(affix(m.id).side)
          )
            continue;
          x.mods.push({
            id: m.id,
            values: clampValues(affix(m.id).en, m.values),
            locked: !!m.locked,
          });
        }
      }
      x.runes = (Array.isArray(row.runes) ? row.runes : [])
        .filter(
          (id) => pool(x).includes(id) && affix(id).source === "socketable",
        )
        .slice(0, b.sockets || 0);
      if (Array.isArray(row.unknown) && row.unknown.length)
        x.unknown = row.unknown
          .filter((t) => typeof t === "string")
          .slice(0, 12)
          .map((t) => t.slice(0, 250));
      plan.gear[slot] = x;
    }
    for (const g of (Array.isArray(raw.skills) ? raw.skills : []).slice(
      0,
      16,
    )) {
      if (!g || !has(db().gems, g.id) || gem(g.id).type === "Support") continue;
      const r = skill(
        g.id,
        int(g.level, 1, Math.min(40, gem(g.id).max + 1), 1),
      );
      r.enabled = g.enabled !== false;
      r.include = g.include === true;
      r.count = int(g.count, 1, 100, 1);
      if (["item", "tree"].includes(g.grant)) r.grant = g.grant;
      r.quality = grantKind(r) ? 0 : int(g.quality, 0, 30);
      for (const key of ["set", "part", "active", "stages"])
        if (g[key]) r[key] = int(g[key], 1, 100);
      if (/^[a-zA-Z0-9_]{1,100}$/.test(g.effect || "")) r.effect = g.effect;
      for (const s of (Array.isArray(g.supports) ? g.supports : []).slice(
        0,
        5,
      )) {
        if (s && has(db().gems, s.id) && gem(s.id).type === "Support")
          r.supports.push({ id: s.id, enabled: s.enabled !== false });
      }
      plan.skills.push(r);
    }
    plan.main = int(raw.main, 0, Math.max(plan.skills.length - 1, 0));
    if (plan.skills.length && !plan.skills[plan.main].enabled) {
      plan.main = Math.max(
        0,
        plan.skills.findIndex((s) => s.enabled),
      );
      plan.skills[plan.main].enabled = true;
    }
    return plan;
  }
  window.BuildKit = {
    sanitize,
    numericConfig,
    flags,
    bosses,
    slots,
    types,
    rarity,
    sources,
    materials,
    orbGrades,
    floorFor,
    examples,
    db,
    has,
    info,
    base,
    pool,
    affix,
    gem,
    num,
    int,
    normal,
    ranges,
    clampValues,
    roll,
    randomValues,
    sideName,
    itemFor,
    limited,
    slotLabel,
    canWear,
    handIssue,
    unlocks,
    activeSlot,
    occupiesBoth,
    replace,
    cap,
    taken,
    same,
    reason,
    remove,
    scenarios,
    addMod,
    unavailable,
    simulate,
    rawItem,
    skill,
    grantKind,
    purpleFlames,
    blank,
    starter,
    request,
  };
})();
