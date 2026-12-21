// Check each step separately. An eventual connection to the class start
// doesn't mean a player can allocate the nodes in the suggested order.
const assert = require("node:assert/strict");
const fs = require("node:fs");
global.window = global;
for (const file of [
  "build-model",
  "build-data",
  "build-presets",
  "build-level",
])
  require("./assets/" + file + ".js");
const tree = JSON.parse(
  fs
    .readFileSync(__dirname + "/assets/tree.js", "utf8")
    .replace(/^const DATA=/, "")
    .replace(/;\s*$/, ""),
);
Object.assign(global, { nodes: tree.nodes, classes: tree.classes });
const K = BuildKit,
  L = BuildLevel;
const links = Object.fromEntries(
  Object.keys(nodes).map((id) => [id, new Set()]),
);
for (const [id, n] of Object.entries(nodes))
  for (const to of n.out || []) {
    links[id].add(String(to));
    links[to]?.add(id);
  }
const heroStarts = new Map();
const ascStarts = new Map();
for (const [id, n] of Object.entries(nodes)) {
  for (const hero of n.classStartIndex || []) heroStarts.set(String(hero), id);
  if (n.isAscendancyStart) ascStarts.set(n.ascendancyName, id);
}
assert.equal(L.settings({ level: "101" }), null);
for (const level of ["", 0, 1.5, NaN, Infinity, undefined])
  assert.equal(L.settings({ level }), null);
assert.deepEqual(
  L.settings({ level: 10, bonus: 23, ascend: 9, guide: "bad id" }),
  { level: 10 },
);
assert.deepEqual(L.settings({ level: "1", bonus: "0", ascend: "0" }), {
  level: 1,
  bonus: 0,
  ascend: 0,
});
assert.deepEqual(L.budget({ level: 1 }), {
  level: 1,
  bonus: 0,
  passive: 0,
  ascend: 0,
});
assert.deepEqual(L.budget({ level: 100 }), {
  level: 100,
  bonus: 24,
  passive: 123,
  ascend: 8,
});

function connected(route) {
  const {
    build: b,
    passive,
    ascIds,
    cap,
    points,
    extra,
    reserve,
    later,
  } = route;
  const branch = b.asc === "Witch3b" ? "Witch3" : b.asc;
  const seen = new Set([heroStarts.get(b.hero)]);
  if (branch) seen.add(ascStarts.get(branch));
  const choice = new Set();
  let spent = 0,
    trials = 0,
    granted = 0;
  for (const id of b.ids) {
    const n = nodes[id];
    assert(
      n &&
        !seen.has(id) &&
        !n.isMastery &&
        !n.classStartIndex &&
        !n.isAscendancyStart,
      id,
    );
    assert(!n.ascendancyName || n.ascendancyName === branch, id);
    assert(
      [...links[id]].some(
        (k) => seen.has(k) && !!nodes[k].ascendancyName === !!n.ascendancyName,
      ),
      "Unreachable " + id,
    );
    if (n.unlockConstraint) {
      const gate = n.unlockConstraint;
      assert(!gate.ascendancy || gate.ascendancy === b.asc);
      assert(gate.nodes.some((k) => seen.has(String(k))));
    }
    if (n.multipleChoiceParent) {
      assert(!choice.has(n.multipleChoiceParent));
      choice.add(n.multipleChoiceParent);
    }
    if (n.isGenericAttribute) assert([0, 1, 2].includes(b.attrs[id]), id);
    if (!n.isFree) n.ascendancyName ? trials++ : spent++;
    granted += n.grantedPassivePoints || 0;
    seen.add(id);
  }
  assert.equal(extra, granted);
  assert.equal(trials, cap.ascend);
  assert.equal(points, cap.level - 1 + cap.bonus + granted);
  assert.equal(spent + reserve, points);
  assert(reserve >= 0 && reserve <= later.length);
  assert(later.every((id) => !seen.has(id)));
  assert.equal(passive.length + ascIds.length, b.ids.length);
  assert.equal(!!b.asc, !!cap.ascend);
}

function checkBowMonk(row, b, level) {
  const chayula = row.id === "chayula-ice-shot";
  const p = b.loadout;
  assert.equal(b.hero, "10");
  assert.equal(b.asc, level < 22 ? "" : chayula ? "Monk3" : "Monk1");
  assert.equal(K.base(p.gear["Weapon 1"]).type, "Bow");
  assert.equal(K.base(p.gear["Weapon 2"]).type, "Quiver");
  const main = p.skills[p.main];
  assert.equal(main.id, level < 15 ? "LightningArrow" : "IceShot");
  const links = main.supports.map((s) => s.id);
  for (const skill of p.skills) {
    const families = skill.supports.map((s) => K.gem(s.id).family);
    assert.equal(new Set(families).size, families.length, skill.id);
  }
  if (level >= 15) {
    assert(links.length >= 2);
    assert(!links.includes("AddedLightningDamageSupport"));
    for (const id of ["Barrage", "HeraldOfIce"])
      assert(
        p.skills.some((g) => g.id === id),
        id,
      );
  }
  if (level >= 41) assert(p.skills.some((g) => g.id === "TornadoShot"));
  if (level >= 65) assert.match(p.gear.Helmet.base, /^FourHelmetInt/);
  if (level >= 77) assert.equal(p.gear["Weapon 1"].base, "FourBow8Endgame");
  if (chayula && level >= 22) {
    assert(links.includes("EmbitterSupport"));
    assert(p.skills.some((g) => g.id === "Snipe"));
    assert.equal(K.purpleFlames(p, b), 3);
    if (level === 22 || level === 90) {
      const before = L.adapt(row, { level, ascend: 0 }).build;
      assert(!before.loadout.skills.some((g) => g.id === "IntoTheBreach"));
      assert.equal(K.purpleFlames(before.loadout, before), null);
    }
  } else assert.equal(K.purpleFlames(p, b), null);
  if (!chayula) {
    assert.equal(links.includes("GarukhansResolveSupport"), level >= 96);
    if (level >= 96) {
      assert(links.includes("RakiatasFlowSupport"));
      assert.equal(p.gear["Weapon 2"].unique, "Cadiros_Gambit");
    }
  }
}

async function check() {
  const all = process.argv.includes("--full");
  const run =
    all || process.argv.includes("--pob")
      ? await require("./assets/pob-engine.js")()
      : null;
  let count = 0,
    calculated = 0;
  for (const raw of BUILD_GUIDES) {
    const row = {
      ...raw,
      build: { ...raw.build, loadout: K.sanitize(raw.build.loadout) },
    };
    const original = JSON.stringify(row);
    assert.equal(L.adapt(row, null), row);
    let previous;
    for (let level = 1; level <= 100; level++) {
      try {
        const { build: b, progress: p } = L.adapt(row, { level });
        connected(p);
        if (["chayula-ice-shot", "martial-ice-shot"].includes(row.id))
          checkBowMonk(row, b, level);
        assert.equal(b.progression.level, level);
        assert.equal(b.progression.guide, row.id);
        assert.deepEqual(
          b.ids.map((id) => p.levels[id]),
          b.ids.map((id) => p.levels[id]).sort((a, b) => a - b),
        );
        assert(b.ids.every((id) => p.levels[id] <= level));
        if (previous) {
          assert.deepEqual(
            b.ids.slice(0, previous.build.ids.length),
            previous.build.ids,
            "Timeline changed",
          );
          for (const branch of ["passive", "ascIds"])
            assert.deepEqual(
              p[branch].slice(0, previous[branch].length),
              previous[branch],
              "Respec " + branch,
            );
        }
        previous = p;
        if (p.endgame) assert(row.build.ids.every((id) => b.ids.includes(id)));
        if (level === 100) assert(p.endgame && !p.reserve);
        const kit = b.loadout;
        assert.equal(kit.level, level);
        assert(kit.gear["Weapon 1"]);
        const main = kit.skills[kit.main];
        assert(main?.enabled);
        if (row.steps && !p.endgame) {
          const step = L.stepAt(row, level);
          const withoutBooks = L.adapt(row, { level, bonus: 0 }).build.loadout;
          assert.deepEqual(
            withoutBooks.skills.map((g) => g.id),
            step.skills,
            "Missing a skill without campaign points",
          );
          assert.deepEqual(
            kit.skills.map((g) => g.id),
            step.skills,
          );
          assert.equal(main.id, step.skills[0]);
          for (const [slot, changes] of Object.entries(row.swaps || {})) {
            const swap = changes.find(
              ([start, stop]) => level >= start && level < stop,
            );
            if (swap) {
              assert.equal(kit.gear[slot]?.unique, swap[2], slot);
              assert.equal(withoutBooks.gear[slot]?.unique, swap[2], slot);
            }
          }
          if (row.id === "gas-arrow") {
            assert.equal(main.id, level < 50 ? "LightningArrow" : "GasArrow");
            if (level >= 50) assert.equal(main.set, 3);
          }
          if (row.id === "wild-pack" && level === 22) {
            const beforeTrial = L.adapt(row, { level, ascend: 0 }).build
              .loadout;
            assert(!beforeTrial.skills.some((s) => s.id === "WildProtector"));
            assert.equal(
              beforeTrial.skills[beforeTrial.main].id,
              "LightningSpear",
            );
          }
        }
        if (level >= L.unlock(row))
          assert.equal(
            main.id,
            row.build.loadout.skills[row.build.loadout.main].id,
          );
        for (const [slot, item] of Object.entries(kit.gear)) {
          assert(K.activeSlot(kit, slot, b.ids), slot);
          assert(
            (K.info(item).level || K.base(item).level || 1) <= level,
            slot,
          );
          if (p.endgame) continue;
          const test = { ...item, mods: [] };
          for (const m of item.mods) {
            assert.equal(K.reason(test, m.id), "", slot);
            test.mods.push(m);
          }
        }
        count++;
        if ([1, 23, 56, 75, 95, 100].includes(level)) {
          for (const bonus of [0, 10, 24])
            for (const ascend of [0, 2, 4, 6, 8])
              connected(L.route(row, { level, bonus, ascend }));
        }
        const checkpoint =
          row.steps &&
          !p.endgame &&
          (L.stepAt(row, level).level === level ||
            [4, 10, 20, 32, 38, 54, 55, 66, 75].includes(level));
        if (run && (all || checkpoint || [1, 35, 65, 90].includes(level))) {
          const r = run(K.request(kit, b));
          assert(
            !r.disabled &&
              !r.missingMain &&
              (r.minion || r.stats).CombinedDPS > 0,
          );
          assert.equal(r.linked.length, main.supports.length);
          assert(r.linked.every(Boolean));
          assert(r.warnings.every((w) => w.startsWith("mod:")));
          for (const stat of ["Str", "Dex", "Int"])
            assert(r.stats[stat] >= (r.stats["Req" + stat] || 0), stat);
          for (const stat of ["Mana", "Life", "Spirit"])
            assert(r.stats[stat + "Unreserved"] >= 0, stat);
          if (checkpoint) {
            for (const [i, gem] of kit.skills.entries()) {
              if (i === kit.main) continue;
              const secondary = run(K.request({ ...kit, main: i }, b));
              assert(
                !secondary.disabled &&
                  !secondary.missingMain &&
                  !secondary.reason,
                gem.id,
              );
              assert.equal(
                secondary.linked.length,
                gem.supports.length,
                gem.id,
              );
              assert(secondary.linked.every(Boolean), gem.id);
            }
          }
          calculated++;
        }
      } catch (error) {
        console.error(row.id, level, error.message.slice(0, 160));
        throw error;
      }
    }
    assert.equal(JSON.stringify(row), original);
  }
  console.log(
    "Verified",
    count,
    "level plans for",
    BUILD_GUIDES.length,
    "guides and",
    calculated,
    "PoB calculations",
  );
}
check().catch((err) => {
  console.error(err.stack.slice(0, 700));
  process.exitCode = 1;
});
