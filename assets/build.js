// The tree owns the save/history. The workbench and comparison are previews only.
(() => {
  const K = BuildKit,
    U = BuildUI,
    R = BuildResults,
    C = BuildCraft,
    Top = window.BuildTop,
    P = BuildPicker;
  const { e, btn, tabs, name, asset } = U;
  const root = by("build");
  const entry = new URLSearchParams(location.search).get("tab");
  let view = entry === "craft" || (entry === "top" && Top) ? entry : "plan";
  let galleryDraft;
  let plan,
    craft,
    pinned,
    opened = false,
    available = false,
    fileEngine;
  let releaseTimer,
    worker,
    engineUrl,
    ready = false,
    busy = null,
    serial = 0,
    queue = [],
    timer,
    timeout,
    failure = "",
    current,
    preview;
  const cache = new Map();
  function shutdown() {
    if (worker) worker.terminate();
    if (engineUrl) URL.revokeObjectURL(engineUrl);
    worker = null;
    engineUrl = null;
    busy = null;
    ready = false;
    clearTimeout(timeout);
  }
  function failed(reason) {
    console.warn("PoB 2", reason);
    failure = String(reason).slice(0, 500);
    shutdown();
    if (opened) paint();
  }
  function startEngine() {
    if (worker || failure) return;
    try {
      if (window.inlineEngine)
        engineUrl = URL.createObjectURL(
          new Blob([window.inlineEngine], { type: "text/javascript" }),
        );
      worker = new Worker(engineUrl || "assets/pob-engine.js");
      timeout = setTimeout(() => failed("Время ожидания истекло."), 90000);
      worker.onerror = (event) =>
        failed(event.message || "Не удалось открыть файл расчётов.");
      worker.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (data.ready) {
          ready = true;
          next();
          return;
        }
        if (busy?.row && busy.id === data.id) {
          busy.row.result = data.result;
          busy.row.error = !!data.failure;
          busy = null;
          next();
          return;
        }
        if (!busy || data.failure) {
          if (data.id == null || busy?.id === data.id)
            failed(data.failure || "Нет данных расчёта.");
          return;
        }
        if (data.id !== busy.id) return;
        cache.set(busy.key, data.result);
        if (cache.size > 12) cache.delete(cache.keys().next().value);
        busy = null;
        next();
      };
    } catch (err) {
      failed(err.message);
    }
  }
  function next() {
    if (!opened || failure || !plan) return;
    while (queue.length && !queue[0].row && cache.has(queue[0].key))
      queue.shift();
    if (queue.length && ready && !busy) {
      busy = queue.shift();
      worker.postMessage(busy);
      timeout = setTimeout(() => failed("Превышено время расчёта."), 30000);
    }
    if (current?.impact) paintImpact();
    else paint();
  }
  function job(p, t = state) {
    const value = K.request(p, t);
    return { id: ++serial, key: JSON.stringify(value), value };
  }
  // Recompute each removal against exactly the same baseline. The deltas include
  // dependent effects and therefore cannot be summed.
  function impacts() {
    if (view !== "details" || !baseResult()) return;
    if (current.impact) {
      current.impact = null;
      queue = [];
      paintImpact();
      return;
    }
    const rows = [];
    const add = (label, title, p, t = state) => {
      const item = job(p, t);
      const row = { label, title, result: cache.get(item.key) };
      rows.push(row);
      if (!row.result) queue.push({ ...item, row });
    };
    if (state.ids.length)
      add("Дерево", "Пассивные умения и самоцветы", plan, {
        ...state,
        ids: [],
        attrs: {},
      });
    const g = plan.skills[plan.main];
    g?.supports.forEach((s, i) => {
      if (!s.enabled) return;
      const copy = structuredClone(plan);
      copy.skills[copy.main].supports[i].enabled = false;
      add("Поддержка", name(K.gem(s.id)), copy);
    });
    plan.skills.forEach((s, i) => {
      if (!s.enabled || i === plan.main) return;
      const copy = structuredClone(plan);
      copy.skills[i].enabled = false;
      add("Умение", name(K.gem(s.id)), copy);
    });
    for (const [slot, x] of Object.entries(plan.gear)) {
      if (!K.activeSlot(plan, slot, state.ids)) continue;
      const next = K.replace(plan, slot, null, state.ids);
      const label =
        slot === "Weapon 1" && plan.gear["Weapon 2"] && !next.gear["Weapon 2"]
          ? "Обе руки"
          : K.slotLabel(slot);
      add(label, name(K.info(x)), next);
    }
    current.impact = rows;
    if (queue.length && !worker && !failure) startEngine();
    if (ready) next();
    paintImpact();
  }
  function paintImpact() {
    const box = by("bpImpact");
    if (box && baseResult())
      box.innerHTML = R.impact(plan, baseResult(), current.impact);
  }
  function calculate() {
    clearTimeout(timer);
    if (view === "top") {
      const guide = Top.selection()?.build;
      current = { base: job(plan), guide: guide && job(guide.loadout, guide) };
      queue = guide
        ? [current.guide, ...(Top.comparing() ? [current.base] : [])]
        : [];
    } else {
      const c =
        view === "craft" && craft?.item && !C.applyIssue(craft, plan)
          ? craft
          : null;
      preview = c ? K.replace(plan, c.slot, c.item, state.ids) : null;
      current = { base: job(plan), trial: preview && job(preview) };
      queue = [current.base, ...(preview ? [current.trial] : [])];
    }
    if (!worker && !failure && queue.some((j) => !cache.has(j.key)))
      startEngine();
    paint();
    if (!ready || failure) return;
    timer = setTimeout(next, 65);
  }
  const baseResult = () => current && cache.get(current.base.key);
  function paint() {
    const el = by("bpSummary"),
      mini = by("bpMini");
    if (!opened || (!el && view !== "top")) return;
    const base = baseResult(),
      trial = current?.trial && cache.get(current.trial.key);
    const chosen = preview || plan,
      r = preview ? trial : base;
    const prior = preview && base ? R.data(plan, base) : pinned;
    const loading = !ready
      ? "Загружаю Path of Building 2…"
      : "Считаю показатели…";
    const message = failure
      ? `<div class="bp-pad"><h3>Расчёт недоступен</h3><p>Не удалось рассчитать этот вариант. Можно изменить сборку или повторить загрузку.</p>${btn("retry", "Повторить")}<details><summary>Подробности</summary><p>${e(failure)}</p></details></div>`
      : `<div class="bp-pad bp-loading" role="status">${loading}</div>`;
    if (view === "top") {
      Top.stats(
        current?.guide && cache.get(current.guide.key),
        base,
        plan,
        message,
      );
      return;
    }
    if (base) {
      R.modes(plan, base);
      R.granted(plan, base);
      P.refresh(base);
    }
    if (view === "craft" && preview) R.itemStats(craft.slot, trial, base);
    const shown = !!(r && base);
    el.innerHTML = shown
      ? R.summary(chosen, r, prior, !!preview, view, !!pinned)
      : message;
    if (mini) {
      const s = shown && R.data(chosen, r);
      mini.innerHTML = shown
        ? `<b>${U.fmt(s.CombinedDPS, 1)} DPS${prior ? R.delta(s.CombinedDPS, prior.CombinedDPS, "", false, true) : ""}</b><span>${U.fmt(s.Life)} здоровья</span><span>Итоги ↓</span>`
        : failure
          ? "Расчёт недоступен"
          : loading;
    }
    if (view === "details" && by("bpDetails"))
      by("bpDetails").innerHTML = shown
        ? R.details(plan, base, pinned)
        : message;
    paintImpact();
  }
  function setView(key) {
    if (view === "top" && key !== "top")
      leaveGallery(key === "craft" ? "craft" : "build");
    view = key;
    if (key !== "top" && state.loadout !== plan) {
      state.loadout = plan;
      write("poe-draft", state);
    }
    if (view === "craft" && !craft)
      craft = C.create("Weapon 1", plan.gear["Weapon 1"]);
    root.scrollTop = 0;
    render(true);
  }
  function leaveGallery(tab = "build") {
    galleryDraft = null;
    Top.syncLocation(tab);
  }
  function openGuides(level) {
    Top.forCharacter(
      state.hero,
      level ??
        state.progression?.level ??
        (!state.loadout?.example && state.loadout?.level),
      state.progression,
    );
    if (opened) return setView("top");
    // A tree undo can replace the draft while the gallery is hidden.
    galleryDraft = state;
    view = "top";
    root.scrollTop = 0;
    by("buildTab").click();
  }
  function applyGuide(id, toTree, treeOnly = false) {
    const guide = Top.selection();
    if (
      !guide ||
      guide.id !== id ||
      (treeOnly && state.hero !== guide.build.hero)
    )
      return;
    const step = Top.step();
    const apply = () => {
      record();
      pinned =
        Top.comparing() && baseResult() ? R.data(plan, baseResult()) : null;
      leaveGallery(toTree ? "" : "build");
      view = "plan";
      craft = null;
      root.scrollTop = 0;
      const build = structuredClone(guide.build);
      build.progression ??= {
        level: build.loadout.level,
        guide: id,
        kitVersion: 2,
      };
      if (treeOnly) {
        build.progression.treeOnly = true;
        build.loadout = {
          ...structuredClone(plan),
          level: build.loadout.level,
        };
        if (state.character) build.character = state.character;
      }
      restore(build);
      if (toTree) {
        by("treeTab").click();
        if (step && state.ids.includes(step))
          routeFocus(state.ids.indexOf(step));
        else
          fitTree([
            start,
            ...state.ids
              .map((id) => graph[id])
              .filter((n) => !n.ascendancyName),
          ]);
      } else home();
      toast(
        "Открыт билд «" + guide.title + "». Вернуть прежний можно кнопкой ↶",
      );
    };
    if (
      !state.ids.length &&
      !state.character &&
      !craft &&
      (!state.loadout || plan.example)
    )
      return apply();
    P.confirm(
      "Открыть «" + guide.title + "»?",
      (treeOnly
        ? "Изменятся уровень, дерево и восхождение. Ваши вещи, умения и условия боя сохранятся. Проверьте их требования после смены дерева."
        : "Будут заменены дерево, предметы, умения и условия боя в черновике.") +
        " Предыдущий билд можно вернуть кнопкой ↶. Сохранённые копии останутся в «Моих билдах»." +
        (craft
          ? " Неприменённые изменения предмета в крафте будут потеряны."
          : ""),
      treeOnly ? "Применить дерево" : "Открыть билд",
      apply,
    );
  }
  function render(fresh = false) {
    if (!opened || !plan) return;
    const detailState = new Map(
      [...root.querySelectorAll("details[id]")].map((el) => [el.id, el.open]),
    );
    const before = by("bpModList")?.scrollTop || 0;
    const focus = document.activeElement?.dataset?.field;
    const page = {
      top: () => Top.page(),
      plan: () => U.equipment(plan) + U.skills(plan),
      craft: () => C.itemCard(craft, plan) + C.picker(craft),
      config: () => U.config(plan),
      details: () => '<div id="bpDetails"></div>',
    }[view]();
    const views = {
      plan: "Сборка",
      ...(Top ? { top: "Топ билдов" } : {}),
      craft: "Свойства и крафт",
      config: "Бой",
      details: "Расчёты",
    };
    const actions =
      view === "top"
        ? btn("view", "К моей сборке", "plan", "bp-link bt-return")
        : view === "craft"
          ? btn("pasteItem", "Вставить из игры", craft.slot, "bp-link") +
            btn("cancel", "← К сборке", "", "bp-link")
          : `<div class="bp-inline">${plan.example ? '<span class="bp-example">Пример</span>' : btn("example", "Загрузить пример", "", "bp-link")}${btn("blank", "С нуля", "", "bp-link")}</div>` +
            btn("undo", "↶", "", "bp-history", "Отменить", !past.length) +
            btn("redo", "↷", "", "bp-history", "Повторить", !future.length);
    root.innerHTML = `<div class="bp-shell">
     <div class="bp-top">${tabs("view", views, view)}<div class="bp-actions">${actions}</div></div>
     ${
       view === "top"
         ? page
         : `<button class="bp-mini" data-act="summary" id="bpMini"></button>
     <div class="bp-grid bp-view-${view}">${page}<div class="bp-card bp-summary" id="bpSummary"></div></div>`
     }
     <div class="bp-source">Планировщик PoE 2 · <a href="https://poe2db.tw/ru/Modifiers" rel="noopener noreferrer" target="_blank">PoE2DB</a> · <a href="https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2" rel="noopener noreferrer" target="_blank">Path of Building Community</a> · Данные и изображения © Grinding Gear Games · Неофициальный проект</div>
   </div>`;
    if (view === "top") {
      galleryDraft = state;
      preview = null;
      queue = [];
      clearTimeout(timer);
      if (Top.ready()) Top.mount(calculate);
      else
        Top.load()
          .then(() => {
            if (opened && view === "top" && by("btPending")) render(true);
          })
          .catch((err) => {
            if (by("btPending"))
              by("btPending").innerHTML =
                e(err.message) + btn("view", "Повторить", "top");
          });
      return;
    }
    if (view === "plan") Top.showChanges(by("bpUpgrades"), state.progression);
    calculate();
    if (!fresh) {
      for (const [k, v] of detailState) if (by(k)) by(k).open = v;
      if (by("bpModList")) by("bpModList").scrollTop = before;
      if (focus)
        [...root.querySelectorAll("[data-field]")]
          .find((el) => el.dataset.field === focus)
          ?.focus({ preventScroll: true });
    }
  }
  function commit(
    next,
    { back = false, example = false, replaceKit = false } = {},
  ) {
    record();
    plan = K.sanitize({ ...next, example });
    craft = null;
    state.loadout = plan;
    if (replaceKit && state.progression) state.progression.treeOnly = true;
    if (state.progression && state.progression.level !== plan.level) {
      state.progression = { ...state.progression, level: plan.level };
      toast("Уровень изменён. Обновите дерево через «Маршрут прокачки».");
      if (back) {
        view = "plan";
        root.scrollTop = 0;
      }
      return refresh();
    }
    write("poe-draft", state);
    by("undo").disabled = false;
    by("redo").disabled = true;
    if (back) setView("plan");
    else render();
  }
  function update(fn) {
    const next = structuredClone(plan);
    fn(next, next.skills[next.main]);
    commit(next);
  }
  let levelTimer;
  async function changeLevel(input) {
    clearTimeout(levelTimer);
    const level = input.valueAsNumber;
    if (!input.isConnected || !opened || view !== "plan") return;
    if (!BuildLevel.settings({ level })) {
      input.value = plan.level;
      return toast("Укажите целый уровень от 1 до 100.");
    }
    if (level === plan.level) return;
    try {
      // A saved draft can open directly in the editor before the gallery has
      // ever loaded. Ignore a late response after another edit or navigation.
      if (
        !Top.ready() &&
        (state.progression?.guide || (!state.character && plan.skills.length))
      ) {
        try {
          await Top.load();
        } catch (err) {
          // Free-form builds must remain editable without the catalogue.
          if (state.progression?.guide || plan.example) throw err;
        }
        if (
          !input.isConnected ||
          !opened ||
          view !== "plan" ||
          input.valueAsNumber !== level
        )
          return;
      }
      const focus = document.activeElement === input;
      const next = Top.ready() && Top.relevel(state, level);
      if (next) {
        record();
        restore(next);
      } else
        update((p) => {
          p.level = level;
        });
      if (focus)
        root
          .querySelector('[data-field="level"]')
          ?.focus({ preventScroll: true });
    } catch (err) {
      if (!input.isConnected || input.valueAsNumber !== level) return;
      input.value = plan.level;
      toast(err.message);
    }
  }
  function treeChanged() {
    if (!available || !opened) return;
    if (view === "top" && galleryDraft && state !== galleryDraft) {
      leaveGallery();
      view = "plan";
      root.scrollTop = 0;
    }
    const changed = !plan || state.loadout !== plan;
    if (changed) {
      plan = state.loadout
        ? K.sanitize(state.loadout)
        : K.sanitize(K.starter(state.hero));
      if (view !== "top") {
        state.loadout = plan;
        write("poe-draft", state);
      }
      craft = null;
    }
    if (
      view === "craft" &&
      (!craft || !Object.hasOwn(C.chooseSlots(), craft.slot))
    )
      craft = C.create("Weapon 1", plan.gear["Weapon 1"]);
    root.style.setProperty("--bp-hero", 'url("' + asset(state.hero) + '")');
    render(changed);
  }
  async function show() {
    opened = true;
    clearTimeout(releaseTimer);
    try {
      if (!available) {
        root.innerHTML =
          '<div class="bp-loading bp-pad">Открываю каталог предметов и умений…</div>';
        if (location.protocol === "file:" && !window.inlineEngine) {
          fileEngine ??= new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "assets/pob-engine.js";
            script.onerror = () => {
              fileEngine = null;
              reject(
                Error("Не удалось открыть файл расчётов рядом с index.html."),
              );
            };
            script.onload = resolve;
            document.head.append(script);
          });
        }
        await Promise.all([BuildImport.load(), fileEngine]);
        for (const key of ["items", "gems"]) {
          let url = asset("build-" + key);
          // The standalone sprite sheets exceed the size limit of CSS
          // custom properties. Keep one short URL per sheet for this page.
          if (url.startsWith("data:image/webp;base64,")) {
            const bytes = atob(url.slice(url.indexOf(",") + 1));
            const data = Uint8Array.from(bytes, (ch) => ch.charCodeAt(0));
            url = URL.createObjectURL(new Blob([data], { type: "image/webp" }));
          }
          document.documentElement.style.setProperty(
            "--bp-" + key,
            'url("' + url + '")',
          );
        }
        available = true;
      }
      treeChanged();
    } catch (err) {
      console.error(err);
      root.innerHTML =
        '<div class="bp-pad"><p>' +
        e(err.message) +
        "</p>" +
        btn("reload", "Попробовать ещё раз") +
        "</div>";
    }
  }
  function hide(tab = "") {
    if (view === "top") Top.syncLocation(tab);
    opened = false;
    clearTimeout(releaseTimer);
    if (worker)
      releaseTimer = setTimeout(() => {
        if (!opened) shutdown();
      }, 60000);
    queue = [];
    clearTimeout(timer);
    if (by("buildPicker").open) by("buildPicker").close();
  }
  function editSlot(slot, item) {
    craft = C.create(slot, item);
    setView("craft");
  }
  function pickItem(slot, paste = false) {
    P.open(
      "item",
      plan,
      baseResult(),
      slot,
      (x, target) => editSlot(target || slot, x),
      paste ? "paste" : "base",
    );
  }
  function click(act, key) {
    if (view === "top" && ["btApply", "btTree", "btTreeOnly"].includes(act))
      return applyGuide(key, act !== "btApply", act === "btTreeOnly");
    if (view === "top" && act.startsWith("bt")) return Top.click(act, key);
    switch (act) {
      case "levelGuide":
        return openGuides(plan.level);
      case "reload":
        return show();
      case "retry":
        failure = "";
        return calculate();
      case "impact":
        return impacts();
      case "summary":
        return by("bpSummary").scrollIntoView({
          block: "start",
          behavior: "smooth",
        });
      case "view":
        return setView(key);
      case "tree":
      case "undo":
      case "redo":
        return by(act === "tree" ? "treeTab" : act).click();
      case "example":
      case "blank": {
        const example = act === "example";
        return P.confirm(
          example ? "Загрузить пример?" : "Начать с нуля?",
          "Экипировка, умения и условия боя будут заменены. Дерево сохранится. Изменение можно отменить.",
          example ? "Загрузить" : "Начать",
          () =>
            commit(example ? K.starter(state.hero) : K.blank(), {
              back: true,
              example,
              replaceKit: true,
            }),
        );
      }
      case "slot":
        return plan.gear[key] ? editSlot(key, plan.gear[key]) : pickItem(key);
      case "pickItem":
      case "pasteItem":
        return pickItem(key, act === "pasteItem");
      case "apply": {
        const issue = C.applyIssue(craft, plan);
        if (issue) throw Error(issue);
        const next = K.replace(plan, craft.slot, craft.item, state.ids);
        const removed = plan.gear["Weapon 2"] && !next.gear["Weapon 2"];
        commit(next, { back: true });
        toast(
          removed
            ? "Изменения применены. Предмет в левой руке снят."
            : "Предмет добавлен в сборку.",
        );
        return;
      }
      case "unequip":
        return commit(K.replace(plan, key, null, state.ids), { back: true });
      case "cancel":
        craft = null;
        return setView("plan");
      case "granted": {
        const [id, level, grant] = key.split(":");
        return update((next) => {
          next.main = next.skills.length;
          next.skills.push({ ...K.skill(id, Number(level)), grant });
        });
      }
      case "pickSkill":
        return P.open("skill", plan, baseResult(), "", (id) =>
          update((next) => {
            next.main = next.skills.length;
            next.skills.push(
              K.skill(
                id,
                Math.min(
                  K.gem(id).max,
                  Math.max(1, Math.round(next.level / 4)),
                ),
              ),
            );
          }),
        );
      case "pickSupport":
        return P.open("support", plan, baseResult(), "", (id) =>
          update((_, g) => g.supports.push({ id, enabled: true })),
        );
      case "dropSupport":
        return update((_, g) => g.supports.splice(+key, 1));
      case "main":
        if (+key !== plan.main)
          update((next) => {
            next.main = +key;
            next.skills[+key].enabled = true;
          });
        return;
      case "dropSkill":
        return update((next) => {
          next.skills.splice(+key, 1);
          if (+key < next.main) next.main--;
        });
      case "pin":
        pinned = pinned ? null : R.data(plan, baseResult());
        paint();
        toast(
          pinned
            ? "Показатели запомнены. Меняйте билд и смотрите разницу."
            : "Сравнение снято.",
        );
        return;
      case "resetConfig":
        return update((next) => {
          next.config = K.blank().config;
          next.quests = false;
          delete next.questSpirit;
        });
    }
    if (view !== "craft") return;
    const result = C.action(craft, act, key);
    if (result?.choices)
      return P.replace(craft, key, result.choices, (n) => {
        C.action(craft, act, key, n);
        render();
      });
    if (result) {
      render();
      if (
        ["clearSearch", "craftMode", "availability", "runes", "grade"].includes(
          act,
        )
      )
        by("bpModList").scrollTop = 0;
      if (act === "runes")
        by("bpCandidates").scrollIntoView({ block: "nearest" });
    }
  }
  function change(input) {
    if (view === "top") return Top.filter(input);
    const key = input.dataset.field;
    if (!key) return;
    const value = input.type === "checkbox" ? input.checked : input.value;
    const [k, i] = key.split(":");
    if (k === "slot") return editSlot(value, plan.gear[value]);
    if (view === "craft") {
      if (C.change(craft, key, value)) {
        render();
        if (["source", "tag", "sort", "side", "replace"].includes(key))
          by("bpModList").scrollTop = 0;
      }
      return;
    }
    if (k === "hero" || k === "asc") {
      const updateChoice = () => {
        by(k).value = value;
        by(k).onchange();
      };
      if (state.ids.length) {
        input.value = state[k];
        P.confirm(
          "Изменить " + (k === "hero" ? "класс" : "восхождение") + "?",
          k === "hero"
            ? "Выбранные узлы дерева будут сброшены. Предметы и умения вашей сборки сохранятся."
            : "Недоступные узлы восхождения будут сняты. Действие можно отменить.",
          "Изменить",
          updateChoice,
        );
      } else updateChoice();
      return;
    }
    if (k === "level") return changeLevel(input);
    update((next, g) => {
      if (k === "quests") next[k] = value;
      if (k === "questSpirit") next.questSpirit = +value;
      if (k === "gemLevel") g.level = value;
      if (k === "gemQuality") g.quality = value;
      if (k === "set") {
        g.set = value;
        g.effect =
          baseResult()?.modes[(g.active || 1) - 1]?.id || K.gem(g.id).effect;
      }
      if (k === "active") {
        g.active = value;
        delete g.effect;
        delete g.set;
        delete g.part;
        delete g.stages;
      }
      if (["part", "stages", "include", "count"].includes(k)) g[k] = value;
      if (k === "support") g.supports[i].enabled = value;
      if (k === "enabled") next.skills[i].enabled = value;
      if (k === "cfg") {
        if (value === "" || value === false) delete next.config[i];
        else next.config[i] = value;
        if (i === "conditionFullLife" && value)
          delete next.config.conditionLowLife;
        if (i === "conditionLowLife" && value)
          delete next.config.conditionFullLife;
      }
    });
  }
  root.addEventListener("click", (event) => {
    const el = event.target.closest("button[data-act]");
    if (!el || el.disabled) return;
    try {
      if (view === "top" && el.dataset.step)
        Top.click("btStep", el.dataset.step);
      click(el.dataset.act, el.dataset.key);
    } catch (err) {
      toast(err.message);
    }
  });
  root.addEventListener("change", (event) => {
    try {
      change(event.target);
    } catch (err) {
      toast(err.message);
      render();
    }
  });
  root.addEventListener("input", (event) => {
    const el = event.target;
    if (view === "top") return Top.input(el);
    if (view === "plan" && el.dataset.field === "level") {
      clearTimeout(levelTimer);
      if (el.value && el.validity.valid)
        levelTimer = setTimeout(() => changeLevel(el), 400);
      return;
    }
    if (el.id === "bpModQuery") {
      craft.q = el.value;
      C.search(craft);
    }
    if (el.type === "range") el.nextElementSibling.value = el.value;
  });
  document.addEventListener("keydown", (event) => {
    if (
      opened &&
      view === "plan" &&
      event.target.dataset?.field === "level" &&
      event.key === "Enter"
    ) {
      event.preventDefault();
      return changeLevel(event.target);
    }
    if (
      opened &&
      view === "top" &&
      event.target.id === "btLevel" &&
      event.key === "Enter"
    ) {
      event.preventDefault();
      return Top.click("btMatch");
    }
    if (
      !opened ||
      dialog.open ||
      by("buildPicker").open ||
      /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)
    )
      return;
    if (view === "top") {
      if (event.key === "/" && by("btQuery")?.offsetWidth) {
        event.preventDefault();
        by("btQuery").focus();
      } else if (
        event.key === "Escape" &&
        root.querySelector(".bt-back")?.offsetWidth
      ) {
        Top.click("btBack");
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.code === "KeyZ") {
      event.preventDefault();
      if (view === "craft") {
        if (!event.shiftKey) click("undoItem");
      } else by(event.shiftKey ? "redo" : "undo").click();
    }
  });
  window.Planner = {
    openGuides,
    show,
    hide,
    treeChanged,
    guide: () => (opened && view === "top" ? Top.visible() : null),
  };
})();
