// The OAuth token never leaves the loopback server. Keep the session handle in this tab.
const openConsoleSync = (() => {
  const account = "https://pathofexile2.com/ru/my-account/item-filters";
  let session = null;
  const local =
    location.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(location.hostname);
  function el(parent, tag, text = "", className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = className;
    parent.append(element);
    return element;
  }
  function link(parent, url, label) {
    const a = el(parent, "a", label);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  async function post(route, data) {
    const res = await fetch("/poe/" + route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      if (res.status === 401 && session === data.sid) session = null;
      throw Error(
        {
          400: "GGG отклонила данные. Проверьте название и код фильтра.",
          401: "Вход отменён или истёк. Войдите снова.",
          403: "Нет разрешения на управление фильтрами. Проверьте доступ account:item_filter.",
          404: "Фильтр не найден. Обновите список.",
          409: "Список изменился или запрос уже выполняется. Обновите список.",
          422: "Фильтр не прошёл проверку. Проверьте код в кабинете PoE 2.",
          429: "Слишком много запросов. Повторите позже.",
        }[res.status] ||
          "Нет подтверждения от GGG. Проверьте список перед повтором.",
      );
    }
    return res.json();
  }
  return function open(name, code) {
    modal("Установка на PS5 и Xbox");
    const root = el(body, "section", "", "consoleSync");
    const clean =
      name
        .replace(/[^\p{L}\p{N} ._-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 40) || "PoE2";
    el(
      root,
      "p",
      "Используйте аккаунт и профиль PoE 2, с которыми играете на консоли.",
    );
    const auth = el(root, "section"),
      status = el(root, "p", "", "syncStatus");
    status.setAttribute("role", "status");
    const share = el(root, "section");
    const publicLink = el(root, "details");
    el(publicLink, "summary", "QR-код для опубликованного фильтра");
    el(
      publicLink,
      "p",
      "Вставьте публичную ссылку с сайта PoE 2. Проверьте название фильтра перед подпиской.",
    );
    const address = el(publicLink, "input");
    address.type = "url";
    address.placeholder = "https://pathofexile2.com/item-filter/…";
    address.setAttribute("aria-label", "Публичная ссылка");
    const manualShare = el(publicLink, "section");
    address.oninput = () => {
      manualShare.replaceChildren();
      const match = address.value
        .trim()
        .match(
          /^https:\/\/(?:www\.)?pathofexile2\.com\/(?:[a-z]{2}\/)?item-filter\/([A-Za-z0-9_-]{1,80})\/?(?:[?#].*)?$/i,
        );
      if (match && match[1] !== "ladder")
        showShare(
          { id: match[1], name: "Публичный фильтр", public: true },
          manualShare,
        );
      else if (address.value)
        el(
          manualShare,
          "p",
          "Нужна ссылка на конкретный фильтр с pathofexile2.com.",
        );
    };
    const manual = el(root, "details");
    el(manual, "summary", "Установить вручную");
    const panel = el(manual, "section", "", "manualPanel");
    const steps = el(panel, "section");
    el(steps, "p", "1. Скопируйте код и откройте кабинет в этом же браузере.");
    const copy = button(
      steps,
      "Скопировать код",
      async () => {
        try {
          await navigator.clipboard.writeText(code);
          copy.textContent = "Код скопирован ✓";
        } catch {
          raw.hidden = false;
          raw.focus();
          raw.select();
          copy.textContent = "Скопируйте выделенный текст";
        }
      },
      "gold",
    );
    const raw = el(steps, "textarea");
    raw.hidden = true;
    raw.readOnly = true;
    raw.value = code;
    link(steps, account, "Открыть мои фильтры ↗");
    el(
      steps,
      "p",
      "2. Создайте фильтр «" +
        clean +
        "», вставьте код, включите проверку для PoE 2 и сохраните.",
    );
    const qrBox = el(panel, "section");
    const qr = el(qrBox, "img");
    qr.alt = "Мои фильтры на сайте PoE 2";
    qr.src = window.inlineAssets?.accountQR || "assets/account.png";
    el(
      qrBox,
      "p",
      "QR открывает кабинет на телефоне. Код фильтра не переносится.",
    );
    el(root, "h3", "На консоли");
    el(
      root,
      "p",
      "Настройки → Игра → Фильтр предметов. Обновите список и выберите фильтр. Если его нет, перезапустите игру.",
    );
    const active = () => root.isConnected && dialog.open;
    const message = (t) => (status.textContent = t);
    function showShare(item, shareBox = share) {
      shareBox.replaceChildren();
      if (!item?.public || !/^[a-zA-Z0-9_-]+$/.test(item.id)) return;
      const url = "https://pathofexile2.com/ru/item-filter/" + item.id;
      const image = el(shareBox, "img");
      image.alt = "Подписаться на " + item.name;
      image.onerror = () => {
        image.hidden = true;
        el(shareBox, "p", "QR-код недоступен. Используйте ссылку выше.");
      };
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      image.src = qr.createDataURL(6);
      link(shareBox, url, "Открыть «" + item.name + "» ↗");
      el(
        shareBox,
        "p",
        "Отсканируйте QR, войдите в аккаунт и нажмите «Подписаться». Вы получите обновления этого публичного фильтра.",
      );
    }
    function disconnected(enabled) {
      auth.replaceChildren();
      share.replaceChildren();
      if (!enabled) {
        message(
          local
            ? "Синхронизация GGG на сервере не настроена. Доступен ручной перенос."
            : "Вход GGG не подключён. Перенесите фильтр вручную или создайте QR-код для подписки.",
        );
        manual.open = true;
        return;
      }
      button(auth, "Войти через Path of Exile", login, "gold");
      el(
        auth,
        "p",
        "Разрешение управлять фильтрами действует в этом окне до часа.",
      );
    }
    async function login(e) {
      const popup = window.open("about:blank", "_blank");
      if (!popup) return message("Разрешите всплывающее окно для входа.");
      popup.opener = null;
      e.target.disabled = true;
      let pending;
      try {
        const start = await post("login", { purpose: "filters" });
        pending = start.sid;
        if (!active()) return;
        popup.location = start.url;
        message("Разрешите управление фильтрами на сайте GGG.");
        while (active()) {
          await new Promise((r) => setTimeout(r, 1000));
          if (!active()) return;
          const result = await post("filters/status", { sid: pending });
          if (!active()) return;
          if (result.connected) {
            session = pending;
            pending = null;
            return refresh();
          }
          if (popup.closed) throw Error("Окно входа закрыто.");
        }
      } catch (err) {
        message(err.message);
        manual.open = true;
      } finally {
        e.target.disabled = false;
        if (pending) post("close", { sid: pending }).catch(() => {});
        popup.close();
      }
    }
    async function refresh() {
      const sid = session;
      auth.replaceChildren();
      share.replaceChildren();
      message("Загружаем фильтры PoE 2…");
      try {
        const { filters } = await post("filters/list", { sid });
        if (!active() || sid !== session) return;
        draw(filters);
        message("");
      } catch (err) {
        if (!active()) return;
        if (!session) disconnected(true);
        else draw([]);
        message(err.message);
      }
    }
    function draw(filters) {
      auth.replaceChildren();
      const bar = el(auth, "section", "", "syncBar");
      el(bar, "h3", "Мои фильтры PoE 2");
      button(bar, "Обновить список", refresh);
      button(bar, "Выйти", async () => {
        const sid = session;
        session = null;
        disconnected(true);
        message("");
        await post("close", { sid }).catch(() =>
          message("Сеанс на сервере истечёт автоматически."),
        );
      });
      const select = el(auth, "select");
      select.setAttribute("aria-label", "Фильтр в аккаунте");
      select.add(new Option("Создать новый фильтр", ""));
      for (const f of filters)
        select.add(
          new Option(f.name + (f.public ? " · публичный" : " · личный"), f.id),
        );
      const input = el(auth, "input");
      input.value = clean;
      input.maxLength = 40;
      input.setAttribute("aria-label", "Название фильтра в аккаунте");
      const pub = el(auth, "label"),
        check = el(pub, "input");
      check.type = "checkbox";
      pub.append(" Опубликовать для подписки других игроков");
      const submit = button(
        auth,
        "Установить в аккаунт",
        async () => {
          const target = filters.find((f) => f.id === select.value);
          const publish = target ? target.public : check.checked;
          if (!target && !input.value.trim())
            return message("Введите название фильтра.");
          if (
            target &&
            !confirm(
              "Заменить содержимое «" +
                target.name +
                "»?" +
                (publish ? " Изменение получат все подписчики." : ""),
            )
          )
            return;
          if (
            !target &&
            publish &&
            !confirm(
              "Опубликовать фильтр для всех игроков? Сделать его закрытым после публикации нельзя.",
            )
          )
            return;
          const payload = {
            sid: session,
            id: select.value,
            name: input.value.trim(),
            code,
            public: publish,
            confirm: target?.id || (publish ? "publish" : ""),
          };
          const controls = auth.querySelectorAll("button,select,input");
          controls.forEach((c) => (c.disabled = true));
          message("Отправляем фильтр на проверку…");
          try {
            const result = await post("filters/save", payload);
            if (!active()) return;
            if (result.pending || result.valid === false) {
              message(
                result.pending
                  ? "GGG ещё обрабатывает фильтр. Проверьте его в кабинете перед повторной отправкой."
                  : "Фильтр не прошёл проверку GGG. Проверьте его в кабинете.",
              );
              return;
            }
            const item = result.filter;
            draw([...filters.filter((f) => f.id !== item.id), item]);
            const updated = auth.querySelector("select");
            updated.value = item.id;
            updated.onchange();
            message(
              "Сохранено в аккаунте: «" +
                item.name +
                "». Выберите фильтр в настройках игры.",
            );
          } catch (err) {
            if (!session) disconnected(true);
            message(err.message);
          } finally {
            controls.forEach((c) => (c.disabled = false));
          }
        },
        "gold",
      );
      select.onchange = () => {
        const item = filters.find((f) => f.id === select.value);
        input.hidden = pub.hidden = !!item;
        submit.textContent = item
          ? "Обновить в аккаунте"
          : "Установить в аккаунт";
        message("");
        showShare(item);
      };
    }
    if (session) refresh();
    else if (local)
      fetch("/poe/status")
        .then((r) => r.json())
        .then((s) => disconnected(s.enabled))
        .catch(() => disconnected(false));
    else disconnected(false);
  };
})();
