const $ = (q) => document.querySelector(q),
  by = (id) => $("#" + id);
const paths = {
  import: "M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5",
  folder: "M2 6V4h8l2 3h10v13H2z M2 10h20",
  link: "M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2",
  save: "M4 3h13l4 4v14H3V3z M8 3v6h8V3 M7 21v-8h10v8",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  undo: "M9 4 3 10l6 6 M3 10h11q7 0 7 9",
  redo: "M15 4l6 6-6 6 M21 10H10q-7 0-7 9",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 0-1 2 M12 17v.2",
  target:
    "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 1v5m0 12v5M1 12h5m12 0h5M12 11v2",
  fit: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
  reset: "M4 10a8 8 0 1 1 1 7 M4 4v6h6",
  menu: "M3 6h18M3 12h18M3 18h18",
  star: "M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9Z M4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1",
  branch:
    "M12 7a2.5 2.5 0 1 1 .01 0M5 21a2.5 2.5 0 1 1 .01 0M19 21a2.5 2.5 0 1 1 .01 0M12 7v5H5v4m7-4h7v4",
  mouse: "M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 2v9H5",
  wheel: "M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v5",
  hand: "M7 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 4l-4-6q0-3 3-1l2 2z",
};
document
  .querySelectorAll("[data-i]")
  .forEach((el) =>
    el.insertAdjacentHTML(
      "afterbegin",
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
        paths[el.dataset.i] +
        '"/></svg>',
    ),
  );
const labels = ["Сила", "Ловкость", "Интеллект"],
  colors = ["#e44548", "#39ca87", "#4da2f8"];
const { classes, nodes } = DATA,
  hero = by("hero"),
  asc = by("asc"),
  map = by("map"),
  ctx = map.getContext("2d"),
  tip = by("tip"),
  query = by("query"),
  results = by("results");
const dialog = $("dialog"),
  body = by("body"),
  aside = $("aside");
let state = { hero: "1", asc: "", ids: [], attrs: {} },
  past = [],
  future = [],
  tab = 0,
  graph,
  start,
  ascStart,
  edges,
  active,
  hover,
  preview = [],
  matches = new Set(),
  pinned,
  visible = [],
  portrait;
let W,
  H,
  z = 0.23,
  cx = 0,
  cy = 0,
  dpr,
  frame,
  notice;
const snapshot = () => JSON.stringify(state);
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    toast("Браузер запретил локальное сохранение");
  }
};
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function toast(msg) {
  clearTimeout(notice);
  by("toast").textContent = msg;
  by("toast").hidden = false;
  notice = setTimeout(() => (by("toast").hidden = true), 2600);
}
function button(parent, label, action, cls = "") {
  const b = document.createElement("button");
  b.textContent = label;
  b.className = cls;
  b.onclick = action;
  parent.append(b);
  return b;
}
function modal(title, text = "") {
  dialog.querySelector("h2").textContent = title;
  body.textContent = text;
  dialog.showModal();
}
function actions() {
  const row = document.createElement("div");
  row.className = "actions";
  body.append(row);
  return row;
}
by("close").onclick = () => dialog.close();
function img(src) {
  const i = new Image();
  i.onload = draw;
  i.src = window.inlineAssets?.[src] ?? "assets/" + src + ".webp";
  return i;
}
const skills = img("skills"),
  mastery = img("mastery");
for (const [k, c] of Object.entries(classes)) hero.add(new Option(c.name, k));
function init() {
  const c = classes[state.hero];
  by("goAsc").style.display = state.asc ? "flex" : "none";
  hero.value = state.hero;
  portrait = img(state.hero);
  by("banner").style.backgroundImage =
    "linear-gradient(90deg,#0e1119 5%,#0e1119bb 38%,transparent 75%),linear-gradient(0deg,#0e1119,transparent 45%),url(" +
    portrait.src +
    ")";
  by("banner").style.backgroundSize = "cover,cover,245px auto";
  by("banner").style.backgroundPosition = "center,center,right -35px top -14px";
  asc.replaceChildren(new Option("Выбрать восхождение", ""));
  for (const [id, name] of Object.entries(c.asc))
    if (
      c.variants[id] ||
      Object.values(nodes).some(
        (n) => n.isAscendancyStart && n.ascendancyName === id,
      )
    )
      asc.add(new Option(name, id));
  asc.value = state.asc;
  ({ graph, edges, start, ascStart } = buildGraph(state));
  prepareMap();
  clearSearch();
  refresh();
}
function buildGraph(state) {
  const c = classes[state.hero];
  const branch = state.asc === "Witch3b" ? "Witch3" : state.asc;
  let graph, edges, start, ascStart;
  graph = {};
  edges = [];
  ascStart = null;
  for (const [id, n] of Object.entries(nodes)) {
    if (
      !n.name ||
      (n.ascendancyName && n.ascendancyName !== branch) ||
      (n.unlockConstraint?.ascendancy &&
        n.unlockConstraint.ascendancy !== state.asc)
    )
      continue;
    const a = (graph[id] = {
      ...n,
      ...c.overrides[id],
      ...c.variants[state.asc]?.[id],
      id,
      links: [],
    });
    // Applying just the passive route keeps the player's own combat settings.
    if (
      id === "52395" &&
      (state.progression?.guide === "chayula-ice-shot" ||
        state.loadout?.config?.purpleFlameStacks != null)
    ) {
      a.name += " · Выбор силы";
      a.stats = [...a.stats, "Все создаваемые вами огни Чаюлы — фиолетовые"];
    }
    if (n.classStartIndex?.includes(+state.hero)) {
      start = a;
      a.name = c.name;
    }
    if (n.isAscendancyStart) {
      ascStart = a;
      a.name = c.asc[state.asc];
    }
  }
  for (const a of Object.values(graph))
    for (const k of a.out || []) {
      const b = graph[k];
      if (
        !b ||
        b.ascendancyName !== a.ascendancyName ||
        a.isMastery ||
        b.isMastery ||
        a.links.includes(b)
      )
        continue;
      a.links.push(b);
      b.links.push(a);
      edges.push([a, b, a.arcs[k] || b.arcs[a.id]]);
    }
  return { graph, edges, start, ascStart };
}
function allowed(n, set, root = start) {
  return (
    (!n.classStartIndex || n === root) &&
    (!n.unlockConstraint ||
      n.unlockConstraint.nodes.some((id) => set.has(String(id))))
  );
}
function prune() {
  pruneTree(state, graph, start, ascStart);
}
function pruneTree(state, graph, start, ascStart) {
  const old = new Set(state.ids),
    seen = new Set([start.id]),
    q = [start];
  if (ascStart) {
    seen.add(ascStart.id);
    q.push(ascStart);
  }
  let size;
  do {
    size = seen.size;
    for (const n of q)
      for (const b of n.links)
        if (old.has(b.id) && !seen.has(b.id) && allowed(b, seen, start)) {
          seen.add(b.id);
          q.push(b);
        }
  } while (size !== seen.size);
  state.ids = state.ids.filter(
    (id) => seen.has(id) && graph[id] !== start && graph[id] !== ascStart,
  );
  for (const id in state.attrs)
    if (!state.ids.includes(id)) delete state.attrs[id];
}
function limit(list, base = 123) {
  return base + list.reduce((v, n) => v + (n.grantedPassivePoints || 0), 0);
}
function cost(list, ascend) {
  return list.filter((n) => !!n.ascendancyName === ascend && !n.isFree).length;
}
function refresh() {
  prune();
  active = new Set([start.id, ...state.ids]);
  if (ascStart) active.add(ascStart.id);
  hover = null;
  preview = [];
  routes = null;
  for (const n of Object.values(graph)) {
    n.active = active.has(n.id);
    n.available = n.links.some((b) => active.has(b.id));
    n.preview = false;
  }
  updateRoute();
  tip.hidden = true;
  by("profileName").textContent = state.character || "Класс персонажа";
  const selected = state.ids.map((id) => graph[id]);
  const attr = [...classes[state.hero].base],
    bonus = new Map();
  for (const n of selected) {
    const choice = state.attrs[n.id];
    if (n.isGenericAttribute && choice != null) attr[choice] += 5;
    attr[0] += n.grantedStrength || 0;
    attr[1] += n.grantedDexterity || 0;
    attr[2] += n.grantedIntelligence || 0;
    for (const s of n.isGenericAttribute && choice != null
      ? ["+5 · " + labels[choice]]
      : n.stats)
      bonus.set(s, (bonus.get(s) || 0) + 1);
  }
  by("attrs").innerHTML = attr
    .map(
      (v, i) =>
        '<div><i style="--c:' +
        colors[i] +
        '"></i>' +
        labels[i] +
        "<b>" +
        v +
        "</b></div>",
    )
    .join("");
  const caps = pointLimits(selected);
  by("limit").textContent = caps[0];
  by("alimit").textContent = caps[1];
  routeControls();
  for (const prefix of ["", "a"]) {
    const used = cost(selected, !!prefix);
    by(prefix + "count").textContent = used;
    const available = caps[Number(!!prefix)];
    by(prefix + "count").classList.toggle("over", used > available);
    by(prefix + "progress").style.width =
      Math.min(100, (100 * used) / Math.max(1, available)) + "%";
  }
  const sum = by("summary");
  sum.replaceChildren();
  if (!selected.length)
    sum.innerHTML =
      "<p>Выберите умения на дереве, чтобы увидеть " +
      (tab ? "их здесь" : "бонусы") +
      "</p>";
  else if (tab)
    for (const n of selected.slice().reverse())
      button(
        sum,
        n.name +
          (state.attrs[n.id] != null ? " · " + labels[state.attrs[n.id]] : ""),
        () => focusNode(n),
      );
  else
    for (const [s, t] of bonus) {
      let el = document.createElement("div");
      el.className = "entry";
      el.textContent = (t > 1 ? t + " × " : "") + s;
      sum.append(el);
    }
  by("effects").classList.toggle("on", !tab);
  by("picked").classList.toggle("on", !!tab);
  by("undo").disabled = !past.length;
  by("redo").disabled = !future.length;
  write("poe-draft", state);
  window.Planner?.treeChanged();
  draw();
}
// A level limit only applies to a route the player explicitly opened.
function pointLimits(list) {
  if (!state.progression) return [limit(list), 8];
  const cap = BuildLevel.budget(state.progression);
  return [limit(list, cap.passive), cap.ascend];
}
let routeIndex = 0,
  routeState,
  routeHidden = false;
function routeControls() {
  if (routeState !== state) {
    routeState = state;
    routeIndex = 0;
    routeHidden = false;
  }
  const profile = state.progression;
  const hasRoute = !!profile && !!state.ids.length;
  by("treeGuides").textContent = profile
    ? "Прокачка · ур. " + profile.level + " →"
    : "Подобрать билд по уровню →";
  by("routeDetach").hidden = !profile;
  by("treeRoute").hidden = !hasRoute || routeHidden;
  by("hint").hidden = !by("treeRoute").hidden;
  if (!hasRoute) return;
  routeIndex = Math.max(0, Math.min(routeIndex, state.ids.length - 1));
  const id = state.ids[routeIndex],
    n = graph[id],
    attr = state.attrs[id];
  by("routeNumber").textContent =
    (n.ascendancyName ? "Восхождение" : "Маршрут") +
    " · " +
    (routeIndex + 1) +
    " из " +
    state.ids.length;
  by("routeName").textContent = attr != null ? "+5 · " + labels[attr] : n.name;
  by("routePrev").disabled = !routeIndex;
  by("routeNext").disabled = routeIndex === state.ids.length - 1;
  by("routeEdit").textContent = "Ур. " + profile.level;
}
function routeFocus(index) {
  if (!state.progression || !state.ids.length) return;
  routeHidden = false;
  routeIndex = index;
  routeControls();
  focusNode(graph[state.ids[routeIndex]]);
}
by("routePrev").onclick = () => routeFocus(routeIndex - 1);
by("routeNext").onclick = () => routeFocus(routeIndex + 1);
by("routeStep").onclick = () => routeFocus(routeIndex);
by("routeHide").onclick = () => {
  routeHidden = true;
  routeControls();
};
by("routeDetach").onclick = () => {
  if (!state.progression) return;
  record();
  delete state.progression;
  refresh();
  toast(
    "Можно распределять очки до максимального уровня. Выбранные узлы сохранены.",
  );
};
by("treeGuides").onclick = by("routeEdit").onclick = () => {
  aside.classList.remove("open");
  routeHidden = false;
  routeControls();
  window.Planner.openGuides();
};
by("effects").onclick = () => {
  tab = 0;
  refresh();
};
by("picked").onclick = () => {
  tab = 1;
  refresh();
};
function record() {
  past.push(snapshot());
  if (past.length > 100) past.shift();
  future = [];
}
function restore(s) {
  const changed = s.hero !== state.hero || s.asc !== state.asc;
  state = s;
  if (changed) {
    init();
    home();
  } else refresh();
}
function historyMove(from, to) {
  if (from.length) {
    to.push(snapshot());
    restore(JSON.parse(from.pop()));
  }
}
by("undo").onclick = () => historyMove(past, future);
by("redo").onclick = () => historyMove(future, past);
hero.onchange = () => {
  record();
  state = {
    hero: hero.value,
    asc: "",
    ids: [],
    attrs: {},
    loadout: state.loadout?.example ? undefined : state.loadout,
  };
  init();
  home();
  aside.classList.remove("open");
};
asc.onchange = () => {
  record();
  state.asc = asc.value;
  delete state.progression;
  init();
  if (ascStart) showAsc();
  else home();
  aside.classList.remove("open");
};
by("reset").onclick = () => {
  record();
  state.ids = [];
  delete state.progression;
  delete state.character;
  state.attrs = {};
  refresh();
  home();
  aside.classList.remove("open");
};
function pathTo(n) {
  if (!n || active.has(n.id) || !allowed(n, active)) return [];
  // One breadth-first traversal per allocation, shared by all hovers.
  if (!routes) {
    const q = Array.from(active, (id) => graph[id]);
    routes = new Map(q.map((a) => [a, null]));
    for (const a of q)
      for (const b of a.links) {
        if (routes.has(b) || !allowed(b, active)) continue;
        routes.set(b, a);
        q.push(b);
      }
  }
  const path = [];
  for (let t = n; routes.get(t); t = routes.get(t)) path.push(t);
  return path.reverse();
}
function choose(n) {
  if (!n || n === start || n === ascStart || n.classStartIndex) return;
  const remove = () => {
    record();
    state.ids = state.ids.filter((id) => id !== n.id);
    refresh();
  };
  if (active.has(n.id) && !n.isGenericAttribute) return remove();
  const path = pathTo(n);
  if (!path.length && !active.has(n.id))
    return toast("Сначала выберите требуемое умение");
  const apply = (choice) => {
    const ids = [...state.ids, ...path.map((t) => t.id)];
    const group = !!n.ascendancyName;
    const list = ids.map((k) => graph[k]);
    if (path.length && cost(list, group) > pointLimits(list)[Number(group)])
      return toast(
        state.progression
          ? "Недостаточно очков. Измените уровень или награды в «Прокачке»."
          : "Недостаточно очков",
      );
    if (
      n.multipleChoiceParent &&
      state.ids.some(
        (id) => graph[id].multipleChoiceParent === n.multipleChoiceParent,
      )
    )
      return toast("Сначала снимите другой вариант");
    record();
    state.ids = ids;
    if (choice != null)
      for (const a of path.length ? path : [n])
        if (a.isGenericAttribute) state.attrs[a.id] = choice;
    refresh();
  };
  if (n.isGenericAttribute || path.some((a) => a.isGenericAttribute)) {
    const count = path.filter((a) => a.isGenericAttribute).length || 1;
    modal(
      "Характеристики",
      "Выберите бонус для узлов пути (" +
        count +
        " × 5). Позже его можно изменить по клику на узел.",
    );
    const row = actions();
    labels.forEach((l, i) =>
      button(row, l, () => {
        dialog.close();
        apply(i);
      }),
    );
    if (active.has(n.id))
      button(row, "Снять умение", () => {
        dialog.close();
        remove();
      });
  } else apply();
}
const tau = 2 * Math.PI;
function draw() {
  if (!frame) frame = requestAnimationFrame(render);
}
function circle(x, y, r, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}
function glow(x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  circle(x, y, r, g);
}
function resize() {
  W = map.clientWidth;
  H = map.clientHeight;
  dpr = Math.min(2, devicePixelRatio);
  map.width = W * dpr;
  map.height = H * dpr;
  draw();
}
function home() {
  z = Math.max(0.14, Math.min(0.25, H / 4170, W / 4150));
  cx = start.x * 1.03;
  cy = start.y * 1.03;
  pinned = null;
  draw();
}
function focusNode(n) {
  cx = n.x;
  cy = n.y;
  z = 0.35;
  pinned = n;
  aside.classList.remove("open");
  results.hidden = true;
  draw();
}
function zoom(v, x = W / 2, y = H / 2) {
  const next = Math.max(0.008, Math.min(1.15, v));
  cx += (x - W / 2) * (1 / z - 1 / next);
  cy += (y - H / 2) * (1 / z - 1 / next);
  z = next;
  draw();
}
const frames = img("frame"),
  ring = img("ring"),
  zoomText = $("output");
let art,
  artHero,
  tiles = [],
  routes,
  highlighted = [],
  paintedZoom;
const sprites = new Map();
const tileSize = 1700;
let overview;
// The base tree fits inside ±13,000 world units. Keep the distant
// ascendancies separate so they do not inflate the bitmap.
const extent = 13400;
function overviewLayer() {
  if (overview) return overview;
  if (![mastery, skills, frames].every((i) => i.naturalWidth)) return null;
  const bitmap = document.createElement("canvas");
  bitmap.width = bitmap.height = 3072;
  const c = bitmap.getContext("2d"),
    scale = bitmap.width / (2 * extent);
  c.setTransform(scale, 0, 0, scale, extent * scale, extent * scale);
  c.globalAlpha = 0.15;
  for (const t of tiles)
    for (const n of t.nodes)
      if (!n.ascendancyName && n.isMastery && n.icon)
        c.drawImage(mastery, ...n.icon, n.x - 380, n.y - 380, 760, 760);
  c.globalAlpha = 1;
  c.strokeStyle = "#76654d";
  c.lineWidth = 14;
  for (const t of tiles) c.stroke(t.base);
  for (const t of tiles)
    for (const n of t.nodes) {
      if (n.ascendancyName || n.isMastery) continue;
      const r = n.radius;
      c.drawImage(picture(n, 0), n.x - r, n.y - r, 2 * r, 2 * r);
    }
  overview = bitmap;
  return bitmap;
}
function prepareMap() {
  if (overview) {
    overview.width = 0;
    overview = null;
  }
  if (artHero !== state.hero) {
    artHero = state.hero;
    art = img("art" + artHero);
  }
  // Keep immutable curves in world coordinates, grouped for viewport culling.
  const groups = new Map();
  function tile(x, y) {
    const i = Math.floor(x / tileSize),
      j = Math.floor(y / tileSize),
      key = i + ":" + j;
    if (!groups.has(key))
      groups.set(key, {
        x: i * tileSize,
        y: j * tileSize,
        path: new Path2D(),
        base: new Path2D(),
        asc: new Path2D(),
        nodes: [],
        margin: 380,
      });
    return groups.get(key);
  }
  for (const n of Object.values(graph)) {
    n.radius = n.isMastery
      ? 380
      : n.classStartIndex
        ? 46
        : n.isAscendancyStart
          ? 51
          : n.ascendancyName
            ? n.isNotable
              ? 100
              : 80
            : n.isKeystone
              ? 120
              : n.isNotable
                ? 80
                : n.isJewelSocket
                  ? 76
                  : 54;
    n.frameType = n.isAscendancyStart
      ? "AscendancyMiddle"
      : n.ascendancyName
        ? n.isNotable
          ? "AscendancyFrameNotable"
          : "AscendancyFrameNormal"
        : n.isJewelSocket
          ? "JewelFrame"
          : n.isKeystone
            ? "KeystoneFrame"
            : n.isNotable
              ? "NotableFrame"
              : "PSSkillFrame";
    n.spriteKey = n.frameType + "-" + n.icon;
    n.pictures = [];
    n.screen = { n, x: 0, y: 0, r: 0 };
    n.lines = [];
    n.related = [];
    tile(n.x, n.y).nodes.push(n);
  }
  for (const a of Object.values(graph))
    for (const id of a.out || []) {
      const b = graph[id];
      if (b && a.isMastery) a.related.push(b);
      if (b?.isMastery) b.related.push(a);
    }
  for (const [a, b, arc] of edges) {
    if (a.hideConnection || b.hideConnection) continue;
    const p = new Path2D();
    p.moveTo(a.x, a.y);
    if (arc) {
      const [x, y] = arc,
        s = Math.atan2(a.y - y, a.x - x),
        e = Math.atan2(b.y - y, b.x - x);
      p.arc(x, y, Math.hypot(a.x - x, a.y - y), s, e, Math.sin(e - s) < 0);
    } else p.lineTo(b.x, b.y);
    const t = tile(a.x, a.y);
    t.margin = Math.max(t.margin, Math.hypot(a.x - b.x, a.y - b.y) + 24);
    t.path.addPath(p);
    (a.ascendancyName ? t.asc : t.base).addPath(p);
    a.lines.push([b, p]);
    b.lines.push([a, p]);
  }
  tiles = [...groups.values()];
}
function updateRoute() {
  const marked = new Set([...active, ...preview.map((n) => n.id)]);
  highlighted = new Path2D();
  for (const id of marked)
    for (const [b, line] of graph[id].lines)
      if (marked.has(b.id) && id < b.id) highlighted.addPath(line);
}
function picture(n, mode) {
  if (n.pictures[mode]) return n.pictures[mode];
  const key = n.spriteKey + ":" + mode;
  if (sprites.has(key)) return (n.pictures[mode] = sprites.get(key));
  if (!frames.naturalWidth || !skills.naturalWidth) return null;
  const tile = document.createElement("canvas");
  const r = n.radius;
  tile.width = tile.height = 2 * r;
  const c = tile.getContext("2d");
  const type = n.frameType;
  const frame =
    DATA.art[
      type === "PSSkillFrame"
        ? type + ["", "Highlighted", "Active"][mode]
        : n.isAscendancyStart
          ? type
          : type + ["Unallocated", "CanAllocate", "Allocated"][mode]
    ];
  const size = n.isKeystone ? 82 : n.isNotable ? 54 : n.isJewelSocket ? 52 : 37;
  c.save();
  c.beginPath();
  c.arc(r, r, size, 0, tau);
  c.clip();
  c.fillStyle = "#050504";
  c.fillRect(0, 0, r * 2, r * 2);
  c.globalAlpha = mode ? 1 : 0.68;
  if (n.icon && !n.isAscendancyStart)
    c.drawImage(skills, ...n.icon, r - size, r - size, size * 2, size * 2);
  c.restore();
  if (frame && !n.classStartIndex)
    c.drawImage(frames, ...frame, 0, 0, r * 2, r * 2);
  sprites.set(key, tile);
  return (n.pictures[mode] = tile);
}
function backdrop() {
  const [x, y] = ascStart?.center || [0, 0];
  const source = DATA.art[state.asc || "hero" + state.hero];
  if (art.naturalWidth && source) {
    ctx.drawImage(art, ...source, -1500, -1500, 3000, 3000);
    if (ascStart) ctx.drawImage(art, ...source, x - 1500, y - 1500, 3000, 3000);
  }
  if (ring.naturalWidth) {
    ctx.drawImage(ring, 2000, 0, 2000, 2000, -2000, -2000, 4000, 4000);
    ctx.save();
    ctx.rotate(Math.atan2(start.y, start.x) + Math.PI / 2);
    ctx.drawImage(ring, 0, 0, 2000, 2000, -2000, -2000, 4000, 4000);
    ctx.restore();
  }
}
function render() {
  frame = 0;
  ctx.resetTransform();
  ctx.clearRect(0, 0, map.width, map.height);
  const pct = Math.round(z * 400);
  if (pct !== paintedZoom) {
    paintedZoom = pct;
    zoomText.textContent = pct + "%";
  }
  const halfW = W / (2 * z),
    halfH = H / (2 * z),
    left = cx - halfW,
    top = cy - halfH,
    right = cx + halfW,
    bottom = cy + halfH;
  ctx.setTransform(z * dpr, 0, 0, z * dpr, -left * z * dpr, -top * z * dpr);
  backdrop();
  const shown = tiles.filter(
    (t) =>
      t.x - t.margin < right &&
      t.y - t.margin < bottom &&
      t.x + tileSize + t.margin > left &&
      t.y + tileSize + t.margin > top,
  );
  visible.length = 0;
  const overviewImage = z <= 0.055 ? overviewLayer() : null;
  if (overviewImage)
    ctx.drawImage(overviewImage, -extent, -extent, extent * 2, extent * 2);
  for (const t of shown)
    for (const n of t.nodes) {
      const { x, y, radius: r } = n;
      if (x + r < left || y + r < top || x - r > right || y - r > bottom)
        continue;
      if (n.isMastery) {
        const illuminated = n.related.some(
          (b) => b.active || b.preview || b === hover,
        );
        if (overviewImage && !n.ascendancyName && !illuminated) continue;
        ctx.globalAlpha = illuminated ? 1 : 0.15;
        if (mastery.naturalWidth && n.icon)
          ctx.drawImage(mastery, ...n.icon, x - r, y - r, 2 * r, 2 * r);
      } else {
        n.screen.x = (x - left) * z;
        n.screen.y = (y - top) * z;
        n.screen.r = r * z;
        visible.push(n.screen);
      }
    }
  ctx.globalAlpha = 1;
  if (z > 0.09) {
    ctx.strokeStyle = "#161411";
    ctx.lineWidth = 20;
    for (const t of shown) ctx.stroke(t.path);
  }
  ctx.strokeStyle = "#685844";
  ctx.lineWidth = Math.max(11, 0.47 / z);
  for (const t of shown) ctx.stroke(overviewImage ? t.asc : t.path);
  if (z > 0.15) {
    ctx.strokeStyle = "#a79170";
    ctx.lineWidth = 3;
    for (const t of shown) ctx.stroke(t.path);
  }
  ctx.lineWidth = Math.max(18, 1.8 / z);
  ctx.strokeStyle = "#c67f28";
  ctx.stroke(highlighted);
  ctx.lineWidth = Math.max(8, 1 / z);
  ctx.strokeStyle = "#fff5a6";
  ctx.stroke(highlighted);
  for (const item of visible) {
    const n = item.n,
      { x, y, radius: r } = n;
    const hot = n === hover || n.preview,
      found = matches.has(n) || pinned === n;
    if (
      overviewImage &&
      !n.ascendancyName &&
      !hot &&
      !n.active &&
      !n.available &&
      !found
    )
      continue;
    if (hot || n.active || found)
      glow(x, y, r * 1.8, found ? "#5fdfff" : "#ffb22acc");
    if (found) circle(x, y, r + 3 / z, null, "#80efff", 2 / z);
    const pic = picture(n, n.active || hot ? 2 : n.available ? 1 : 0);
    if (pic) ctx.drawImage(pic, x - r, y - r, 2 * r, 2 * r);
    if (state.attrs[n.id] != null)
      circle(x, y, 19, colors[state.attrs[n.id]], "#fff9", 3);
  }
}
function clearSearch() {
  query.value = "";
  matches.clear();
  pinned = null;
  results.hidden = true;
  draw();
}
const normalize = (s) => s.toLowerCase().replaceAll("ё", "е");
function search() {
  const q = normalize(query.value.trim())
    .replace(/^огонь$/, "огн")
    .replace(/^молния$/, "молни")
    .replace(/^броня$/, "брон")
    .replace(/^жизнь$/, "здоров");
  matches.clear();
  pinned = null;
  results.replaceChildren();
  results.hidden = !q;
  if (q) {
    const list = Object.values(graph).filter(
      (a) =>
        !a.isMastery &&
        !a.classStartIndex &&
        normalize([a.name, ...a.stats].join(" ")).includes(q),
    );
    list.sort(
      (a, b) =>
        Number(normalize(b.name).includes(q)) -
          Number(normalize(a.name).includes(q)) ||
        Math.hypot(a.x - start.x, a.y - start.y) -
          Math.hypot(b.x - start.x, b.y - start.y),
    );
    results.textContent = "Найдено умений · " + list.length;
    for (const n of list) {
      matches.add(n);
      button(results, n.name, () => focusNode(n));
    }
  }
  draw();
}
query.oninput = search;
query.onfocus = search;
query.onkeydown = (e) => {
  if (e.key === "Enter" && matches.size) {
    focusNode([...matches][0]);
    query.blur();
  }
};
function hit(x, y) {
  let best = Infinity,
    result;
  for (const v of visible) {
    if (Math.abs(x - v.x) > Math.max(7, v.r + 3)) continue;
    const d = (x - v.x) ** 2 + (y - v.y) ** 2;
    if (d < best && d <= Math.max(7, v.r + 3) ** 2) {
      best = d;
      result = v.n;
    }
  }
  return result;
}
function info(n) {
  const path = hover === n ? preview : pathTo(n),
    selected = active.has(n.id);
  let action =
    n === start
      ? "Старт класса"
      : n === ascStart
        ? "Восхождение"
        : n.classStartIndex
          ? "Старт другого класса"
          : selected
            ? "Выбрано · нажмите для изменения"
            : path.length
              ? "До умения · " + cost(path, !!n.ascendancyName) + " очк."
              : "Недоступно";
  if (n.unlockConstraint && !allowed(n, active))
    action =
      "Требуется: " +
      n.unlockConstraint.nodes.map((id) => graph[id]?.name).join(", ");
  return [
    n.name,
    ...(state.attrs[n.id] != null
      ? ["+5 · " + labels[state.attrs[n.id]]]
      : n.stats),
    action,
  ];
}
function tooltip(n, e) {
  if (hover === n) return;
  for (const a of preview) a.preview = false;
  hover = n;
  preview = pathTo(n);
  for (const a of preview) a.preview = true;
  updateRoute();
  draw();
  map.style.cursor = n ? "pointer" : "grab";
  tip.hidden = !n;
  if (!n) return;
  tip.replaceChildren();
  const lines = info(n);
  lines.forEach((s, i) => {
    const el = document.createElement(
      i === 0 ? "b" : i === lines.length - 1 ? "p" : "div",
    );
    el.textContent = s;
    tip.append(el);
  });
  tip.style.left =
    Math.max(
      5,
      e.clientX + tip.offsetWidth + 20 > innerWidth
        ? e.clientX - tip.offsetWidth - 15
        : e.clientX + 15,
    ) + "px";
  tip.style.top =
    Math.max(5, Math.min(innerHeight - tip.offsetHeight - 8, e.clientY + 12)) +
    "px";
}
let drag, pinch;
const touches = new Map();
map.onpointerdown = (e) => {
  aside.classList.remove("open");
  results.hidden = true;
  query.blur();
  map.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, e);
  drag = { x: e.offsetX, y: e.offsetY, cx, cy, moved: touches.size > 1 };
  if (touches.size === 2) pinch = gesture();
};
function gesture() {
  const [a, b] = touches.values();
  return {
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    x: (a.offsetX + b.offsetX) / 2,
    y: (a.offsetY + b.offsetY) / 2,
  };
}
map.onpointermove = (e) => {
  if (!drag) {
    if (e.pointerType !== "touch") tooltip(hit(e.offsetX, e.offsetY), e);
    return;
  }
  touches.set(e.pointerId, e);
  if (touches.size === 2) {
    const next = gesture();
    if (pinch?.distance && next.distance) {
      cx += (pinch.x - next.x) / z;
      cy += (pinch.y - next.y) / z;
      zoom((z * next.distance) / pinch.distance, next.x, next.y);
    }
    pinch = next;
    return;
  }
  let x = e.offsetX - drag.x,
    y = e.offsetY - drag.y;
  if (Math.hypot(x, y) > 4) drag.moved = true;
  if (drag.moved) {
    cx = drag.cx - x / z;
    cy = drag.cy - y / z;
    tooltip(null);
    draw();
  }
};
map.onpointerup = (e) => {
  touches.delete(e.pointerId);
  if (touches.size === 1) {
    const [remaining] = touches.values();
    drag = { x: remaining.offsetX, y: remaining.offsetY, cx, cy, moved: true };
    pinch = null;
    return;
  }
  const n = hit(e.offsetX, e.offsetY);
  if (drag && !drag.moved && n) {
    if (e.pointerType === "touch") {
      const [title, ...lines] = info(n);
      modal(title, lines.join(" · "));
      button(
        actions(),
        active.has(n.id) ? "Изменить" : "Выбрать",
        () => {
          dialog.close();
          choose(n);
        },
        "gold",
      );
    } else choose(n);
  }
  drag = null;
};
map.onpointercancel = () => {
  drag = null;
  touches.clear();
};
map.onpointerleave = () => tooltip(null);
map.onwheel = (e) => {
  e.preventDefault();
  tooltip(null);
  const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1);
  zoom(
    z * Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0018)),
    e.offsetX,
    e.offsetY,
  );
};
by("plus").onclick = () => zoom(z * 1.3);
by("minus").onclick = () => zoom(z / 1.3);
by("home").onclick = home;
function showAsc() {
  aside.classList.remove("open");
  results.hidden = true;
  const ascNodes = Object.values(graph).filter((n) => n.ascendancyName);
  const xs = ascNodes.map((n) => n.x),
    ys = ascNodes.map((n) => n.y);
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys);
  cx = (l + r) / 2;
  cy = (t + b) / 2;
  z = Math.min((H - 130) / (b - t + 375), (W - 85) / (r - l + 375), 0.36);
  z = Math.max(0.012, z);
  pinned = ascStart;
  draw();
}
by("goAsc").onclick = showAsc;
function fitTree(points) {
  const xs = points.map((n) => n.x),
    ys = points.map((n) => n.y);
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys);
  cx = (l + r) / 2;
  cy = (t + b) / 2;
  z = Math.max(
    0.008,
    Math.min((W - 45) / (r - l + 720), (H - 120) / (b - t + 720)),
  );
  draw();
}
by("fit").onclick = () => fitTree(Object.values(graph));
by("panel").onclick = () => aside.classList.toggle("open");
function library() {
  const builds = read("poe-builds") || [];
  modal(
    "Мои билды",
    builds.length ? "" : "Здесь появятся сохранённые в этом браузере билды.",
  );
  for (const [i, b] of builds.entries()) {
    const row = actions();
    button(row, b.name + " · " + classes[b.data.hero].name, () => {
      record();
      restore(b.data);
      home();
      dialog.close();
    });
    button(row, "Удалить", () => {
      if (confirm("Удалить «" + b.name + "»?")) {
        builds.splice(i, 1);
        write("poe-builds", builds);
        library();
      }
    });
  }
}
by("library").onclick = library;
by("save").onclick = () => {
  const guide = window.Planner?.guide();
  const data = guide?.build ?? state;
  modal(
    "Сохранить билд",
    guide
      ? "В «Мои билды» добавится копия из подборки. Ваш черновик останется без изменений."
      : "Копия останется в этом браузере.",
  );
  const input = document.createElement("input");
  const character = data.character || classes[data.hero].name;
  const kit = data.loadout;
  const gem = window.BUILD_DB?.gems[kit?.skills?.[kit.main]?.id];
  input.value = (
    guide
      ? `${character} · ${guide.title} · ур. ${kit.level}`
      : gem?.en
        ? `${character} · ${gem.ru || gem.en} · ур. ${kit.level}`
        : `${character} · ${data.ids.length} пасс. ум.`
  ).slice(0, 60);
  input.maxLength = 60;
  body.append(input);
  const submit = button(
    actions(),
    "Сохранить",
    () => {
      if (!input.value.trim()) return;
      const builds = read("poe-builds") || [];
      builds.unshift({ name: input.value.trim(), data });
      write("poe-builds", builds);
      dialog.close();
      toast("Билд сохранён");
    },
    "gold",
  );
  input.onkeydown = (e) => {
    if (e.key === "Enter") submit.click();
  };
  input.select();
};
const encode = (data = state) =>
  btoa(
    JSON.stringify({ ...data, character: undefined }).replace(
      /[\u007f-\uffff]/g,
      (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
    ),
  );
function decode(code) {
  if (code.length > 500000) throw Error();
  const s = JSON.parse(atob(code.split("#").pop()));
  if (
    typeof s.hero !== "string" ||
    !Object.hasOwn(classes, s.hero) ||
    !Array.isArray(s.ids) ||
    s.ids.length > 150 ||
    s.ids.some((id) => typeof id !== "string" || !Object.hasOwn(nodes, id)) ||
    new Set(s.ids).size !== s.ids.length ||
    !s.attrs ||
    typeof s.attrs !== "object" ||
    (s.asc && !Object.hasOwn(classes[s.hero].asc, s.asc)) ||
    typeof s.asc !== "string" ||
    Object.values(s.attrs).some((a) => ![0, 1, 2].includes(a))
  )
    throw Error();
  return {
    hero: s.hero,
    asc: s.asc,
    ids: s.ids,
    attrs: s.attrs,
    loadout: s.loadout,
    progression: BuildLevel.settings(s.progression) || undefined,
  };
}
by("share").onclick = () => {
  modal(
    "Поделиться билдом",
    "Скопируйте код и вставьте его в это же окно на другом устройстве с планировщиком.",
  );
  const input = document.createElement("input");
  input.value = encode(window.Planner?.guide()?.build);
  body.append(input);
  const row = actions();
  button(
    row,
    "Копировать код",
    async () => {
      input.select();
      try {
        await navigator.clipboard.writeText(input.value);
      } catch {
        document.execCommand("copy");
      }
      dialog.close();
      toast("Код скопирован");
    },
    "gold",
  );
  button(row, "Загрузить код", () => {
    try {
      const s = decode(input.value.trim());
      record();
      restore(s);
      home();
      dialog.close();
    } catch {
      input.setCustomValidity("Проверьте код");
      input.reportValidity();
    }
  });
  input.oninput = () => input.setCustomValidity("");
  input.select();
};
by("help").onclick = () =>
  modal(
    "Как собрать билд",
    "Выберите класс. Наведите курсор на узел, чтобы увидеть бонусы и стоимость пути. Клик добавит весь путь. Повторный клик снимет узел и отсоединённые умения. Для изменения характеристики нажмите на неё. Восхождение открывается при выборе в меню. Кнопка прицела вернёт к старту. Поиск (/) работает по названиям и описаниям. Ctrl или ⌘ + Z отменяет действие. Черновик сохраняется автоматически. Данные PoE2DB и Path of Building 1.0. Иллюстрации © Grinding Gear Games. Неофициальный планировщик.",
  );
document.addEventListener("keydown", (e) => {
  if (dialog.open || $("main").hidden) return;
  if (e.key === "Escape") {
    clearSearch();
    query.blur();
    aside.classList.remove("open");
  }
  if (e.target.tagName === "INPUT") return;
  if (e.key === "/") {
    e.preventDefault();
    query.focus();
  }
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") {
    e.preventDefault();
    by(e.shiftKey ? "redo" : "undo").click();
  }
});
window.onresize = resize;
try {
  state = location.hash ? decode(location.hash) : read("poe-draft") || state;
  if (state.progression)
    state.progression = BuildLevel.settings(state.progression) || undefined;
} catch {
  toast("Неверный код");
}
resize();
init();
home();
