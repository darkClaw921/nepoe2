(action) => {
  if (
    !["https://www.pathofexile.com", "https://ru.pathofexile.com"].includes(
      location.origin,
    ) ||
    !location.pathname.startsWith("/trade2/search/poe2/")
  )
    return { status: "login" };
  if (
    document.querySelector(
      '#challenge-running,#challenge-stage,#challenge-form,iframe[src*="challenges.cloudflare.com"]',
    ) ||
    /just a moment|один момент|checking your browser/i.test(document.title)
  )
    return { status: "verify" };
  // Read only rendered item cards on the official search page.
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const text = (el) => clean(el?.textContent);
  const cards = () =>
    document.querySelectorAll(
      ".resultset .row, .results .row[data-id], [data-id]:has(> .item-popup)",
    );
  function readCard(row) {
    const popup = row.querySelector(".item-popup,.itemPopupContainer");
    if (!popup || !row.getClientRects().length) return;
    const headers = Array.from(
      popup.querySelectorAll(".item-popup__header-line,.itemName .lc"),
      text,
    ).filter(Boolean);
    if (!headers.length) return;
    const name = headers.join(" · ").slice(0, 240);
    const type = text(
      popup.querySelector(
        ".item-popup__property span[type]:not([data-field]),.property .lc span",
      ),
    );
    const rarity =
      ["unique", "rare", "magic", "normal"].find(
        (r) =>
          popup.matches(
            ".item-popup--" +
              r +
              ",.item-popup--runic-" +
              r +
              ",." +
              r +
              "Popup",
          ) || popup.querySelector("." + r + "Popup"),
      ) || "";
    const details = (popup.innerText || popup.textContent)
      .trim()
      .slice(0, 5200);
    const ilvl =
      text(popup.querySelector('[data-field="ilvl"]')).match(/\d+/)?.[0] ||
      details.match(/(?:Item Level|Уровень предмета)\D{0,4}(\d+)/i)?.[1];
    const offer =
      row.querySelector(
        '.price,.item-price,[class*="__price"],.listing-price,.price-label,.displayoffer',
      ) ||
      row.querySelector(
        '.right .currency,.right img[alt],.right [class*="currency"]',
      )?.parentElement;
    const priceText = clean(offer?.innerText || offer?.textContent);
    const icon = offer?.querySelector("img,.currency,[data-currency]");
    const curr = clean(
      icon?.alt ||
        icon?.title ||
        icon?.dataset.currency ||
        icon?.getAttribute("data-original-title") ||
        offer?.querySelector(".currency")?.title ||
        priceText.replace(/^[^0-9]*[\d.,]+\s*/, "") ||
        icon?.src?.split("/").pop(),
    );
    const amount = priceText.match(/[0-9]+(?:[.,][0-9]+)?/)?.[0];
    const price = amount ? Number(amount.replace(",", ".")) : null;
    const seller = text(
      row.querySelector(
        '.account-name,.profile-link,a[href*="/account/view-profile/"],.seller-name',
      ),
    );
    const id = row.dataset.id || [name, seller, price, curr, details].join("|");
    const removed =
      row.matches(".unavailable,.sold,.gone,.removed,.item-gone") ||
      !!row.querySelector(".item-unavailable,.listing-removed");
    return {
      id,
      name,
      type,
      rarity,
      details,
      ilvl: ilvl ? Number(ilvl) : null,
      price,
      curr: curr.slice(0, 80),
      seller: seller.slice(0, 100),
      removed,
    };
  }

  const rows = Array.from(cards());
  const items = [];
  for (const row of rows.slice(0, 500)) {
    const item = readCard(row);
    if (!item) continue;
    if (action.id === item.id) {
      row.scrollIntoView({ block: "center" });
      row.animate(
        [{ outline: "3px solid gold" }, { outline: "3px solid transparent" }],
        { duration: 2400 },
      );
      return { found: true };
    }
    items.push(item);
  }
  if (action.id) return { found: false };
  const controls = Array.from(
    document.querySelectorAll("button, a.btn"),
  ).filter((b) => b.getClientRects().length && !b.disabled);
  const liveButton = controls.find((b) =>
    /^(activate live search|start live search|live search|включить живой поиск|активировать живой поиск|активировать поиск в реальном времени|начать поиск в реальном времени)$/i.test(
      text(b),
    ),
  );
  const live =
    !!document.querySelector(
      ".live-search.active,.live-search--active,.livesearch.active",
    ) ||
    controls.some((b) =>
      /^(stop live search|deactivate live search|остановить живой поиск|остановить поиск в реальном времени|выключить живой поиск)$/i.test(
        text(b),
      ),
    ) ||
    (!liveButton &&
      /\/live\/?$/.test(location.pathname) &&
      !!document.querySelector(".resultset,.search-bar,.search-panel"));
  const match = location.pathname.match(
    /^\/trade2\/search\/poe2\/([^/]+)(?:\/([\w-]+))?/,
  );
  let status = live
    ? "live"
    : items.length
      ? "results"
      : rows.length
        ? "unknown"
        : liveButton
          ? "ready"
          : "waiting";
  if (
    !items.length &&
    /log in to (use|access)|sign in to (use|access)|необходимо войти|войдите в уч[её]тную запись/i.test(
      document.body.innerText,
    )
  )
    status = "login";
  if (
    !items.length &&
    /no results|no items found|ничего не найдено|предметы не найдены/i.test(
      document.body.innerText,
    ) &&
    !live
  )
    status = "empty";
  if (
    !items.length &&
    /too many requests|слишком много запросов/i.test(document.body.innerText)
  )
    status = "rate";
  if (action.live && liveButton && !live) {
    liveButton.click();
    status = "starting";
  }
  return {
    status,
    items,
    canStart: !!liveButton,
    league: match && decodeURIComponent(match[1]),
    search: match?.[2] || "",
  };
};
