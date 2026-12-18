// Character imports are parsed locally. Never persist the source document or OAuth session.
(() => {
  const maxBytes = 6 * 1024 * 1024;
  const norm = (v) =>
    String(v || "")
      .toLowerCase()
      .replace(/[\s_-]/g, "");
  const alias = new Map();
  for (const [hero, c] of Object.entries(classes)) {
    for (const name of [hero, c.name, DATA.aliases[hero]])
      alias.set(norm(name), { hero, asc: "" });
    for (const [asc, name] of Object.entries(c.asc))
      for (const value of [asc, name, DATA.aliases[asc]])
        alias.set(norm(value), { hero, asc });
  }
  const lookup = new Map();
  for (const [key, n] of Object.entries(nodes)) {
    lookup.set(key, key);
    if (n.gameId) lookup.set(n.gameId, key);
  }
  const list = (s) => s?.match(/\d+/g) || [];
  function fromPoB(text) {
    if (/<!DOCTYPE/i.test(text)) throw Error("Неподдерживаемый XML.");
    const doc = new DOMParser().parseFromString(text, "application/xml");
    const tree = doc.querySelector("Tree"),
      spec =
        tree?.querySelectorAll("Spec")[
          Number(tree.getAttribute("activeSpec") || 1) - 1
        ];
    if (!spec?.hasAttribute("nodes") || doc.querySelector("parsererror"))
      throw Error("Не найдено активное дерево Path of Building 2.");
    const build = doc.querySelector("Build");
    const attrs = {};
    const ov = spec.querySelector("AttributeOverride");
    ["strNodes", "dexNodes", "intNodes"].forEach((k, i) => {
      for (const id of list(ov?.getAttribute(k))) attrs[id] = i;
    });
    const sets = {};
    for (const k of [1, 2, 3]) {
      const ids = list(
        spec.querySelector("WeaponSet" + k)?.getAttribute("nodes"),
      );
      if (ids.length) sets[k] = ids;
    }
    const special = new Set(Object.values(sets).flat());
    return {
      name: build?.getAttribute("characterName") || "Path of Building 2",
      level: build?.getAttribute("level"),
      job:
        spec.getAttribute("ascendancyInternalId") ||
        build?.getAttribute("ascendClassName") ||
        spec.getAttribute("classInternalId") ||
        build?.getAttribute("className"),
      base:
        spec.getAttribute("classInternalId") ||
        build?.getAttribute("className"),
      ids: list(spec.getAttribute("nodes")).filter((id) => !special.has(id)),
      attrs,
      sets,
      version: spec.getAttribute("treeVersion"),
      equipmentData: window.BuildImport.extractPoB(doc),
    };
  }
  function fromJson(raw) {
    const c = raw?.character ?? raw,
      p = c?.passives;
    if (!p || (c.realm && c.realm !== "poe2"))
      throw Error("Нужен персонаж PoE 2 с деревом пассивных умений.");
    const plan = Array.isArray(p),
      ids = [],
      attrs = {},
      sets = {};
    const add = (item, set) => {
      const id = String(item?.id ?? item);
      if (set) (sets[set] ??= []).push(id);
      else ids.push(id);
    };
    if (plan) {
      for (const n of p) add(n, Number(n?.weapon_set) || 0);
    } else {
      if (!Array.isArray(p.hashes))
        throw Error("У персонажа нет списка пассивных навыков.");
      for (const id of p.hashes) add(id);
      for (const k of [1, 2, 3])
        for (const id of p.specialisations?.["set" + k] || []) add(id, k);
      for (const [id, v] of Object.entries(p.skill_overrides || {})) {
        const i = [
          ["strength", "сила"],
          ["dexterity", "ловкость"],
          ["intelligence", "интеллект"],
        ].findIndex((names) => names.includes(norm(v?.name)));
        if (i >= 0) attrs[id] = i;
      }
    }
    return {
      name: String(c.name || "Персонаж").slice(0, 64),
      job: c.ascendancy || c.class,
      base: c.class,
      level: c.level,
      league: c.league,
      ids,
      attrs,
      sets,
      plan,
      equipmentData: window.BuildImport.extractJson(c),
    };
  }
  async function parse(text) {
    text = text.trim();
    if (!text || text.length > maxBytes)
      throw Error("Выберите файл до 6 МБ или вставьте код.");
    if (text.startsWith("{")) return fromJson(JSON.parse(text));
    if (text.startsWith("<")) return fromPoB(text);
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const reader = new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"))
      .getReader();
    const parts = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((total += value.byteLength) > maxBytes) {
        await reader.cancel();
        throw Error("После распаковки файл превышает 6 МБ.");
      }
      parts.push(value);
    }
    return fromPoB(await new Blob(parts).text());
  }
  function candidate(data, hero, asc, set) {
    const extra = new Map();
    for (const overrides of [
      classes[hero].overrides,
      classes[hero].variants[asc] || {},
    ])
      for (const [id, n] of Object.entries(overrides)) {
        extra.set(n.hash, id);
        extra.set(n.gameId, id);
      }
    const ids = new Set(),
      attrs = {};
    const skipped = [];
    for (const raw of [...data.ids, ...(data.sets[set] || [])]) {
      const id = extra.get(raw) || lookup.get(raw);
      if (!id) {
        skipped.push(raw.slice(0, 72));
        continue;
      }
      const n = nodes[id];
      if (n.classStartIndex || n.isAscendancyStart || n.isMastery) continue;
      ids.add(id);
      if (n.isGenericAttribute && data.attrs[raw] != null)
        attrs[id] = data.attrs[raw];
    }
    const state = { hero, asc, ids: [...ids], attrs, character: data.name };
    const graph = buildGraph(state);
    pruneTree(state, graph.graph, graph.start, graph.ascStart);
    for (const id of ids)
      if (!state.ids.includes(id))
        skipped.push(nodes[id].name + " (" + id + ")");
    return {
      state,
      lost: skipped.length,
      skipped,
      unassigned: state.ids.filter(
        (id) => nodes[id].isGenericAttribute && attrs[id] == null,
      ).length,
    };
  }
  function field(tag, parent = body, text = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  async function previewImport(data) {
    await window.BuildImport.convert(data);
    if (!dialog.open) return;
    const hasKit = Object.values(data.loadouts || {}).some(
      (plan) => Object.keys(plan.gear).length || plan.skills.length,
    );
    if (
      !hasKit &&
      !data.ids.length &&
      !Object.values(data.sets).some((a) => a.length)
    )
      throw Error(
        data.missed?.length
          ? "Не удалось распознать предметы и умения. Проверьте выбранный набор и версию игры."
          : "Список навыков пуст.",
      );
    if (data.ids.length > 6000) throw Error("Слишком много узлов.");
    modal("Проверка импорта");
    field(
      "b",
      body,
      [data.name, data.level && "Ур. " + data.level, data.league]
        .filter(Boolean)
        .join(" · "),
    );
    const auto = alias.get(norm(data.job)) || alias.get(norm(data.base));
    const hero = field("select", field("label", body, "Класс"));
    hero.add(new Option("Выберите класс", ""));
    for (const [k, c] of Object.entries(classes))
      hero.add(new Option(c.name, k));
    hero.value = auto?.hero || "";
    const asc = field("select", field("label", body, "Восхождение"));
    const set = field("select", field("label", body, "Набор оружия"));
    for (const key of Object.keys(data.sets))
      set.add(new Option("Набор " + key, key));
    set.add(new Option("Только общие узлы", ""));
    if (data.weaponSet && data.sets[data.weaponSet])
      set.value = String(data.weaponSet);
    if (
      hasKit &&
      !data.loadout.skills.length &&
      !Object.keys(data.loadout.gear).length
    ) {
      const equipped = Object.keys(data.loadouts).find(
        (key) => Object.keys(data.loadouts[key].gear).length,
      );
      if (equipped && data.sets[equipped]) set.value = equipped;
    }
    set.parentElement.hidden = !Object.keys(data.sets).length;
    let include, description;
    if (hasKit) {
      const label = field("label", body);
      description = field("span", label);
      include = field("input", label);
      include.type = "checkbox";
      label.className = "bp-include";
      include.checked = true;
      include.onchange = update;
    }
    if (data.missed?.length)
      field(
        "p",
        body,
        "Пропущено или распознано частично — " +
          data.missed.slice(0, 14).join(", ") +
          ".",
      );
    const report = field("p");
    const row = actions();
    button(row, "Назад", openImport);
    let chosen;
    const apply = button(
      row,
      "Импортировать",
      () => {
        if (!chosen) return;
        record();
        restore(chosen);
        clearSearch();
        home();
        aside.classList.remove("open");
        dialog.close();
        toast(
          include?.checked && !include.disabled
            ? by("build").hidden
              ? "Билд импортирован. Откройте «Билды» для расчёта."
              : "Билд импортирован."
            : "Дерево загружено. Отменить можно стрелкой назад.",
        );
      },
      "gold",
    );
    function update() {
      chosen = null;
      apply.disabled = true;
      const kit = data.loadouts?.[set.value] || data.loadout;
      if (include) {
        const gearCount = Object.keys(kit.gear).length;
        const skillCount = kit.skills.length;
        include.disabled = !gearCount && !skillCount;
        description.textContent = include.disabled
          ? "В этом наборе нет предметов и умений."
          : "Импортировать предметы (" +
            gearCount +
            ") и умения (" +
            skillCount +
            ")";
      }
      if (!hero.value) {
        report.textContent = "Класс не указан в файле. Выберите его из списка.";
        return;
      }
      const result = candidate(data, hero.value, asc.value, set.value);
      const count = result.state.ids.length;
      const messages = ["Доступно для импорта узлов — " + count + "."];
      if (result.lost)
        messages.push(
          "Пропущено неизвестных или несвязанных узлов — " + result.lost + ".",
        );
      if (result.unassigned)
        messages.push(
          "Без выбранной характеристики — " +
            result.unassigned +
            ". Их можно настроить на дереве.",
        );
      if (data.plan)
        messages.push(
          "Файл .build содержит план прокачки. Учитываются все уровни.",
        );
      if (data.version && !/^1[._]0$/.test(data.version))
        messages.push(
          "Версия исходного дерева — " +
            data.version +
            ". Проверьте совпадение с 1.0.",
        );
      if (count > 150)
        messages.push("Превышен лимит импорта. Проверьте набор оружия.");
      report.textContent = messages.join(" ");
      if (result.lost) {
        const details = field("details", report);
        field("summary", details, "Пропущенные узлы");
        for (const item of result.skipped) field("div", details, item);
      }
      const withKit = include?.checked && !include.disabled;
      if ((count > 0 || withKit) && count <= 150) {
        if (withKit) result.state.loadout = kit;
        else if (state.loadout) result.state.loadout = state.loadout;
        else if (data.level)
          result.state.loadout = {
            ...BuildKit.blank(),
            level: BuildKit.int(data.level, 1, 100),
          };
        chosen = result.state;
        apply.disabled = false;
      }
    }
    function populate() {
      asc.replaceChildren(new Option("Без восхождения", ""));
      for (const [id, name] of Object.entries(classes[hero.value]?.asc || {}))
        asc.add(new Option(name, id));
      if (auto?.hero === hero.value) asc.value = auto.asc;
      update();
    }
    hero.onchange = populate;
    asc.onchange = set.onchange = update;
    populate();
  }
  async function post(route, data) {
    const res = await fetch("/poe/" + route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok)
      throw Error(
        res.status === 429
          ? "Слишком много запросов. Повторите позже."
          : "Не удалось получить персонажа. Повторите вход.",
      );
    return res.json();
  }
  let session;
  function disconnect() {
    if (session) post("close", { sid: session }).catch(() => {});
    session = null;
  }
  dialog.addEventListener("close", disconnect);
  async function connect(status, btn) {
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      status.textContent = "Разрешите открытие окна входа.";
      return;
    }
    popup.opener = null;
    btn.disabled = true;
    try {
      const { sid, url } = await post("login", {});
      if (!status.isConnected || !dialog.open) {
        popup.close();
        await post("close", { sid });
        return;
      }
      session = sid;
      popup.location = url;
      status.textContent =
        "Подтвердите доступ к персонажам на сайте Path of Exile.";
      while (session === sid && dialog.open) {
        await new Promise((r) => setTimeout(r, 1200));
        if (session !== sid) return;
        const { characters } = await post("list", { sid });
        if (session !== sid) return;
        if (!characters) {
          if (popup.closed) break;
          continue;
        }
        popup.close();
        status.textContent = characters.length
          ? "Выберите персонажа"
          : "На аккаунте нет персонажей PoE 2.";
        if (!characters) break;
        const sel = field("select", status);
        for (const c of characters)
          sel.add(
            new Option(
              [c.name, c.class, c.level && "Ур. " + c.level, c.league]
                .filter(Boolean)
                .join(" · "),
              c.name,
            ),
          );
        button(status, "Загрузить дерево", async (e) => {
          e.currentTarget.disabled = true;
          try {
            const c = await post("import", { sid, name: sel.value });
            if (session === sid) {
              await previewImport(fromJson(c));
              disconnect();
            }
          } catch (err) {
            if (session === sid) {
              status.textContent = err.message;
              btn.disabled = false;
              disconnect();
            }
          }
        });
        return;
      }
    } catch (err) {
      if (status.isConnected) status.textContent = err.message;
      popup.close();
    }
    btn.disabled = false;
    disconnect();
  }
  async function openImport() {
    disconnect();
    modal("Импорт персонажа");
    const online = field("div");
    field("b", body, "Код или файл");
    const input = field("textarea");
    input.placeholder = "Вставьте код Path of Building 2 или JSON персонажа";
    input.maxLength = maxBytes;
    const file = field("input");
    file.type = "file";
    file.accept = ".build,.json,.xml,.txt,.pob";
    field(
      "div",
      body,
      "Файлы обрабатываются на вашем устройстве. Поддерживаются .build, .xml и .json.",
    );
    const help = field("details");
    field("summary", help, "Как перенести персонажа из игры?");
    field(
      "p",
      help,
      "В Path of Building 2 откройте Import/Export Build и войдите через Authorize with Path of Exile. Выберите персонажа и импортируйте дерево через Passive Tree and Jewels, затем предметы и умения через Items and Skills. В разделе экспорта нажмите Generate, затем Copy. Вставьте код в поле выше.",
    );
    const error = field("div");
    error.className = "importError";
    error.role = "alert";
    const submit = button(
      actions(),
      "Проверить дерево",
      async () => {
        submit.disabled = true;
        error.textContent = "";
        try {
          const f = file.files[0];
          if (f?.size > maxBytes) throw Error("Файл превышает 6 МБ.");
          const data = await parse(f ? await f.text() : input.value);
          if (input.isConnected && dialog.open) await previewImport(data);
        } catch (err) {
          error.textContent = /^[А-ЯЁ]/.test(err.message)
            ? err.message
            : "Не удалось прочитать данные. Проверьте код или формат файла.";
        } finally {
          submit.disabled = false;
        }
      },
      "gold",
    );
    file.onchange = () => {
      if (file.files.length) input.value = "";
    };
    input.oninput = () => {
      file.value = "";
    };
    if (location.protocol === "file:") {
      online.textContent =
        "Для прямого входа нужен локальный сервер с OAuth-клиентом GGG. Здесь доступен импорт по коду или файлу.";
      return;
    }
    try {
      const { enabled } = await (await fetch("/poe/status")).json();
      if (enabled) {
        const btn = button(online, "Войти через Path of Exile", () =>
          connect(status, btn),
        );
        const status = field("div", online);
      } else
        online.textContent =
          "Прямой вход пока не настроен. Перенесите персонажа через Path of Building 2.";
    } catch {
      online.textContent = "Сервер входа недоступен. Используйте код или файл.";
    }
  }
  by("import").onclick = openImport;
})();
