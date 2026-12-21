// The gallery contains playable snapshots. Exercise the same Lua/PoB model as
// the browser and make sure catalog updates cannot silently drop any gear.
const assert = require("node:assert/strict");
const fs = require("node:fs");
global.window = global;
for (const file of ["build-model", "build-data", "build-presets"])
  require("./assets/" + file + ".js");

const tree = JSON.parse(
  fs
    .readFileSync(__dirname + "/assets/tree.js", "utf8")
    .replace(/^const DATA=/, "")
    .replace(/;\s*$/, ""),
);
const K = BuildKit;
const classes = new Map(
  Object.keys(tree.classes).map((hero) => [hero, new Set()]),
);
const ids = new Set();
const slots = [
  "Weapon 1",
  "Helmet",
  "Body Armour",
  "Boots",
  "Gloves",
  "Amulet",
  "Ring 1",
  "Ring 2",
  "Belt",
];
function collections() {
  const catalog = new Map(BUILD_GUIDES.map((row) => [row.id, row]));
  for (const name of ["acts", "endgame"]) {
    const picks = BUILD_GUIDES.filter((r) => r[name]).sort(
      (a, b) => a[name].order - b[name].order,
    );
    assert.deepEqual(
      new Set(picks.map((row) => row.build.hero)),
      new Set(classes.keys()),
      name,
    );
    picks.forEach((row, index) => {
      const meta = row[name];
      assert.equal(meta.order, index + 1, row.id);
      assert(meta.summary, row.id);
      const link = meta.next || meta.from;
      if (link) {
        const related = catalog.get(link);
        assert(related?.[name === "acts" ? "endgame" : "acts"], link);
        assert.equal(related.build.hero, row.build.hero, link);
      }
      if (name === "acts") {
        assert(row.steps?.length > 1, row.id);
        if (meta.prepared) assert(row.swaps, row.id);
      } else {
        assert(["maps", "boss", "both"].includes(meta.role), row.id);
        if (meta.skill || meta.percent) {
          assert(meta.percent > 0 && meta.percent <= 100);
          assert(
            row.build.loadout.skills.some((s) => s.id === meta.skill),
            row.id,
          );
        }
      }
    });
  }
  for (const row of BUILD_GUIDES.filter((r) => r.steps)) {
    assert.equal(row.steps[0].level, 1, row.id);
    for (const [skill, supports] of Object.entries(row.levelSupports || {})) {
      assert(
        row.steps.some((s) => s.skills.includes(skill)),
        skill,
      );
      for (const id of supports) {
        assert.equal(K.gem(id)?.type, "Support", id);
        assert(K.gem(id).tier, id);
      }
    }
    let previous = 0;
    for (const { level, tip, skills } of row.steps) {
      assert(
        Number.isInteger(level) &&
          level > previous &&
          level < row.build.loadout.level,
        row.id,
      );
      assert(tip && skills.length && skills.every((id) => K.gem(id)), row.id);
      assert.equal(new Set(skills).size, skills.length);
      previous = level;
    }
  }
}
function checkFlames(run, build, plan, damage) {
  const dps = (stacks, enabled = true) => {
    const p = structuredClone(plan);
    p.config.purpleFlameStacks = stacks;
    p.skills.find((s) => s.id === "IntoTheBreach").enabled = enabled;
    return run(K.request(K.sanitize(p), build)).stats.CombinedDPS;
  };
  assert.equal(plan.config.purpleFlameStacks, 3);
  const baseline = dps(0);
  const full = dps(10);
  assert(baseline < damage && damage < full);
  assert.equal(dps(30), full);
  assert.equal(dps(3, false), baseline);
  assert.equal(dps(undefined), baseline);
  // Reuse of the Lua spec must not leak the previous variant or lose stacks.
  assert.equal(dps(3), damage);
}
async function validate() {
  collections();
  const run = await require("./assets/pob-engine.js")();
  for (const row of BUILD_GUIDES) {
    try {
      assert.match(row.id, /^[a-z][a-z0-9-]+$/);
      assert(!ids.has(row.id));
      ids.add(row.id);
      for (const field of ["title", "play", "focus", "style", "element"])
        assert(row[field].length > 0);
      assert(row.refs.length);
      for (const [label, url] of row.refs) {
        assert(label && new URL(url).protocol === "https:");
      }
      const b = row.build,
        raw = b.loadout,
        p = K.sanitize(raw);
      assert(tree.classes[b.hero].asc[b.asc]);
      assert(b.ids.length >= 60 && b.ids.length <= 150);
      assert.equal(new Set(b.ids).size, b.ids.length);
      for (const id of b.ids) {
        const n = tree.nodes[id];
        assert(n);
        if (n.isGenericAttribute) assert([0, 1, 2].includes(b.attrs[id]));
      }
      assert.equal(Object.keys(p.gear).length, Object.keys(raw.gear).length);
      for (const key of slots) assert(p.gear[key], key);
      for (const [key, x] of Object.entries(p.gear)) {
        const src = raw.gear[key];
        assert(K.activeSlot(p, key, b.ids), key);
        assert(!x.unknown);
        assert.equal(x.unique, src.unique);
        assert((K.info(x).level || K.base(x).level || 1) <= p.level, key);
        assert.equal(x.runes.length, src.runes?.length || 0);
        assert.equal(x.mods.length, src.mods?.length || 0);
        const test = { ...x, corrupt: false, mods: [] };
        for (const m of x.mods) {
          assert.equal(
            K.reason(test, m.id, { special: true }),
            "",
            key + " " + m.id,
          );
          test.mods.push(m);
        }
      }
      assert.equal(raw.skills.length, p.skills.length);
      assert(p.skills.length >= 3 && p.skills[p.main].supports.length >= 2);
      p.skills.forEach((g, i) => {
        assert.equal(raw.skills[i].id, g.id);
        assert.equal(g.supports.length, raw.skills[i].supports?.length || 0);
      });
      classes.get(b.hero).add(p.skills[p.main].id);
      const r = run(K.request(p, b));
      assert(!r.disabled && !r.missingMain);
      assert.equal(p.config.resistancePenalty, -60);
      assert.equal(p.config.enemyIsBoss, "None");
      assert(r.stats.Life + (r.stats.EnergyShield || 0) > 1);
      assert.equal(r.linked.length, p.skills[p.main].supports.length);
      assert(r.linked.every(Boolean), JSON.stringify(r.linked));
      const damage = (r.minion || r.stats).CombinedDPS;
      assert(Number.isFinite(damage) && damage > 0);
      if (row.id === "chayula-ice-shot") checkFlames(run, b, p, damage);
      for (const key of ["Str", "Dex", "Int"])
        assert(r.stats[key] >= (r.stats["Req" + key] || 0), key);
      for (const key of ["Life", "Spirit", "Mana"])
        assert(r.stats[key + "Unreserved"] >= 0, key);
      for (const key of ["Fire", "Cold", "Lightning"])
        assert(r.stats[key + "Resist"] >= 75, key);
      // PoB documents unsupported individual item lines with "mod:". A missing
      // skill grant, passive node or equipment slot is never acceptable.
      assert.deepEqual(
        r.warnings.filter((x) => !x.startsWith("mod:")),
        [],
      );
      if (process.argv.includes("--all-skills")) {
        for (const [i, g] of p.skills.entries()) {
          if (i === p.main) continue;
          const result = run(K.request({ ...p, main: i }, b));
          assert(
            !result.disabled && !result.missingMain && !result.reason,
            g.id + " " + (result.reason || "missing"),
          );
          assert.equal(result.linked.length, g.supports.length, g.id);
          assert(
            result.linked.every(Boolean),
            g.id + " " + JSON.stringify(result.linked),
          );
        }
      }
      console.log(
        "OK",
        row.id,
        b.ids.length,
        "nodes,",
        Math.round(damage),
        "DPS",
      );
    } catch (error) {
      console.error("Preset failed:", row.id, error.message.slice(0, 180));
      process.exitCode = 1;
    }
  }
  for (const [hero, skills] of classes) {
    assert(skills.size >= 4, "Missing loadouts for " + hero);
    const levels = BUILD_GUIDES.filter((row) => row.build.hero === hero).map(
      (row) => row.build.loadout.level,
    );
    assert(
      Math.min(...levels) <= 82 && Math.max(...levels) > 82,
      "Missing progression stage for " + hero,
    );
  }
  console.log(ids.size, "presets across", classes.size, "classes");
}
validate().catch((err) => {
  console.error(err.stack.slice(0, 520));
  process.exitCode = 1;
});
