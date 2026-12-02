// Page previews: when the pointer rests on a link to an entry, a card shows
// the entry's picture, title, type, description and first lines, as
// Wikipedia's page previews do. A point or a name box on a map that links
// nothing shows its name, from data-tip, in a card of the same look and
// place, so every mark on a map answers a resting pointer the same way. A
// link in the text waits SHOW_DELAY, so that reading does not set cards off;
// a mark on a map waits MARK_DELAY, and none at all while a card shows, so
// that the pointer can run over a map's marks. A card never covers the key
// of the map it belongs to or is about: a map's mark gets its card clear of
// the key, and a line of the key gets its card beside the key, over the
// map, or none where there is no room, so that a reader can sweep down the
// key. The cards' text is in
// previews.json, by page path. Until it loads, and where it cannot (a page
// opened from disk, a touch screen), the stylesheet's box with the
// description, or with a map point's key text, shows instead.

const SHOW_DELAY = 400;
const MARK_DELAY = 100;
const HIDE_DELAY = 300;
const GAP = 6;
const MARGIN = 8;
// What a pixel of a card costs where it covers the map's key, where it covers
// a lit mark's tag or point, and where it is out of the window.
const KEY_COST = 100;
const LIT_COST = 2;
const OFF_WINDOW = 4;
const root = new URL("./", import.meta.url);
const here = decodeURIComponent(location.pathname);
let previews = {};
let card = null;
let shown = null;
let waiting = null;
let showTimer = 0;
let hideTimer = 0;

function pagePath(link) {
  const url = new URL(link.href, location.href);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) {
    return null;
  }
  const path = decodeURIComponent(url.pathname);
  if (path === here) return null;
  return path.slice(root.pathname.length);
}

function previewOf(link) {
  if (link.closest(".search, .page-preview")) return null;
  return previews[pagePath(link)] ?? null;
}

// What the card of a link or a map's mark shows: the entry's preview, or
// only the mark's name.
function cardOf(target) {
  return target.matches("a[href]") ? previewOf(target) : { title: target.dataset.tip, name: true };
}

function line(className, text) {
  const element = document.createElement("p");
  element.className = className;
  element.textContent = text;
  return element;
}

// The entry's lead picture, at a height the stylesheet fixes so the card
// can be placed before it loads. One that fails to load is taken out, and
// `removed` places the smaller card again.
function picture(path, removed) {
  const image = document.createElement("img");
  image.className = "page-preview-picture";
  image.alt = "";
  image.loading = "lazy";
  image.decoding = "async";
  image.addEventListener("error", () => {
    image.remove();
    removed();
  });
  image.src = new URL(path, root).href;
  return image;
}

// The path of the entry's lead picture as the settings pane's classes on
// the root ask for it: none for one a model drew while those are hidden,
// its black-and-white copy while colourised pictures are off.
function picturePath(data) {
  const settings = document.documentElement.classList;
  if (data.provenance === "generated" && settings.contains("hide-model-made")) return "";
  if (data.blackAndWhite && settings.contains("black-and-white")) return data.blackAndWhite;
  return data.picture;
}

// The card's text sits in its own box, below the picture if there is one.
function build(data, removed) {
  const box = document.createElement("div");
  box.className = data.name ? "page-preview page-preview-name" : `page-preview kind-${data.kind}`;
  box.id = "page-preview";
  box.setAttribute("role", "tooltip");
  const path = data.name ? "" : picturePath(data);
  if (path) box.append(picture(path, removed));
  const text = document.createElement("div");
  text.className = "page-preview-text";
  if (!data.name) text.append(line("page-preview-type", data.type));
  text.append(line("page-preview-title", data.title));
  if (data.description) {
    text.append(line("page-preview-description", data.description));
  }
  if (data.text) text.append(line("page-preview-lines", data.text));
  box.append(text);
  return box;
}

const overlap = (one, other) => {
  const width = Math.min(one.right, other.right) - Math.max(one.left, other.left);
  const height = Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top);
  return width > 0 && height > 0 ? width * height : 0;
};

const area = (rect) => (rect.right - rect.left) * (rect.bottom - rect.top);

// The key of the map that a link is a line of, or that a mark is on: the
// whole box of its lines, which a card must not cover, so that a reader can
// sweep down the key.
function keyOf(link) {
  const own = link.closest(".key-groups") ?? link.closest(".points");
  if (own) return own;
  return link.closest("figure, .map-layout")?.querySelector(".key-groups, .points") ?? null;
}

// The places a card can take around `rect`, as [left, top] in the window:
// below or above it, from its left edge or ending at its right edge, the
// first as the card of a link in the text goes; and beside it.
function around(rect, width, height) {
  const below = rect.bottom + GAP + height <= innerHeight - MARGIN || rect.top - GAP - height < MARGIN;
  const fitsRight = rect.left + width <= innerWidth - MARGIN;
  const lefts = fitsRight
    ? [rect.left, Math.max(MARGIN, rect.right - width)]
    : [Math.max(MARGIN, rect.right - width), rect.left];
  const tops = below
    ? [rect.bottom + GAP, rect.top - GAP - height]
    : [rect.top - GAP - height, rect.bottom + GAP];
  return [
    ...tops.flatMap((top) => lefts.map((left) => [left, top])),
    [rect.left - GAP - width, rect.top],
    [rect.right + GAP, rect.top],
  ];
}

// The places beside a key, level with one of its lines: to its left, to its
// right, above it and below it. A card over the map beside the key leaves
// every line of the key in sight.
function beside(key, rect, width, height) {
  const box = key.getBoundingClientRect();
  const levels = [rect.top, rect.bottom - height, rect.top + rect.height / 2 - height / 2];
  return [
    ...levels.map((top) => [box.left - GAP - width, top]),
    ...levels.map((top) => [box.right + GAP, top]),
    [rect.left, box.top - GAP - height],
    [rect.left, box.bottom + GAP],
  ];
}

// What a card at a spot costs: a lot for the key's area it covers, more
// than a lit mark's tag or point for what it covers of them, and for the
// area of it outside the window.
function cost(spot, size, key, lit) {
  const box = {
    left: spot[0],
    top: spot[1],
    right: spot[0] + size.width,
    bottom: spot[1] + size.height,
  };
  const window = { left: MARGIN, top: MARGIN, right: innerWidth - MARGIN, bottom: innerHeight - MARGIN };
  const keyed = key ? overlap(box, key.getBoundingClientRect()) : 0;
  const hidden = lit.reduce((sum, mark) => sum + overlap(box, mark), 0);
  return {
    keyed,
    spent: KEY_COST * keyed + LIT_COST * hidden + OFF_WINDOW * (area(box) - overlap(box, window)),
  };
}

// Where the card goes, or false where there is no place that leaves the key
// uncovered. A card of a link in the text goes below the line of the link
// the pointer is on, or above it if the card does not fit below; from the
// link's left edge, or ending at its right edge if it does not fit that way.
// It never covers the link. Where that would cover a map's key, the card
// goes to the place around the link, or for a line of the key, beside the
// key, that covers the key least and a mark lit from the line's point
// least, and a line of the key whose card has no such place gets none: the
// line is the pointer's, and the point it lights shows the label.
function place(box, link, pointer) {
  const lines = [...link.getClientRects()];
  const rect =
    lines.find((each) => pointer && pointer.y >= each.top && pointer.y <= each.bottom) ??
    lines[0];
  const size = box.getBoundingClientRect();
  const key = keyOf(link);
  const inKey = key?.contains(link) ?? false;
  const lit = [...document.querySelectorAll(".map :is(.point, .name-box).lit, .key-callout .locator-tag")]
    .map((mark) => mark.getBoundingClientRect());
  let best = null;
  const spots = [
    ...(inKey ? [] : around(rect, size.width, size.height)),
    ...(inKey ? beside(key, rect, size.width, size.height) : []),
  ];
  for (const [index, spot] of spots.entries()) {
    const next = cost(spot, size, key, lit);
    if (!best || next.spent < best.spent) best = { ...next, spot };
    // The first place, a link's own, stays where it covers no key.
    if (best.spent === 0 || (index === 0 && !inKey && next.keyed === 0)) break;
  }
  if (inKey && best.keyed > 0) return false;
  const [left, top] = best.spot;
  box.style.top = `${top + scrollY}px`;
  box.style.left = `${left + scrollX}px`;
  box.classList.toggle("above", top < rect.top);
  return true;
}

function show(link, pointer) {
  hide();
  waiting = null;
  const box = build(cardOf(link), () => {
    if (!place(box, link, pointer) && card === box) hide();
  });
  document.body.append(box);
  if (!place(box, link, pointer)) {
    box.remove();
    return;
  }
  card = box;
  link.setAttribute("aria-describedby", card.id);
  shown = link;
}

function hide() {
  clearTimeout(hideTimer);
  shown?.removeAttribute("aria-describedby");
  card?.remove();
  card = null;
  shown = null;
}

function wait(link, pointer) {
  clearTimeout(showTimer);
  waiting = link;
  const mark = link.closest(".map") !== null;
  if (mark && card) show(link, pointer);
  else showTimer = setTimeout(() => show(link, pointer), mark ? MARK_DELAY : SHOW_DELAY);
}

function leave() {
  clearTimeout(showTimer);
  waiting = null;
  clearTimeout(hideTimer);
  if (card) hideTimer = setTimeout(hide, HIDE_DELAY);
}

// The link with a preview, or else the map's mark with a name, that `target`
// is in.
function linkAt(target) {
  if (!(target instanceof Element)) return null;
  const link = target.closest("a[href]");
  if (link && previewOf(link)) return link;
  return target.closest(".map [data-tip]");
}

function listen() {
  document.addEventListener("mouseover", (event) => {
    if (card?.contains(event.target)) {
      clearTimeout(hideTimer);
      return;
    }
    const link = linkAt(event.target);
    if (!link) return;
    if (link === shown) clearTimeout(hideTimer);
    else if (link !== waiting) wait(link, { y: event.clientY });
  });
  document.addEventListener("mouseout", (event) => {
    const from = card?.contains(event.target) ? card : linkAt(event.target);
    if (!from || from.contains(event.relatedTarget)) return;
    leave();
  });
  document.addEventListener("focusin", (event) => {
    const link = linkAt(event.target);
    if (link) wait(link, null);
  });
  document.addEventListener("focusout", leave);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      clearTimeout(showTimer);
      waiting = null;
      hide();
    }
  });
  document.addEventListener("click", hide);
  document.addEventListener("scroll", hide, { capture: true, passive: true });
}

if (!matchMedia("(hover: none)").matches) {
  fetch(new URL("previews.json", root))
    .then((response) => (response.ok ? response.json() : Promise.reject()))
    .then((data) => {
      previews = data;
      document.documentElement.classList.add("previews");
      listen();
    })
    .catch(() => {});
}
