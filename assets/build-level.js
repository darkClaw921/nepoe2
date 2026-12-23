// The same point budget drives the gallery, saved builds and the interactive tree.
(() => {
  // Approximate campaign progress, not rewards granted automatically by level.
  // A completed book gives two points. Both estimates have independent overrides.
  const books = [8, 12, 21, 27, 32, 42, 45, 51, 55, 58, 63, 65];
  const trials = [22, 38, 60, 75];
  const thresholds = [
    1, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90,
  ];
  const earned = (steps, level) => steps.filter((v) => v <= level).length * 2;
  function settings(raw) {
    const number = Number(raw?.level);
    if (!Number.isInteger(number) || number < 1 || number > 100) return null;
    const out = { level: number };
    for (const [key, max] of [
      ["bonus", 24],
      ["ascend", 8],
    ]) {
      const value = raw[key];
      if (
        value != null &&
        value !== "" &&
        Number.isInteger(+value) &&
        +value >= 0 &&
        +value <= max &&
        +value % 2 === 0
      )
        out[key] = +value;
    }
    if (
      typeof raw.guide === "string" &&
      /^[a-z][a-z0-9-]{0,70}$/.test(raw.guide)
    )
      out.guide = raw.guide;
    if (raw.kitVersion === 2) out.kitVersion = 2;
    if (raw.treeOnly === true) out.treeOnly = true;
    return out;
  }
  function budget(config) {
    const level = config.level;
    const bonus = config.bonus ?? earned(books, level);
    return {
      level,
      bonus,
      passive: level - 1 + bonus,
      ascend: config.ascend ?? earned(trials, level),
    };
  }
  const isAsc = (id) => !!nodes[id].ascendancyName;
  const costOf = (ids) =>
    ids.reduce((sum, id) => sum + (nodes[id].isFree ? 0 : 1), 0);
  const grants = (ids) =>
    ids.reduce((sum, id) => sum + (nodes[id].grantedPassivePoints || 0), 0);
  const take = (ids, amount) => {
    const list = [];
    for (const id of ids) {
      if (!nodes[id].isFree && --amount < 0) break;
      list.push(id);
    }
    return list;
  };
  const attribute = (g) => g.stat.indexOf(Math.max(...g.stat));
  // These keystones require the final gear (e.g. a substantial energy shield for CI).
  const gearKeystones = new Set([
    "56349",
    "32349",
    "14793",
    "45918",
    "57513",
    "51749",
    "55208",
    "16498",
    "46742",
  ]);
  // Interleave trials and campaign points. A player advancing one level
  // should be able to continue at the very next step, including free nodes.
  function timeline(passive, ascIds, cap, readyAt) {
    const ids = [],
      levels = {};
    let regular = 0,
      asc = 0,
      spent = 0,
      extra = 0;
    for (let level = 1; level <= cap.level; level++) {
      const add = (id) => {
        ids.push(id);
        levels[id] = level;
      };
      const current = level === cap.level;
      // With manual overrides we only know the total as of this level.
      const available = current
        ? cap.ascend
        : Math.min(cap.ascend, earned(trials, level));
      while (available && asc < ascIds.length) {
        const id = ascIds[asc];
        if (!nodes[id].isFree) {
          if (spent >= available) break;
          spent++;
        }
        add(id);
        extra += nodes[id].grantedPassivePoints || 0;
        asc++;
      }
      const points =
        level -
        1 +
        extra +
        (current ? cap.bonus : Math.min(cap.bonus, earned(books, level)));
      while (regular < points && regular < passive.length) {
        const id = passive[regular];
        if (level < readyAt && gearKeystones.has(id)) break;
        add(id);
        regular++;
      }
    }
    return { ids, levels };
  }
  function route(row, config) {
    const cap = budget(config),
      source = row.build;
    const origin = new Set(source.ids),
      path = source.ids.concat(row.extension || []);
    const ascOrder = path.filter(isAsc);
    const ascIds = cap.ascend ? take(ascOrder, cap.ascend) : [];
    const extra = grants(ascIds);
    const points = cap.passive + extra;
    const needs = costOf(source.ids.filter((id) => !isAsc(id)));
    const hasAsc = costOf(source.ids.filter(isAsc)) <= cap.ascend;
    const readyAt = Math.max(
      source.loadout.level,
      needs - cap.bonus - extra + 1,
    );
    const endgame = cap.level >= readyAt && hasAsc;
    const normalOrder = path.filter((id) => !isAsc(id));
    const gated = normalOrder.filter((id) => gearKeystones.has(id));
    const order = normalOrder.filter((id) => !gearKeystones.has(id));
    // Keep the same safe prefix when switching gear. If several keystones
    // work together, save up their points instead of forcing a respec.
    const gate =
      Math.max(
        needs,
        source.loadout.level - 1 + (config.bonus ?? 24) + grants(ascOrder),
      ) - gated.length;
    const at = endgame
      ? Math.min(gate, points - gated.length)
      : !hasAsc && config.ascend != null
        ? order.length
        : gate;
    order.splice(at, 0, ...gated);
    const later = endgame ? [] : gated;
    const passive = take(later.length ? order.slice(0, at) : order, points);
    const { ids, levels } = timeline(passive, ascIds, cap, readyAt),
      attrs = {};
    const main = BuildKit.gem(source.loadout.skills[source.loadout.main].id);
    const fallback = attribute(main);
    const choices = {};
    for (const id of path)
      if (nodes[id].isGenericAttribute)
        choices[id] = source.attrs[id] ?? fallback;
    for (const id of ids) if (choices[id] != null) attrs[id] = choices[id];
    const build = {
      hero: source.hero,
      asc: ascIds.length ? source.asc : "",
      ids,
      attrs,
      progression: { ...config, guide: row.id, kitVersion: 2 },
    };
    return {
      build,
      cap,
      extra,
      points,
      passive,
      ascIds,
      order,
      ascOrder,
      later,
      origin,
      endgame,
      levels,
      choices,
      reserve: points - costOf(passive),
    };
  }
  // Starting combination for each family, used until the target gem is available.
  // Entries are [first attack or spell, complementary skill, early support].
  const starts = {
    sword: ["ChargedSlash", "BloodiedBlade", "RapidAttacksSupport"],
    dagger: ["ViperStrike", "EtherealKnives", "RapidAttacksSupport"],
    bow: ["LightningArrow", "LightningRod", "AddedLightningDamageSupport"],
    poison: ["PoisonBurstArrow", "VineArrow", "RapidAttacksSupport"],
    trap: ["FreezingTrap", "ConcussiveTrap", "AddedColdDamageSupport"],
    shield: ["RollingSlam", "Boneshatter", "RapidAttacksSupport"],
    mace: ["Earthquake", "RollingSlam", "MagnifiedAreaSupport"],
    ice: ["IceNova", "FrostBomb", "AddedColdDamageSupport"],
    spark: ["Spark", "OrbOfStorms", "AddedLightningDamageSupport"],
    chaos: ["Contagion", "Unearth", "RapidCastingSupport"],
    minions: ["SkeletalSniper", "Unearth", "AddedFireDamageSupport"],
    spear: ["ExplosiveSpear", "Disengage", "RapidAttacksSupport"],
    staff: ["FallingThunder", "KillingPalm", "AddedLightningDamageSupport"],
    crossbow: [
      "FragmentationRounds",
      "PermafrostBolts",
      "AddedColdDamageSupport",
    ],
    grenade: ["ExplosiveGrenade", "ExplosiveShot", "MagnifiedAreaSupport"],
    vines: ["Entangle", "Thunderstorm", "RapidCastingSupport"],
    wolf: ["LunarAssault", "FuriousSlam", "RapidAttacksSupport"],
    bear: ["FuriousSlam", "LunarAssault", "RapidAttacksSupport"],
  };
  const families = {
    Cyclone: "sword",
    ChargedSlash: "sword",
    Perforate: "sword",
    SwordEviscerate: "sword",
    InfernalStep: "sword",
    ClusterTrap: "trap",
    ShrapnelTrap: "trap",
    VipersBite: "dagger",
    ViperStrike: "dagger",
    BladeOfNight: "dagger",
    WhirlingBlades: "dagger",
    LightningArrow: "bow",
    IceShot: "bow",
    GasArrow: "bow",
    Snipe: "bow",
    PoisonBurstArrow: "poison",
    Stampede: "mace",
    Earthquake: "mace",
    Earthshatter: "shield",
    Sunder: "mace",
    ShieldWall: "shield",
    Spark: "spark",
    Arc: "spark",
    IceNova: "ice",
    FrostWall: "ice",
    Comet: "ice",
    EssenceDrain: "chaos",
    CorpseCloud: "chaos",
    SkeletalSniper: "minions",
    LightningSpear: "spear",
    ExplosiveSpear: "spear",
    WildProtector: "spear",
    ThunderousLeap: "spear",
    Spearfield: "spear",
    FallingThunder: "staff",
    WhirlingAssault: "staff",
    TempestBell: "staff",
    GalvanicRounds: "crossbow",
    IncendiaryShot: "crossbow",
    FragmentationRounds: "crossbow",
    PermafrostBolts: "crossbow",
    ExplosiveGrenade: "grenade",
    ThrashingVines: "vines",
    Entangle: "vines",
    BearRampage: "bear",
    LunarAssault: "wolf",
  };
  const mainOf = (row) => row.build.loadout.skills[row.build.loadout.main];
  // Some builds level with a different skill until an item or ascendancy
  // unlocks the final one. These links belong to the skill actually in use.
  const campaignLinks = {
    ChargedSlash: [
      "AddedLightningDamageSupport",
      "ElementalArmamentSupportTwo",
      "CloseCombatSupport",
      "LivingLightningSupport",
      "RapidAttacksSupport",
    ],
    ViperStrike: ["EscalatingPoisonSupport", "BurstingPlagueSupport"],
    FreezingTrap: [
      "ElementalArmamentSupport",
      "FreezeSupport",
      "ConcentratedAreaSupport",
      "EfficiencySupport",
    ],
    LightningArrow: ["RapidAttacksSupport", "ElementalArmamentSupportTwo"],
    RollingSlam: ["FistOfWarSupport", "AftershockChanceSupport"],
    Earthquake: ["FistOfWarSupport", "AftershockChanceSupport"],
    FuriousSlam: ["RageSupport", "AftershockChanceSupport"],
    IceNova: ["ControlledDestructionSupport", "FreezeSupport"],
    Spark: [
      "RapidCastingSupport",
      "AddedLightningDamageSupport",
      "ControlledDestructionSupport",
    ],
    Contagion: [
      "SwiftAfflictionSupport",
      "MagnifiedAreaSupport",
      "ZenithSupport",
      "ChaosMasterySupport",
    ],
    ExplosiveSpear: ["ElementalArmamentSupport", "RapidAttacksSupport"],
    LightningSpear: [
      "AddedLightningDamageSupport",
      "ElementalArmamentSupportTwo",
      "ElementalPenetrationSupport",
      "InnervateSupport",
    ],
    Entangle: ["RapidCastingSupport", "MagnifiedAreaSupport"],
    FragmentationRounds: ["RapidAttacksSupport"],
    FallingThunder: ["ElementalArmamentSupport", "RapidAttacksSupport"],
    Cyclone: ["RapidAttacksSupport", "RageSupport"],
    ShieldWall: ["WallFortress", "ConcentratedAreaSupport", "RageSupport"],
    Comet: ["RapidCastingSupport", "AddedColdDamageSupport"],
    ThrashingVines: ["ZenithSupport"],
    ThunderousLeap: [
      "AddedLightningDamageSupport",
      "ElementalArmamentSupport",
      "RapidAttacksSupport",
    ],
    ExplosiveGrenade: ["ConcentratedAreaSupport"],
    Sunder: ["ConcentratedAreaSupport", "RageSupport"],
    BladeOfNight: ["RageSupport", "ConcentratedAreaSupport"],
    VipersBite: ["EscalatingPoisonSupport"],
    BearRampage: ["RageSupport"],
    IceShot: ["AddedColdDamageSupport"],
    WildProtector: ["BrutalitySupportTwo"],
  };
  function fillLinks(g, source, tier, limit) {
    if (g.supports.length >= limit) return;
    const add = (id) => {
      const gem = BuildKit.gem(id);
      if (
        g.supports.length < limit &&
        gem?.tier <= tier &&
        !g.supports.some((s) => BuildKit.gem(s.id).family === gem.family)
      )
        g.supports.push({ id, enabled: true });
    };
    // Use I/II of the same gem while a higher rank is unavailable.
    // A support family alone can also contain unrelated unique gems.
    for (const { id } of source?.supports || []) {
      if (id === "PersistentGroundSupportTwo" && tier < 5) continue;
      if (id.endsWith("Three")) add(id.slice(0, -5) + "Two");
      if (/(Two|Three)$/.test(id)) add(id.replace(/(Two|Three)$/, ""));
    }
    for (const id of campaignLinks[g.id] || []) add(id);
  }
  const stepAt = (row, level) => row.steps?.findLast((s) => s.level <= level);
  const unlock = (row) => {
    const g = mainOf(row);
    // A switch can require more than the gem, e.g. a level 50 unique bow.
    return (
      row.steps?.find((s) => s.skills[0] === g.id)?.level ||
      thresholds[BuildKit.gem(g.id).tier - 1] ||
      row.build.loadout.level
    );
  };
  const gemsAt = (level) => thresholds.filter((v) => v <= level).length;
  // PoB 2 CalcTools.getGemStatRequirement for the level of an uncut gem.
  function availableLevel(gem, level, stats) {
    for (
      let rank = Math.min(gem.max, gemsAt(level));
      rank >= gem.tier;
      rank--
    ) {
      if (
        gem.stat.every((weight, i) => {
          const req =
            Math.round(
              (5 + ((rank === 1 ? 0 : thresholds[rank - 1]) - 3) * 1.7) *
                (weight / 100) ** 0.9,
            ) + 4;
          return req < 8 || stats[i] >= req;
        })
      )
        return rank;
    }
    return 0;
  }
  const bases = new Map();
  function baseFor(type, level, stats, family) {
    const group = [type, family].join("/");
    if (!bases.has(group)) {
      const matches = Object.entries(BUILD_DB.bases)
        .filter(
          ([id, d]) =>
            d.type === type &&
            /^(Four\w+\d+(Cruel|Endgame)?|Talisman\d+(Cruel|Endgame)?)$/.test(
              id,
            ) &&
            !/Unique|Demigod|Lake|Delirium|Fishing|Corrupted|Breach|Verisium|Incursion|Special/.test(
              id,
            ) &&
            !/Cannot load or fire Ammunition|reduced Projectile Range/.test(
              d.implicit,
            ) &&
            (!family || id.startsWith(family)) &&
            d.req &&
            !d.choices,
        )
        .sort((a, b) => b[1].level - a[1].level);
      bases.set(group, matches);
    }
    return bases
      .get(group)
      .find(
        ([, d]) => d.level <= level && d.req.every((n, i) => n <= stats[i]),
      )?.[0];
  }
  const life = / to maximum Life$/,
    mana = / to maximum Mana$/,
    shield = /increased Energy Shield$/,
    fire = / to Fire Resistance$/,
    cold = / to Cold Resistance$/,
    lightning = / to Lightning Resistance$/,
    all = / to all Elemental Resistances$/,
    movement = /increased Movement Speed$/,
    speed = /increased Attack Speed$/,
    cast = /increased Cast Speed$/,
    phys = /increased Physical Damage$/,
    added = /^Adds .*Physical Damage$/,
    spell = /more Spell Damage$/,
    attributes = [/ to Strength$/, / to Dexterity$/, / to Intelligence$/];
  const modList = new Map();
  function equip(id, level, priority) {
    let x = BuildKit.itemFor(id, false, level);
    const base = BuildKit.base(x);
    if (base.quality) x.quality = level >= 55 ? 15 : level >= 25 ? 10 : 0;
    if (base.implicit?.includes("Grants Skill: Level (1-20)"))
      x.implicit[0] = gemsAt(level);
    x.rarity = level < 4 ? "normal" : level < 14 ? "magic" : "rare";
    if (x.rarity === "normal") return x;
    if (!modList.has(id))
      modList.set(
        id,
        BuildKit.pool(x)
          .filter((k) => {
            const m = BuildKit.affix(k);
            return (
              !m.source &&
              !m.en.includes("\n") &&
              (m.side === 1 || m.side === 2)
            );
          })
          .sort((a, b) => BuildKit.affix(b).lvl - BuildKit.affix(a).lvl),
      );
    for (const type of priority) {
      if (
        x.mods.length >=
        (level < 8 ? 1 : level < 20 ? 2 : level < 35 ? 3 : level < 55 ? 4 : 5)
      )
        break;
      const k = modList
        .get(id)
        .find(
          (k) =>
            BuildKit.affix(k).lvl <= level &&
            type.test(BuildKit.affix(k).en) &&
            !BuildKit.reason(x, k),
        );
      if (k) x = BuildKit.addMod(x, k);
    }
    return x;
  }
  // Select level-appropriate bases and legal, mid-roll affixes. This is a
  // reproducible shopping example; it never assumes the character owns the gear.
  function starter(row, tree, legacy = false) {
    const { build, cap } = tree,
      level = cap.level,
      target = row.build.loadout;
    const main = mainOf(row),
      family = families[main.id],
      [start, second, early] = starts[family];
    const goal = BuildKit.gem(main.id),
      primary = attribute(BuildKit.gem(start));
    const step = stepAt(row, level);
    // The bow Monk changes elements during the campaign. Keep the attribute
    // rolls needed to equip the bow, then look for flat cold on attacks.
    const coldBow = build.hero === "10" && step?.skills[0] === "IceShot";
    const flatCold = coldBow ? [/Cold damage to Attacks$/] : [];
    const bowMaps = coldBow && level >= 65;
    const extraSpirit =
      bowMaps && step.skills.includes("GhostDance") ? [/ to Spirit$/] : [];
    const prepared = {};
    for (const [slot, changes] of Object.entries(row.swaps || {})) {
      const change = changes.find(
        ([from, until]) => level >= from && level < until,
      );
      if (change) prepared[slot] = change[2];
    }
    const p = BuildKit.blank();
    p.level = level;
    p.config.resistancePenalty =
      -10 * [16, 30, 43, 51, 59, 65].filter((n) => level >= n).length;
    p.quests = level >= 65;
    if (step && !p.quests)
      p.questSpirit =
        level >= 55 ? 100 : level >= 36 ? 60 : level >= 10 ? 30 : 0;
    const stats = [...classes[build.hero].base];
    for (const choice of Object.values(build.attrs)) stats[choice] += 5;
    const add = (slot, id, mods) => {
      const unique = prepared[slot];
      if (unique) {
        const item = BuildKit.itemFor(unique, true, level);
        if (BuildKit.base(item).req.every((n, i) => n <= stats[i])) {
          p.gear[slot] = item;
          return;
        }
      }
      if (!id) return;
      const item = (p.gear[slot] = equip(id, level, mods));
      for (const m of item.mods) {
        const text = BuildKit.affix(m.id).en;
        for (let i = 0; i < 3; i++)
          if (attributes[i].test(text) || text.endsWith(" to all Attributes"))
            stats[i] += m.values[0] || 0;
      }
    };
    const secondary = bowMaps
      ? 2
      : BuildKit.gem(start).stat.findIndex(
          (weight, i) => weight > 0 && i !== primary,
        );
    if (level >= 5 || prepared["Ring 1"])
      add("Ring 1", "FourRing1", [
        attributes[primary],
        ...flatCold,
        life,
        all,
        fire,
        mana,
      ]);
    if (level >= 10 || prepared["Ring 2"])
      add("Ring 2", "FourRing1", [
        attributes[secondary === -1 ? primary : secondary],
        ...flatCold,
        life,
        all,
        cold,
        mana,
      ]);
    if (level >= 12 || prepared.Amulet)
      add("Amulet", "FourAmulet1", [
        / to all Attributes$/,
        life,
        attributes[primary],
        all,
        mana,
      ]);
    if (level >= 15 || prepared.Belt)
      add("Belt", "FourBelt1", [
        life,
        ...(prepared.Boots ? [attributes[0]] : []),
        fire,
        lightning,
        cold,
      ]);
    const kind = primary === 2 ? "Int" : primary === 0 ? "Str" : "Dex";
    const spellcaster = goal.type === "Spell",
      minions = family === "minions";
    const armor =
      primary === 2
        ? [shield, / to maximum Energy Shield$/]
        : [/increased Armour$/, /increased Evasion Rating$/];
    for (const [slot, type, mods] of [
      [
        "Body Armour",
        "Body",
        [life, fire, ...armor, ...extraSpirit, lightning, cold],
      ],
      ["Helmet", "Helmet", [life, cold, lightning, ...armor, fire]],
      [
        "Gloves",
        "Gloves",
        [
          ...flatCold,
          life,
          lightning,
          spellcaster ? cast : speed,
          fire,
          ...armor,
        ],
      ],
      ["Boots", "Boots", [movement, life, cold, fire, lightning]],
    ]) {
      if (level < 4 && slot !== "Body Armour" && !prepared[slot]) continue;
      if (
        bowMaps &&
        target.gear[slot]?.base.startsWith("Four" + type + "Int")
      ) {
        // Subterfuge Mask scales off the helmet's energy shield. Keep the
        // evasion chest for Spectral Ward and use affordable ES bases.
        add(slot, baseFor(slot, level, stats, "Four" + type + "Int"), [
          movement,
          life,
          shield,
          / to maximum Energy Shield$/,
          cold,
          lightning,
        ]);
      } else if (slot === "Body Armour" && build.ids.includes("9988"))
        add(slot, baseFor(slot, level, stats, "Four" + type + kind), []);
      else add(slot, baseFor(slot, level, stats, "Four" + type + kind), mods);
    }
    if (p.gear["Body Armour"] && build.ids.includes("9988"))
      p.gear["Body Armour"].rarity = "normal";
    const weapon = BuildKit.base(target.gear["Weapon 1"]);
    const hands = family === "sword" ? "Two Hand Sword" : weapon.type;
    let first = baseFor(hands, level, stats);
    if (
      bowMaps &&
      weapon.level <= level &&
      weapon.req.every((v, i) => stats[i] >= v)
    )
      first = target.gear["Weapon 1"].base;
    const crit = /increased Critical Hit Chance$/;
    let weaponMods = [added, phys, speed, crit, / to Accuracy Rating$/];
    if (coldBow)
      weaponMods = [
        added,
        phys,
        /^Adds .*Cold Damage$/,
        / to Level of all Projectile Skills$/,
        main.supports.some((s) => s.id === "GarukhansResolveSupport")
          ? crit
          : speed,
      ];
    else if (spellcaster)
      weaponMods = [
        spell,
        cast,
        mana,
        /increased Critical Hit Chance for Spells$/,
      ];
    else if (minions) weaponMods = [/increased damage/i, / to Spirit$/, mana];
    add("Weapon 1", first, weaponMods);
    if (hands === "Bow")
      add("Weapon 2", baseFor("Quiver", level, stats), [
        ...flatCold,
        added,
        speed,
        / to Accuracy Rating$/,
      ]);
    if (hands === "Spear" || family === "shield")
      add("Weapon 2", baseFor("Shield", level, stats, "FourShieldStr"), [
        life,
        /increased Armour$/,
        fire,
        cold,
        lightning,
      ]);
    if (hands === "Wand" || hands === "Sceptre")
      add("Weapon 2", baseFor("Focus", level, stats), [
        shield,
        spell,
        mana,
        cast,
        fire,
      ]);
    if (hands === "Dagger" && step && target.gear["Weapon 2"])
      add("Weapon 2", first, [added, phys, speed, / to Accuracy Rating$/]);
    const id =
      step?.skills[0] ||
      (goal.tier && availableLevel(goal, level, stats) ? main.id : start);
    const ids = step?.skills || [...new Set([id, start, second])];
    // Each colour of support needs five points of its own attribute per gem.
    const capacity = stats.map((value) => Math.floor(value / 5));
    for (const key of ids) {
      const source = target.skills.find((g) => g.id === key);
      let g;
      if (source?.grant) {
        const grant = row.grants?.[key];
        if (
          !grant ||
          !(
            build.ids.includes(grant) ||
            Object.values(p.gear).some((item) => item.unique === grant)
          )
        )
          continue;
        g = {
          ...source,
          level: source.grant === "tree" ? gemsAt(level) : source.level,
          supports: [],
        };
      } else {
        const gem = BuildKit.gem(key),
          rank = availableLevel(gem, level, stats);
        if (!rank || BuildKit.grantKind({ id: key })) continue;
        g = BuildKit.skill(key, rank);
      }
      const alternatives = row.levelSupports?.[key];
      // A skill granted by the tree may be unavailable when the player has
      // not completed a trial. Link the first usable skill in the step.
      const primarySkill = legacy ? key === id : !p.skills.length;
      if (
        primarySkill ||
        alternatives ||
        (step && !source?.grant && source?.supports.length)
      ) {
        const limit = [4, 10, 32, 55, 75].filter((n) => n <= level).length;
        const tier = 1 + [20, 38, 54, 66].filter((n) => n <= level).length;
        const supports =
          source && (step || id === main.id)
            ? source.supports.filter(
                (s) =>
                  (BuildKit.gem(s.id).tier || 6) <= tier &&
                  // This support needs a source of ground effects in the link.
                  (s.id !== "EncroachingGroundSupport" || tier >= 5),
              )
            : [];
        // Fill empty sockets with campaign supports until the target links
        // unlock. Never put two tiers of the same support on one skill.
        for (const support of alternatives || []) {
          const gem = BuildKit.gem(support);
          if (
            gem.tier <= tier &&
            !supports.some((s) => BuildKit.gem(s.id).family === gem.family)
          )
            supports.push({ id: support, enabled: true });
        }
        g.supports = supports.slice(0, limit).map((s) => ({ ...s }));
        if (limit && primarySkill && !g.supports.length && !source?.grant)
          g.supports = [{ id: early, enabled: true }];
        if (!legacy && primarySkill)
          fillLinks(g, source, tier, Math.min(limit, main.supports.length));
        if (step || !legacy) {
          g.supports = g.supports.filter((support) => {
            const colour = attribute(BuildKit.gem(support.id));
            if (!capacity[colour]) return false;
            capacity[colour]--;
            return true;
          });
        }
        if (step) {
          if (source?.set) g.set = source.set;
          // For multi-effect skills, link hit supports to the damaging effect
          // selected by the guide (e.g. falling ice or Wind Dancer's blast).
          if (source?.active) g.active = source.active;
          // Hit supports apply to the explosion. Charged Mark adds a third
          // triggered skill to this group when that support becomes available.
          if (key === "BloodhoundsMark")
            g.active = g.supports.some((s) => s.id === "ChargedMarkSupport")
              ? 3
              : 2;
        }
      }
      p.skills.push(g);
    }
    if (
      target.config.purpleFlameStacks != null &&
      p.skills.some((g) => g.id === "IntoTheBreach")
    )
      p.config.purpleFlameStacks = target.config.purpleFlameStacks;
    return BuildKit.sanitize(p);
  }
  function adapt(row, config, legacy = false) {
    if (!config) return row;
    const progress = route(row, config),
      build = progress.build;
    if (progress.endgame) {
      const p = structuredClone(row.build.loadout);
      p.level = config.level;
      for (const g of p.skills)
        if (!BuildKit.grantKind(g))
          g.level = Math.min(g.level, gemsAt(p.level));
      build.loadout = p;
    } else build.loadout = starter(row, progress, legacy);
    return {
      ...row,
      build,
      progress,
      target: row,
      gem: BuildKit.gem(build.loadout.skills[build.loadout.main].id),
    };
  }

  // Use actual recommendations, since quest overrides and attribute checks
  // can shift the first usable level. A higher item level alone is not a swap.
  function nextChanges(current) {
    const gear = (p) =>
      JSON.stringify(p.gear, (k, v) => (k === "ilvl" ? undefined : v));
    const links = (p) =>
      p.skills[p.main].supports
        .map((s) => s.id)
        .sort()
        .join(",");
    const { progression, loadout } = current.build;
    const items = gear(loadout),
      gems = links(loadout);
    const changes = {};
    if (current.progress.endgame) return changes;
    for (let level = progression.level + 1; level <= 100; level++) {
      const next = adapt(current.target, { ...progression, level });
      const p = next.build.loadout;
      if (!changes.gear && items !== gear(p)) changes.gear = level;
      if (!changes.links && gems !== links(p)) changes.links = level;
      if ((changes.gear && changes.links) || next.progress.endgame) break;
    }
    return changes;
  }

  // Compare the sanitized draft with the guide at its old level. Only fields
  // still following the guide should move to the next recommendation.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const sameTree = (a, b) =>
    a.asc === b.asc && same(a.ids, b.ids) && same(a.attrs, b.attrs);
  const sameKit = (a, b) =>
    a.main === b.main && same(a.skills, b.skills) && same(a.gear, b.gear);
  function keepEdits(before, current, next) {
    for (const key of new Set([
      ...Object.keys(before),
      ...Object.keys(current),
    ])) {
      if (same(before[key], current[key])) continue;
      if (Object.hasOwn(current, key)) next[key] = current[key];
      else delete next[key];
    }
  }
  function keepLinks(before, current, next) {
    if (same(before, current)) return next;
    // Keep a fully custom link intact. In a mixed link, new sockets and
    // automatic rank upgrades are still useful alongside hand-picked gems.
    const fixed = current.filter((s) => !before.some((old) => same(old, s)));
    if (fixed.length === current.length) return current;
    const removed = before.filter(
      (s) => !current.some((item) => s.id === item.id),
    );
    const family = (s) => BuildKit.gem(s.id).family || s.id;
    const skipped = new Set([...fixed, ...removed].map(family));
    return fixed
      .concat(next.filter((s) => !skipped.has(family(s))))
      .slice(0, Math.max(current.length, next.length));
  }
  function keepSkills(before, current, next) {
    if (same(before.skills, current.skills) && before.main === current.main)
      return;
    const groups = (p) => new Map(p.skills.map((g) => [g.id, g]));
    const old = groups(before),
      live = groups(current),
      updated = groups(next);
    const main = current.skills[current.main]?.id;
    const chosen = main !== before.skills[before.main]?.id;
    for (const id of old.keys()) if (!live.has(id)) updated.delete(id);
    for (const [id, skill] of live) {
      if (!old.has(id)) updated.set(id, skill);
      else if (updated.has(id)) {
        const prior = old.get(id),
          target = updated.get(id);
        const links = keepLinks(
          prior.supports,
          skill.supports,
          target.supports,
        );
        keepEdits(prior, skill, target);
        target.supports = links;
      } else if ((chosen && id === main) || !same(old.get(id), skill))
        updated.set(id, skill);
    }
    // Duplicate groups can have different supports. Never collapse a custom
    // setup or push one of its skills past the editor's 16-group limit.
    if (
      !live.size ||
      live.size !== current.skills.length ||
      updated.size > 16
    ) {
      next.skills = current.skills;
      next.main = current.main;
      return;
    }
    const primary = chosen ? main : next.skills[next.main].id;
    next.skills = [...updated.values()];
    next.main = Math.max(
      0,
      next.skills.findIndex((g) => g.id === primary),
    );
  }
  function previousBuild(row, state) {
    const { progression: profile, loadout: p } = state;
    if (!profile) return row.build;
    if (profile.kitVersion || profile.treeOnly)
      return adapt(row, profile).build;
    // A pre-update draft may have only the level number changed. Recover
    // the old recommendation so it won't be mistaken for a manual edit.
    const before = adapt(row, profile, true).build;
    if (sameTree(state, before)) return before;
    if (sameKit(p, row.build.loadout)) {
      // Endgame items have fixed item levels. Only accept an exact match
      // against the guide's passive allocation, including attribute choices.
      for (let level = row.build.loadout.level; level <= 100; level++) {
        const prior = route(row, { ...profile, level });
        if (prior.endgame && sameTree(state, prior.build))
          return { ...prior.build, loadout: row.build.loadout };
      }
      return row.build;
    }
    const level = p.gear["Weapon 1"]?.ilvl;
    if (level && level !== p.level) {
      const prior = adapt(row, { ...profile, level }, true).build;
      if (sameKit(p, prior.loadout) || sameTree(state, prior)) return prior;
    }
    return before;
  }
  function relevel(catalog, state, level) {
    const p = state.loadout,
      profile = state.progression;
    const rows = catalog.filter((row) => row.build.hero === state.hero);
    let row = rows.find((r) => r.id === profile?.guide);
    if (!profile && !state.character) {
      // Older final presets were saved without a route identifier.
      row = rows.find(
        (r) => sameTree(state, r.build) && sameKit(p, r.build.loadout),
      );
      if (
        !row &&
        (p.example ||
          same(
            { ...p, level: 20, example: true },
            BuildKit.sanitize(BuildKit.starter(state.hero)),
          ))
      ) {
        const skill = BuildKit.examples[state.hero][1];
        // The Shadow and Warrior examples have no exact skill guide.
        const fallback = { 4: "viper-strike", 6: "earthquake" };
        row =
          rows.find((r) => mainOf(r).id === skill) ||
          rows.find((r) => r.id === fallback[state.hero]);
        if (row) {
          if (!state.ids.length && !state.asc)
            return adapt(row, { level }).build;
          // A class example can also sit on a player's own passive tree.
          // Scale the sample gear and gems without taking over that tree.
          const ascend =
            state.asc === row.build.asc ? costOf(state.ids.filter(isAsc)) : 0;
          const { loadout } = adapt(row, { level, ascend }).build;
          return { ...state, loadout: { ...loadout, example: true } };
        }
      }
    }
    if (!row) return null;
    const next = adapt(row, { ...profile, level }).build;
    const before = previousBuild(row, state);
    if (!sameTree(state, before) && !sameTree(state, row.build)) {
      next.ids = state.ids;
      next.attrs = state.attrs;
      next.asc = state.asc;
    }
    // Only "Только дерево" retained an imported character name in old saves.
    if (profile?.treeOnly || state.character) {
      next.progression.treeOnly = true;
      next.loadout = { ...p, level };
    } else {
      const old = before.loadout,
        target = next.loadout;
      keepEdits(old.gear, p.gear, target.gear);
      keepSkills(old, p, target);
      keepEdits(old.config, p.config, target.config);
      if (p.quests !== old.quests || p.questSpirit !== old.questSpirit) {
        target.quests = p.quests;
        target.questSpirit = p.questSpirit;
      }
    }
    return { ...state, ...next };
  }
  window.BuildLevel = {
    settings,
    budget,
    route,
    adapt,
    nextChanges,
    relevel,
    unlock,
    stepAt,
    costOf,
    grants,
    isAsc,
  };
})();
