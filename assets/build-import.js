// Parse structured equipment locally. The original clipboard/XML is never saved.
(() => {
  const K = window.BuildKit;
  let loading, bases, gems, uniqueNames;
  async function load() {
    if (!K.db()) {
      loading ??= new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "assets/build-data.js";
        script.onload = () =>
          K.db() ? resolve() : reject(Error("Нет данных каталога."));
        script.onerror = () => {
          loading = null;
          reject(Error("Не удалось загрузить каталог предметов."));
        };
        document.head.append(script);
      });
      await loading;
    }
    if (!bases) {
      const index = (table) =>
        Object.entries(table)
          .flatMap(([id, row]) =>
            [row.ru, row.en].map((name) => [K.normal(name), id]),
          )
          .sort((a, b) => b[0].length - a[0].length);
      bases = index(K.db().bases);
      uniqueNames = index(K.db().uniques);
      gems = new Map();
      for (const [id, g] of Object.entries(K.db().gems).sort(
        (a, b) => (a[1].tier || 0) - (b[1].tier || 0),
      ))
        for (const name of [g.ru, g.en, g.game, g.effect, id])
          gems.set(K.normal(name), id);
    }
  }
  function gemId(...names) {
    for (const name of names) {
      const id = gems.get(
        K.normal(
          String(name || "")
            .split("/")
            .pop(),
        ),
      );
      if (id) return id;
    }
  }
  const numeric = /-?\d+(?:\.\d+)?/g;
  function simple(s) {
    return K.normal(s)
      .replace(/\((?:-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, "$1")
      .replace(numeric, "#")
      .replace(/[ +%.,']/g, "");
  }
  // Match a whole stat line and check each number lies in the tier's interval.
  function match(template, line) {
    if (!template || simple(template) !== simple(line)) return null;
    const ranges = K.ranges(template),
      numbers = line.match(numeric)?.map(Number) || [];
    let i = 0;
    const layout = template.replace(
      /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g,
      (v) => (v.startsWith("(") ? "@" : "!"),
    );
    const values = [];
    for (const token of layout.match(/[@!]/g) || []) {
      const n = numbers[i++];
      if (token === "!") continue;
      const [a, b] = ranges[values.length] || [];
      if (n == null || n < Math.min(a, b) || n > Math.max(a, b)) return null;
      values.push(n);
    }
    if (
      values.length !== ranges.length ||
      simple(K.roll(template, values)) !== simple(line)
    )
      return null;
    const real = K.roll(template, values).match(numeric)?.map(Number) || [];
    if (
      real.length !== numbers.length ||
      !real.every((n, i) => n === numbers[i])
    )
      return null;
    return values;
  }
  function itemFromText(text) {
    if (typeof text !== "string" || text.length > 20000)
      throw Error("Вставьте описание одного предмета до 20 тысяч символов.");
    const rows = text
      .replace(/\r/g, "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const pos = rows.findIndex((l) => /^(?:Rarity|Редкость)\s*:/i.test(l));
    const header = rows
      .slice(pos + 1, pos + 4)
      .join(" ")
      .split("---")[0]
      .trim();
    const name = K.normal(header),
      metadata = rows
        .find((l) => /^Base Type Id:/i.test(l))
        ?.split("/")
        .pop();
    const unique = uniqueNames.find(([n]) =>
      rows.slice(pos + 1, pos + 3).some((l) => K.normal(l) === n),
    )?.[1];
    const id = unique
      ? K.db().uniques[unique].base
      : K.has(K.db().bases, metadata)
        ? metadata
        : bases.find(([n]) => name === n || name.endsWith(" " + n))?.[1] ||
          bases.find(([n]) => name.includes(n))?.[1];
    if (!id)
      throw Error(
        "База не найдена. Скопируйте предмет целиком, вместе с названием.",
      );
    const ilvl = Number(
      text.match(/(?:item level|уровень предмета)\s*:\s*(\d+)/i)?.[1],
    );
    const item = K.itemFor(unique || id, !!unique);
    if (ilvl) item.ilvl = K.int(ilvl, 1, 100);
    const choices = K.base(item).choices;
    if (choices && !unique) {
      const granted = rows.filter((s) =>
        /(?:Grants Skill|Дарует умение):/i.test(s),
      );
      item.choice = choices.findIndex((names) =>
        names.some((n) =>
          granted.some((s) =>
            K.normal(s)
              .replace(/\s*\((?:implicit|собственное|неявное)\)$/, "")
              .endsWith(" " + K.normal(n)),
          ),
        ),
      );
      item.implicit = K.clampValues(K.info(item).implicit);
    }
    const def = K.info(item),
      b = K.base(item);
    item.quality = b.quality
      ? K.int(
          text.match(/(?:Quality|Качество)[^:\n]*:\s*\+?(\d+)/i)?.[1],
          0,
          30,
        )
      : 0;
    const rarity = K.normal(rows[pos]?.split(":").pop());
    if (rows.some((l) => /^(?:Unidentified|Неопознано)$/i.test(l)))
      throw Error("Сначала опознайте предмет.");
    if (!unique && /unique|уникальн/.test(rarity))
      throw Error("Этого уникального предмета нет в каталоге.");
    if (!unique) {
      if (/magic|волшебн|магическ/.test(rarity)) item.rarity = "magic";
      if (/normal|обычн/.test(rarity)) item.rarity = "normal";
    }
    if (rows.some((l) => /^(Corrupted|Mirrored|Осквернено|Отражено)$/i.test(l)))
      item.corrupt = true;
    let start = rows.findIndex((l) => /^Implicits:/i.test(l)),
      implicitCount = start < 0 ? 0 : Number(rows[start].match(/\d+/)?.[0]);
    const pob = start >= 0;
    if (!pob)
      start = rows.findIndex((l) =>
        /^(item level|уровень предмета)\s*:/i.test(l),
      );
    if (start < 0) start = pos + (/rare|редк|уник|unique/.test(rarity) ? 2 : 1);
    const lines = [];
    let locked = false;
    for (const raw of rows.slice(start + 1, start + 101)) {
      if (/^\{ /.test(raw)) {
        locked = /fractured|расколот|разломан/i.test(raw);
        continue;
      }
      const rune = /\{rune\}|\((?:rune|руна|soul core|ядро души)\)/i.test(raw);
      const implicit =
        implicitCount-- > 0 ||
        /\((?:implicit|собственное|неявное)\)/i.test(raw);
      const frac = raw.match(/\{range:([\d.]+)\}/)?.[1];
      let s = raw
        .replace(/\{[^}]*\}/g, "")
        .replace(
          /\s*\((?:implicit|rune|fractured|собственное|неявное|руна|расколотое|разломанное|crafted|soul core|ядро души)\)/gi,
          "",
        )
        .trim();
      if (
        !s ||
        /^-+$|^(Corrupted|Mirrored|Осквернено|Отражено|Unidentified|Неопознано)$|^(?:Note|Примечание|Item Level|Уровень предмета|Quality|Качество|Sockets|Гнёзда|LevelReq|Base Type Id|Requires|Требуется|Rarity|Редкость|Rune|Потребление|Spirit|Дух|Armour|Броня|Evasion Rating|Energy Shield):/i.test(
          s,
        )
      )
        continue;
      if (frac !== undefined)
        s = K.roll(
          s,
          K.ranges(s).map(
            ([a, b, m]) => Math.round((a + (b - a) * Number(frac)) * m) / m,
          ),
        );
      else s = s.replace(/(\d)\(-?\d+(?:\.\d+)?[-—–]-?\d+(?:\.\d+)?\)/g, "$1");
      lines.push({
        s: K.roll(s),
        implicit,
        rune,
        locked:
          locked ||
          /\{fractured\}|\((?:fractured|расколотое|разломанное)\)/i.test(raw),
      });
      locked = false;
    }
    const known = new Set(),
      unknown = [];
    function applyFixed(field) {
      const en = (def[field] || "").split("\n"),
        ru = (def[field + "Ru"] || "").split("\n");
      let offset = 0;
      en.forEach((tpl, i) => {
        if (!tpl) return;
        for (let j = 0; j < lines.length; j++) {
          if (known.has(j) || lines[j].rune) continue;
          let vals = match(tpl, lines[j].s) || match(ru[i], lines[j].s);
          if (!vals && /^Grants Skill: Level/.test(tpl) && ru[i]) {
            const n = lines[j].s.match(/(?:уровня|уровень) (\d+)/i)?.[1];
            if (
              n &&
              K.normal(lines[j].s).includes(K.normal(ru[i].split(":").pop()))
            )
              vals = [+n];
          }
          if (!vals) continue;
          if (vals.length === K.ranges(tpl).length)
            item[field].splice(offset, vals.length, ...vals);
          known.add(j);
          break;
        }
        offset += K.ranges(tpl).length;
      });
    }
    applyFixed("implicit");
    if (unique) applyFixed("explicit");
    const pool = K.pool(item)
      .map((id) => ({ id, m: K.affix(id) }))
      .sort(
        (a, b) =>
          Number(!!a.m.source) - Number(!!b.m.source) ||
          b.m.en.split("\n").length - a.m.en.split("\n").length,
      );
    for (let i = 0; i < lines.length; i++) {
      if (known.has(i)) continue;
      const l = lines[i];
      if (unique && !l.rune) {
        if (/[0-9]/.test(l.s)) unknown.push(l.s.slice(0, 250));
        continue;
      }
      let found;
      for (const { id, m } of pool) {
        if (
          l.rune
            ? m.source !== "socketable"
            : ![1, 2].includes(m.side) || m.lvl > item.ilvl
        )
          continue;
        if (
          !l.rune &&
          item.mods.some((v) => K.same(m.families, K.affix(v.id).families))
        )
          continue;
        for (const tpl of [m.en, m.ru]) {
          const n = tpl.split("\n").length;
          const vals = match(
            tpl,
            lines
              .slice(i, i + n)
              .map((row) => row.s)
              .join("\n"),
          );
          if (vals && vals.length === K.ranges(m.en).length) {
            found = { id, values: vals, locked: l.locked };
            i += n - 1;
            break;
          }
        }
        if (found) break;
      }
      if (found) {
        if (l.rune) item.runes.push(found.id);
        else item.mods.push(found);
      } else unknown.push(l.s.slice(0, 250));
    }
    if (unknown.length) item.unknown = unknown.slice(0, 12);
    return item;
  }
  function extractPoB(doc) {
    const group = doc.querySelector("Skills"),
      items = doc.querySelector("Items"),
      cfg = doc.querySelector("Config");
    if (!group && !items) return;
    const at = (node, key) => node?.getAttribute(key);
    const selected = (root, key) =>
      [...(root?.querySelectorAll(key) || [])].find(
        (n) => at(n, "id") === at(root, "active" + key),
      ) ||
      root?.querySelector(key) ||
      root;
    const equipped = selected(items, "ItemSet");
    const itemTexts = new Map(
      [...(items?.querySelectorAll("Item") || [])].map((n) => [
        at(n, "id"),
        n.firstChild?.nodeValue || n.textContent,
      ]),
    );
    const gear = [];
    for (const slot of equipped?.querySelectorAll("Slot") || []) {
      const id = at(slot, "itemId"),
        name = at(slot, "name");
      if (itemTexts.has(id) && name)
        gear.push({
          slot: name,
          text: itemTexts.get(id),
          active: at(slot, "active") === "true",
        });
    }
    const tree = doc.querySelector("Tree"),
      spec =
        tree?.querySelectorAll("Spec")[Number(at(tree, "activeSpec") || 1) - 1];
    for (const socket of spec?.querySelectorAll("Socket") || []) {
      const id = at(socket, "itemId");
      if (itemTexts.has(id))
        gear.push({
          slot: "Jewel " + at(socket, "nodeId"),
          text: itemTexts.get(id),
        });
    }
    const skills = [
      ...(selected(group, "SkillSet")?.querySelectorAll("Skill") || []),
    ].map((s, i) => ({
      enabled: at(s, "enabled") !== "false",
      grant: /^Tree:/.test(at(s, "source"))
        ? "tree"
        : /^(Item:|Default Attack$)/.test(at(s, "source"))
          ? "item"
          : undefined,
      index: i,
      include: at(s, "includeInFullDPS") === "true",
      count: at(s, "groupCount") || 1,
      active: at(s, "mainActiveSkill") || 1,
      links: [...s.querySelectorAll("Gem")].map((g) => ({
        id: at(g, "gemId"),
        name: at(g, "nameSpec"),
        effect: at(g, "skillId"),
        level: at(g, "level"),
        quality: at(g, "quality"),
        part: at(g, "skillPart"),
        set: at(g.querySelector("StatSetIndex"), "index"),
        enabled: at(g, "enabled") !== "false",
      })),
    }));
    const config = Object.create(null);
    for (const input of selected(cfg, "ConfigSet")?.querySelectorAll("Input") ||
      []) {
      config[at(input, "name")] =
        at(input, "string") ??
        at(input, "number") ??
        at(input, "boolean") === "true";
    }
    return {
      gear,
      skills,
      config,
      weaponSet: Number(
        at(equipped, "useSecondWeaponSet") === "true"
          ? 2
          : at(equipped, "weaponSet") || at(equipped, "useWeaponSet") || 1,
      ),
      main: Number(at(doc.querySelector("Build"), "mainSocketGroup") || 1) - 1,
    };
  }
  const apiSlot = {
    Weapon: "Weapon 1",
    Offhand: "Weapon 2",
    Helm: "Helmet",
    BodyArmour: "Body Armour",
    Ring: "Ring 1",
    Ring2: "Ring 2",
    Ring3: "Ring 3",
    Weapon1: "Weapon 1",
    Offhand1: "Weapon 2",
    Helm1: "Helmet",
    BodyArmour1: "Body Armour",
    Amulet1: "Amulet",
    Ring1: "Ring 1",
    Gloves1: "Gloves",
    Boots1: "Boots",
    Belt1: "Belt",
    Weapon2: "Weapon 1 Swap",
    Offhand2: "Weapon 2 Swap",
    Weapon3: "Weapon 1 Set 3",
    Offhand3: "Weapon 2 Set 3",
  };
  const array = (v) => (Array.isArray(v) ? v : []);
  const untag = (s) =>
    String(s ?? "").replace(/\[(?:[^\]\n]*?\|)?([^\]\n]+)\]/g, "$1");
  const stat = (obj, label) =>
    array(obj?.properties).find((p) => label.test(untag(p?.name)))
      ?.values?.[0]?.[0];
  function modText(m) {
    const s = untag(typeof m === "string" ? m : m?.description);
    return m?.flags?.fractured
      ? s
          .split("\n")
          .map((line) => "{fractured}" + line)
          .join("\n")
      : s;
  }
  function extractJson(c) {
    if (
      !Array.isArray(c.equipment) &&
      !Array.isArray(c.skills) &&
      !Array.isArray(c.jewels)
    )
      return;
    const gear = [],
      skills = [];
    for (const x of [...array(c.equipment), ...array(c.jewels)].slice(0, 60)) {
      if (!x) continue;
      const inv = x.inventoryId || x.inventory_id || x.slot?.id || x.slot;
      const slot =
        inv === "Flask"
          ? x.x > 1
            ? "Charm " + (x.x - 1)
            : "Flask " + (Number(x.x || 0) + 1)
          : apiSlot[inv] || inv;
      const rarity = String(
        x.rarity ||
          ["Normal", "Magic", "Rare", "Unique"][x.frameType] ||
          "Rare",
      );
      const quality = stat(x, /^(?:Quality|Качество)/i) || "0";
      const implicit = array(x.implicitMods)
        .flatMap((m) => modText(m).split("\n"))
        .filter(Boolean);
      gear.push({
        slot,
        jewel: inv === "PassiveJewels" ? x.x : undefined,
        text: [
          "Rarity: " + rarity,
          x.name,
          x.baseType || x.typeLine,
          "Quality: " + quality,
          "Item Level: " + (x.ilvl || x.itemLevel || 82),
          "Implicits: " + implicit.length,
          ...implicit,
          ...array(x.runeMods).map((r) => "{rune}" + modText(r)),
          ...array(x.fracturedMods).map((r) => "{fractured}" + modText(r)),
          ...array(x.explicitMods).map(modText),
          ...array(x.enchantMods).map(modText),
          ...array(x.bondedMods).map(modText),
          x.corrupted ? "Corrupted" : x.duplicated ? "Mirrored" : "",
        ]
          .filter(Boolean)
          .join("\n"),
      });
    }
    function one(g) {
      const raw = array(g?.properties)
        .map((p) => p?.values?.[0]?.[0])
        .join("\n");
      const level =
        raw.match(/(\d+) Levels? from Gem/i)?.[1] ||
        g?.level ||
        String(stat(g, /^(?:Level|Уровень)$/i)).match(/\d+/)?.[0] ||
        1;
      const quality =
        g?.quality ||
        String(stat(g, /^(?:Quality|Качество)/i)).match(/\d+/)?.[0] ||
        0;
      return {
        id: g?.gemSkill || g?.id,
        name: untag(g?.baseType || g?.typeLine || g?.name),
        effect: untag(g?.typeLine),
        level,
        quality,
      };
    }
    for (const s of array(c.skills).slice(0, 16)) {
      if (!s) continue;
      skills.push({
        links: [
          one(s.gem || s),
          ...array(s.supports || s.support_skills || s.socketedItems).map(one),
        ],
      });
    }
    return { gear, skills };
  }
  async function convert(data) {
    const raw = data.equipmentData;
    if (!raw || !(raw.gear.length || raw.skills.length)) return;
    await load();
    const plan = K.blank(),
      missed = [],
      weapons = { 1: {}, 2: {}, 3: {} };
    plan.level = K.int(data.level, 1, 100, 20);
    plan.quests = plan.level >= 65;
    plan.config = {
      ...plan.config,
      resistancePenalty: plan.level >= 65 ? -60 : 0,
      ...raw.config,
    };
    for (const g of raw.skills.slice(0, 16)) {
      const all = g.links.map((l) => ({
        ...l,
        id: gemId(l.id, l.effect, l.name),
      }));
      const active = all.find((l) => l.id && K.gem(l.id).type !== "Support");
      if (!active) {
        if (all.length) missed.push("Умение");
        continue;
      }
      const group = K.skill(active.id, +active.level || 1);
      Object.assign(group, {
        quality: active.quality,
        grant: g.grant,
        part: active.part,
        set: active.set,
        active: g.active,
        count: g.count,
        enabled: g.enabled !== false,
        include: g.include === true,
      });
      for (const link of all)
        if (link !== active) {
          if (
            link.id &&
            K.gem(link.id).type === "Support" &&
            group.supports.length < 5
          )
            group.supports.push({
              id: link.id,
              enabled: link.enabled !== false,
            });
          else missed.push("Камень");
        }
      if (g.index === raw.main) plan.main = plan.skills.length;
      plan.skills.push(group);
    }
    for (const row of raw.gear.slice(0, 60)) {
      const gr = String(row.slot || "");
      const slot =
        row.jewel != null
          ? "Jewel " + K.db().jewelSlots[row.jewel]
          : gr.replace(/ (Swap|Set 3)$/, "");
      const weaponSet = gr.endsWith(" Swap")
        ? 2
        : gr.endsWith(" Set 3")
          ? 3
          : 1;
      try {
        const item = itemFromText(row.text);
        if (!K.canWear(slot, K.base(item))) throw Error();
        item.active = !!row.active;
        if (slot.startsWith("Weapon ")) weapons[weaponSet][slot] = item;
        else plan.gear[slot] = item;
        if (item.unknown?.length)
          missed.push(K.slotLabel(slot) + " · не все свойства");
      } catch {
        missed.push(K.slotLabel(slot));
      }
    }
    data.loadouts = {};
    for (const [key, gear] of Object.entries(weapons)) {
      if (key !== "1" && !Object.keys(gear).length) continue;
      data.loadouts[key] = K.sanitize({
        ...plan,
        gear: { ...plan.gear, ...gear },
      });
      if (key !== "1") data.sets[key] ??= [];
    }
    if (data.loadouts[2] || data.loadouts[3]) data.sets[1] ??= [];
    data.loadout = data.loadouts[raw.weaponSet || 1] || data.loadouts[1];
    data.weaponSet = raw.weaponSet;
    data.missed = missed;
  }
  window.BuildImport = { load, itemFromText, extractPoB, extractJson, convert };
})();
