// Catalogue dialog. Cache normalized search rows, render only the visible page.
(() => {
  const K = BuildKit,
    {
      e,
      name,
      multiline,
      btn,
      tabs,
      select,
      icon,
      requirements,
      baseStats,
      gemTypes,
      weaponText,
      toggle,
      statText,
    } = BuildUI;
  const box = by("buildPicker");
  let gear, gems, mode, kind, target, p, complete, report;
  const order = (a, b) =>
    a.lvl - b.lvl || name(a.record).localeCompare(name(b.record), "ru");
  function index() {
    if (gear) return;
    gear = [];
    gems = [];
    for (const [id, g] of Object.entries(K.db().gems)) {
      gems.push({
        id,
        record: g,
        lvl: g.tier || 25,
        type: g.type,
        support: g.type === "Support",
        q: K.normal(
          [
            g.en,
            g.ru,
            g.tags,
            g.desc,
            g.descriptionEnglish,
            g.weapon,
            weaponText(g.weapon),
            gemTypes[g.type],
          ].join(" "),
        ),
      });
    }
    for (const unique of [false, true]) {
      for (const [id, d] of Object.entries(
        unique ? K.db().uniques : K.db().bases,
      )) {
        const b = unique ? K.db().bases[d.base] : d;
        gear.push({
          id,
          unique,
          record: d,
          base: b,
          lvl: Math.max(d.level || 0, b.level || 0),
          type: b.type,
          q: K.normal(
            [
              d.en,
              d.ru,
              b.ru,
              b.en,
              b.type,
              K.types[b.type],
              d.implicit,
              d.implicitRu,
              d.explicit,
              d.explicitRu,
              d.choices?.flat().join(" "),
              baseStats(b),
            ].join(" "),
          ),
        });
      }
    }
    gear.sort(order);
    gems.sort(order);
  }
  function head(title) {
    return `<div class="bp-row bp-title"><h2 id="bpTitle">${e(title)}</h2>${btn("close", "×", "", "bp-x", "Закрыть")}</div>`;
  }
  function mount(html, focus = "") {
    box.innerHTML = html;
    if (!box.open) box.showModal();
    if (focus) by(focus)?.focus();
  }
  function options() {
    const item = kind === "item",
      support = kind === "support",
      current = p.skills[p.main];
    const title = item
      ? K.slotLabel(target)
      : support
        ? "Поддержка · " + name(K.gem(current.id))
        : "Выбор умения";
    const catalogue = item
      ? gear.filter((x) => K.canWear(target, x.base))
      : gems.filter((x) => x.support === support);
    const values = item ? K.types : gemTypes;
    const types = Object.fromEntries(
      [...new Set(catalogue.map((x) => x.type))]
        .map((t) => [t, values[t] || t])
        .sort((a, b) => a[1].localeCompare(b[1], "ru")),
    );
    const choose = item
      ? tabs(
          "category",
          { base: "Базы", unique: "Уникальные", paste: "Из игры" },
          mode,
        )
      : "";
    if (mode === "paste") {
      mount(
        `${head(title)}${choose}<p>Наведите на предмет в игре, нажмите Ctrl+C и вставьте текст сюда. Поддерживаются русский и английский языки.</p>
      <textarea id="bpPaste" maxlength="20000" spellcheck="false" placeholder="Редкость, название, уровень и свойства предмета" aria-label="Текст предмета"></textarea><div class="bp-issues" id="bpParseError" hidden></div>${btn("parse", "Открыть в редакторе", "", "gold")}`,
        "bpPaste",
      );
      return;
    }
    mount(
      `${head(title)}${choose}
      <div class="bp-find"><input type="search" id="bpQuery" class="bp-search" aria-label="Поиск в каталоге" placeholder="${item ? "Название, тип или свойство" : "Название, тег или описание"} · RU / EN">
       ${Object.keys(types).length > 1 ? select("category", "Категория", { "": "Все типы", ...types }, "") : ""}
      </div>
      <div class="bp-row bp-restrict"><span id="bpFound" class="bp-hint"></span>
       ${support ? toggle("compatible", "Только совместимые", true) : item ? toggle("byLevel", "До " + p.level + " уровня", false) : toggle("specialGems", "Включить особые умения", false)}
      </div>
      <div id="bpPickList"></div>`,
      "bpQuery",
    );
    filter();
  }
  function supportIssue(id) {
    const g = p.skills[p.main],
      m = K.gem(id);
    if (
      g.supports.some(
        (s) => s.id === id || (m.family && K.gem(s.id).family === m.family),
      )
    )
      return "Эта группа уже используется в связке";
    if (!report) return "Идёт проверка совместимости…";
    if (!report.compatible.includes("Metadata/Items/Gems/SkillGem" + id))
      return "Не подходит к этому эффекту умения";
    return "";
  }
  function filter(limit = 50) {
    const q = by("bpQuery");
    if (!q) return;
    const text = K.normal(q.value),
      query = text.split(" ").filter(Boolean),
      item = kind === "item",
      support = kind === "support";
    const flag = (k) => box.querySelector('[data-field="' + k + '"]')?.checked;
    const type = box.querySelector('[data-field="category"]')?.value;
    const compatible = flag("compatible"),
      byLevel = flag("byLevel"),
      special = flag("specialGems");
    const rows = [];
    for (const x of item ? gear : gems) {
      if ((type && type !== x.type) || !query.every((s) => x.q.includes(s)))
        continue;
      let issue = "";
      if (item) {
        if (
          x.unique !== (mode === "unique") ||
          !K.canWear(target, x.base) ||
          (byLevel && x.lvl > p.level)
        )
          continue;
        if (target === "Weapon 2")
          issue = K.handIssue(
            p.gear["Weapon 1"],
            K.itemFor(x.id, x.unique),
            state.ids,
          );
      } else {
        if (x.support !== support) continue;
        if (support) {
          issue = supportIssue(x.id);
          if (compatible && issue) continue;
        } else if (!special && !text && !x.record.tier) continue;
      }
      const d = x.record,
        priority =
          text && [d.ru, d.en].some((n) => K.normal(n) === text)
            ? -2
            : text && [d.ru, d.en].some((n) => K.normal(n).startsWith(text))
              ? -1
              : 0;
      rows.push({ x, issue, priority });
    }
    rows.sort((a, b) => a.priority - b.priority || !!a.issue - !!b.issue);
    by("bpFound").textContent = "Найдено · " + rows.length;
    by("bpPickList").innerHTML =
      rows
        .slice(0, limit)
        .map(({ x, issue }) => {
          const d = x.record,
            b = x.base;
          const line = item
            ? [
                x.unique ? name(b) : K.types[b.type],
                requirements({ ...b, level: x.lvl }),
                baseStats(b),
                d.choices ? "Встроенное умение · 1 из " + d.choices.length : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : [
                d.tier ? "Тир " + d.tier : "",
                d.grant === "item"
                  ? "От предмета"
                  : d.grant === "tree"
                    ? "С дерева"
                    : "",
                d.tags || gemTypes[d.type],
                weaponText(d.weapon),
              ]
                .filter(Boolean)
                .join(" · ");
          const desc = item
            ? [d.implicitRu || d.implicit, d.explicitRu || d.explicit]
                .filter(Boolean)
                .join("\n")
            : d.desc;
          const status =
            issue || (item && x.lvl > p.level)
              ? ' <span class="bp-warn">' +
                e(issue || "Пока выше уровня персонажа") +
                "</span>"
              : "";
          return btn(
            "choose",
            `${icon(d, item ? "item" : "gem")}<span class="bp-grow"><span class="bp-option-name">${e(name(d))}</span> <span class="bp-hint">${e(d.en)}</span>
       <span class="bp-tags">${e(line)}</span>${desc ? '<span class="bp-description">' + multiline(desc) + "</span>" : ""}${status}</span><span aria-hidden="true">›</span>`,
            x.id,
            "bp-option " + (x.unique ? "unique" : ""),
            "",
            support && !!issue,
          );
        })
        .join("") +
      (rows.length > limit
        ? btn("more", "Показать ещё", limit + 50, "bp-full")
        : rows.length
          ? ""
          : '<p class="bp-blank">' +
            (support && !report
              ? "Проверяю совместимость с помощью PoB…"
              : "Совпадений нет. Попробуйте изменить запрос или фильтры.") +
            "</p>");
  }
  function open(type, plan, result, slot, callback, category = "base") {
    index();
    kind = type;
    p = plan;
    target = slot;
    report = result;
    complete = callback;
    mode = category;
    options();
  }
  function accept(value) {
    box.close();
    complete(value);
  }
  function replace(c, id, indices, callback) {
    kind = "replacement";
    complete = callback;
    mount(
      head("Что заменить?") +
        '<p>Один из возможных исходов Сферы хаоса. Выберите свойство, которое исчезнет в примере.</p><div class="bp-replace">' +
        indices
          .map((n) => {
            const m = c.item.mods[n];
            return btn(
              "replace",
              e(
                "№" + (n + 1) + " · " + statText(K.affix(m.id), "en", m.values),
              ),
              n,
              "bp-option",
            );
          })
          .join("") +
        "</div>",
    );
  }
  function confirm(title, text, action, callback) {
    kind = "prompt";
    complete = callback;
    mount(
      head(title) +
        "<p>" +
        e(text) +
        '</p><div class="bp-actions">' +
        btn("confirm", e(action), "", "gold") +
        btn("close", "Отмена") +
        "</div>",
    );
  }
  box.addEventListener("click", (e) => {
    const el = e.target.closest("button[data-act]");
    if (!el) return;
    const { act, key } = el.dataset;
    if (act === "close") box.close();
    else if (act === "category") {
      mode = key;
      options();
    } else if (act === "more") filter(+key);
    else if (act === "choose") {
      if (kind === "item")
        accept(K.itemFor(key, mode === "unique", Math.max(1, p.level)));
      else accept(key);
    } else if (act === "parse") {
      try {
        const x = BuildImport.itemFromText(by("bpPaste").value);
        if (!K.canWear(target, K.base(x))) {
          const slot = Object.keys(BuildCraft.chooseSlots()).find((s) =>
            K.canWear(s, K.base(x)),
          );
          if (!slot)
            throw Error("Не удалось определить ячейку для этого предмета.");
          target = slot;
        }
        box.close();
        complete(x, target);
      } catch (err) {
        by("bpParseError").hidden = false;
        by("bpParseError").textContent = err.message;
      }
    } else if (act === "replace") accept(+key);
    else if (act === "confirm") accept(true);
  });
  box.addEventListener("input", (e) => {
    if (e.target.id === "bpQuery") filter();
  });
  box.addEventListener("change", (e) => {
    if (e.target.dataset.field) filter();
  });
  box.addEventListener("keydown", (e) => {
    if (e.target.id === "bpQuery" && e.key === "Enter") {
      e.preventDefault();
      by("bpPickList").querySelector("button:enabled")?.click();
    }
  });
  window.BuildPicker = {
    open,
    replace,
    confirm,
    refresh(r) {
      if (box.open && kind === "support") {
        report = r;
        filter();
      }
    },
  };
})();
