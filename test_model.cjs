// Deterministic checks of roll eligibility and PoB2 computations. No network.
const assert = require("node:assert/strict");
global.window = global;
for (const file of ["build-data", "build-model", "build-import"])
  require("./assets/" + file + ".js");
const K = BuildKit,
  D = K.db();
const by = (item, cond) => K.pool(item).find((id) => cond(K.affix(id)));
const earlyBow = K.itemFor("FourBow2", false, 20);
const speed = by(
  earlyBow,
  (m) => m.en === "(8-10)% increased Attack Speed" && !m.source,
);
const upper = by(
  earlyBow,
  (m) => m.en === "(17-19)% increased Attack Speed" && !m.source,
);
const physical = by(
  earlyBow,
  (m) =>
    m.en.includes("Physical Damage") &&
    m.side === 1 &&
    m.lvl <= 20 &&
    !m.source,
);
assert(speed && upper && physical);
assert.match(K.reason(earlyBow, upper), /37/);
assert.equal(K.reason({ ...earlyBow, ilvl: 37 }, upper), "");
const withSpeed = K.addMod(K.addMod(earlyBow, physical), speed);
assert.match(K.reason(withSpeed, speed), /группы/);
assert.deepEqual(
  K.scenarios(withSpeed, "chaos").rows.find((r) => r.id === speed).possible,
  [1],
);
const fixed = structuredClone(withSpeed);
fixed.mods[1].locked = true;
assert.deepEqual(
  K.scenarios(fixed, "chaos").rows.find((r) => r.id === speed).possible,
  [],
);
assert.throws(() => K.addMod(fixed, speed, 1));
assert.deepEqual(K.simulate(fixed, "annul").mods, [fixed.mods[1]]);
assert.deepEqual(K.simulate(fixed, "chaos", () => 0.18).mods[0], fixed.mods[1]);
assert.deepEqual(
  K.simulate(fixed, "divine", () => 0.99).mods[1],
  fixed.mods[1],
);
assert.equal(K.simulate(withSpeed, "divine", () => 0).mods[1].values[0], 8);
assert.equal(
  K.simulate(withSpeed, "divine", () => 0.999).mods[1].values[0],
  10,
);
const normal = { ...earlyBow, rarity: "normal" };
const magic = K.simulate(normal, "transmute", () => 0.31);
assert.equal(magic.rarity, "magic");
assert.equal(K.simulate(normal, "alchemy", () => 0.17).mods.length, 4);
const reform = K.simulate(magic, "alchemy", () => 0.83);
assert.equal(reform.mods.length, 4);
assert.equal(
  K.simulate(reform, "fracture", () => 0.51).mods.filter((r) => r.locked)
    .length,
  1,
);
assert.throws(() => K.simulate(withSpeed, "fracture"));
assert.throws(() => K.simulate(earlyBow, "exalt", () => 0.1, 1));
assert.equal(K.floorFor("augment", 2), 70);
assert.equal(K.floorFor("chaos", 2), 50);
assert.equal(K.reason({ ...earlyBow, ilvl: 80 }, upper, { min: 50 }), "");
assert.match(
  K.reason({ ...earlyBow, ilvl: 80 }, speed, { min: 50 }),
  /минимума/,
);
const both = K.simulate(magic, "augment", () => 0.23);
assert.equal(K.taken(both, 1), 1);
assert.equal(K.taken(both, 2), 1);
const rare = K.simulate(both, "regal", () => 0.62);
assert.equal(rare.rarity, "rare");
assert.equal(rare.mods.length, 3);
let full = rare;
for (let i = 0; i < 3; i++) full = K.simulate(full, "exalt", () => 0.51);
assert.equal(K.taken(full, 1), 3);
assert.equal(K.taken(full, 2), 3);
assert.equal(K.scenarios(full).rows.filter((r) => r.possible.length).length, 0);
assert(K.scenarios(full, "chaos").rows.some((r) => r.possible.length));
assert.throws(() => K.simulate(full, "exalt"));
assert.throws(() => K.simulate({ ...rare, corrupt: true }, "chaos"));
assert.throws(() => K.simulate({ ...rare, unknown: ["Unsupported"] }, "chaos"));
assert.equal(K.cap(K.itemFor("JewelDex"), 1), 2);
const focus = K.itemFor(
  Object.keys(D.bases).find((k) => D.bases[k].type === "Focus"),
);
const shield = K.itemFor(
  Object.keys(D.bases).find((k) => D.bases[k].type === "Shield"),
);
for (const [left, right, key] of [
  [K.itemFor("FourBow2"), K.itemFor("FourWand1"), "wand"],
  [K.itemFor("FourStaff3"), focus, "focus"],
  [K.itemFor("FourTwoHandMace2"), shield, "giant"],
  [K.itemFor("Talisman2"), K.itemFor("FourSceptre1"), "sceptre"],
]) {
  assert(K.handIssue(left, right));
  assert.equal(K.handIssue(left, right, [K.unlocks[key]]), "");
}
assert.equal(K.activeSlot(K.blank(), "Ring 3", []), false);
assert.equal(K.activeSlot(K.blank(), "Ring 3", [K.unlocks.ring]), true);
assert.equal(K.cap(K.itemFor("Astramentis", true), 1), 0);
assert(K.handIssue(K.itemFor("FourBow2"), K.itemFor("FourOneHandSword2")));
assert.equal(K.handIssue(K.itemFor("FourBow2"), K.itemFor("FourQuiver1")), "");
assert.equal(K.sanitize({ gear: { Helmet: earlyBow } }).gear.Helmet, undefined);
assert.equal(
  K.sanitize({ skills: [{ id: "__proto__" }, { id: "toString" }] }).skills
    .length,
  0,
);
assert.deepEqual(K.ranges("(0.1-1.3) / (-7--1)"), [
  [0.1, 1.3, 10],
  [-7, -1, 1],
]);
assert.equal(K.roll("(0.1-1.3) / (-7--1)", [0.46, -11]), "0.5 / -7");
assert(
  Object.keys(D.bases).length > 1500 && Object.keys(D.uniques).length > 450,
);
assert(Object.keys(D.gems).length > 1000 && Object.keys(D.mods).length > 4000);
(async () => {
  await BuildImport.load();
  const magicBow = BuildImport.itemFromText(
    "Редкость: Волшебный\nКороткий лук\n9% повышение скорости атаки",
  );
  assert.equal(magicBow.rarity, "magic");
  assert.equal(magicBow.mods[0].id, speed);
  const item = BuildImport.itemFromText(K.rawItem(withSpeed));
  assert.deepEqual(
    item.mods.map((x) => x.values),
    withSpeed.mods.map((x) => x.values),
  );
  assert(!item.unknown);
  for (const [id, { choices }] of Object.entries(D.bases)) {
    if (!choices) continue;
    const amulet = K.itemFor(id);
    for (const [choice, [en]] of choices.entries()) {
      amulet.choice = choice;
      amulet.implicit = [15];
      const text = K.rawItem(amulet);
      assert.equal(text.match(/Grants Skill:/g).length, 1);
      assert(text.endsWith("Level 15 " + en));
      const parsed = BuildImport.itemFromText(text);
      assert.equal(parsed.choice, choice);
      assert.deepEqual(parsed.implicit, [15]);
      assert(!parsed.unknown);
    }
  }
  const unknown = BuildImport.itemFromText(
    K.rawItem(withSpeed) + "\n<iframe onload=alert()>",
  );
  assert(unknown.unknown.length);
  for (const [id, b] of Object.entries(D.bases)) {
    assert(D.pools[b.page]?.length, id);
    assert(b.icon >= 0, id);
  }
  const run = await require("./assets/pob-engine.js")();
  const tree = { hero: 2, asc: "", ids: [], attrs: {} };
  const sample = K.sanitize({ ...K.starter(2), quests: false });
  const initial = run(K.request(sample, tree)).stats.Spirit;
  for (const questSpirit of [0, 30, 40, 60, 70, 100, 50, -1, 130]) {
    const kit = K.sanitize({ ...sample, questSpirit });
    const valid = [30, 40, 60, 70, 100].includes(questSpirit);
    const before = structuredClone(kit.config);
    const result = run(K.request(kit, tree));
    // PoB reports 1 as the minimum even on a character with no spirit sources.
    assert.equal(result.stats.Spirit, valid ? questSpirit : initial);
    assert.deepEqual(kit.config, before);
    assert(!K.sanitize({ ...kit, quests: true }).questSpirit);
  }
  for (const hero of Object.keys(K.examples)) {
    const p = K.starter(hero);
    const out = run(K.request(p, { ...tree, hero }));
    assert(!out.disabled && out.stats.CombinedDPS > 0, hero);
    assert.deepEqual(out.warnings, [], hero);
  }
  const witch = K.starter(1);
  const granted = K.starter(1);
  granted.level = 75;
  granted.skills.unshift(K.skill("AscendancySummonInfernalHound"));
  const infernalist = {
    hero: 1,
    asc: "Witch1",
    ids: ["39470", "17754"],
    attrs: {},
  };
  const hound = run(K.request(granted, infernalist));
  assert(hound.grants.some((g) => g.node === 17754 && g.kind === "tree"));
  assert(hound.minion.CombinedDPS > 0);
  const missing = run(K.request(granted, { ...infernalist, ids: [] }));
  assert(missing.missingMain && missing.disabled);
  assert.equal(missing.stats.CombinedDPS, 0);
  assert.equal(
    run(K.request(granted, infernalist)).minion.CombinedDPS,
    hound.minion.CombinedDPS,
  );
  granted.skills = [K.skill("Chaosbolt", 11)];
  const wand = run(K.request(granted, infernalist));
  granted.skills[0].supports.push({ id: "RapidCastingSupport", enabled: true });
  assert(
    run(K.request(granted, infernalist)).stats.CombinedDPS >
      wand.stats.CombinedDPS,
  );
  delete granted.gear["Weapon 1"];
  assert(run(K.request(granted, infernalist)).missingMain);
  const attributes = (choice) =>
    run(
      K.request(witch, {
        ...tree,
        hero: 1,
        ids: ["4739", "22419"],
        attrs: { 22419: choice },
      }),
    ).stats;
  assert.equal(attributes(2).Int, 37);
  assert.equal(attributes(0).Str, 18);
  assert.equal(attributes(1).Dex, 18);
  assert.equal(attributes(2).Str, 13);
  assert.equal(
    run(K.request(witch, { ...tree, hero: 1, ids: ["4739", "22419"] })).stats
      .Int,
    32,
  );
  const p = K.starter(2);
  const first = run(K.request(p, tree));
  const body = structuredClone(p);
  const armour = body.gear["Body Armour"];
  armour.runes = [
    by(armour, (m) => m.source === "socketable" && m.english === "Body Rune"),
  ];
  assert.equal(run(K.request(body, tree)).stats.Life, first.stats.Life + 60);
  p.skills[0].supports.push({ id: "RapidAttacksSupport", enabled: true });
  const fast = run(K.request(p, tree));
  assert.deepEqual(fast.linked, [true, true]);
  assert(fast.stats.CombinedDPS > first.stats.CombinedDPS);
  p.skills[0].supports[1].enabled = false;
  assert.equal(
    run(K.request(p, tree)).stats.CombinedDPS,
    first.stats.CombinedDPS,
  );
  p.skills[0].include = true;
  p.skills[1].include = true;
  assert(run(K.request(p, tree)).stats.FullDPS > first.stats.CombinedDPS);
  const reference = {
    hero: 2,
    asc: "Ranger1",
    ids: [],
    level: 85,
    attrs: {},
    gear: [
      {
        slot: "Weapon 1",
        text: "Rarity: RARE\nTwisted String\nDualstring Bow\nItem Level: 82\nQuality: 20\nImplicits: 1\nBow Attacks have +50% Surpassing chance to fire an additional Projectile\n100% increased Physical Damage\nAdds 11 to 24 Physical Damage\n20% increased Attack Speed",
      },
    ],
    skills: [
      {
        links: [
          { id: "Metadata/Items/Gems/SkillGemLightningArrow", level: 18 },
        ],
      },
    ],
    main: 1,
    quests: true,
    config: { enemyIsBoss: "None", resistancePenalty: -60 },
  };
  assert(Math.abs(run(reference).stats.CombinedDPS - 245.2970743125) < 1e-7);
  console.log(
    "Eligibility, 9 currencies, clipboard, all classes, supports and native PoB2 reference OK",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
