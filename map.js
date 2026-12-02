// Moves a map on a map's page: pan, zoom and rotation, all as one CSS
// transform of the map in a box that clips it, so nothing is laid out again
// while it moves. The map keeps its layout width, the whole map's fit, and
// this script sets --turn and --unzoom on it, from which the stylesheet
// turns and shrinks each point, its key text and the callouts key.js draws
// back against the map's own turn and zoom: they stay upright, keep their
// size, and stay on their places in the picture. A name box, the plate over
// a name painted out of the picture, turns back but grows with the picture,
// as it covers the name.
//
// A drag pans, in the screen's directions at any angle. A wheel or a pinch
// zooms around the pointer, and two fingers twisting turn the map around the
// point between them while they also zoom and pan. The right mouse button
// dragged turns the map about the middle of the box. The buttons and keys
// zoom (+ and -) and turn (the buttons and r by a quarter turn, [ and ] by a
// twelfth) around the middle, the arrow keys pan, and 0 and the show-all
// button put the whole map back right way up. A map that was fitted when it
// was turned stays fitted. Steps from the buttons and keys, and the wheel,
// glide to their goal; a dragged or pinched map follows the fingers at once.
//
// The page opens on the whole map, however a link reached it. The box takes
// the map's shape, and the key sits beside it when there is room, so a tall
// map leaves no space empty beside it. Without the script the page shows the
// whole map with the key under it.

const MAX_ZOOM = 8;
const STEP_ZOOM = 1.5;
const STEP_TURN = Math.PI / 12;
const QUARTER_TURN = Math.PI / 2;
const WHEEL_SPEED = 0.002;
const LINE_HEIGHT = 16;
const DRAG_START = 4;
// A key press moves the map by this share of the box.
const STEP_PAN = 0.15;
// The time in ms in which a gliding map covers 63% of its way to its goal.
const GLIDE_TIME = 70;
// How long in ms after its last move the map keeps its own layer, which is
// sharp again once it is dropped.
const SETTLE_TIME = 200;

const rotate = (x, y, angle) => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
];

// An angle as an equal one between -half a turn and half a turn.
const wrap = (angle) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

for (const view of document.querySelectorAll(".map-view")) {
  const image = view.querySelector("img");
  if (image.complete && image.naturalWidth) setUp(view);
  else image.addEventListener("load", () => setUp(view), { once: true });
}

function setUp(view) {
  const map = view.querySelector(".map");
  const image = map.querySelector("img");
  const ratio = image.naturalWidth / image.naturalHeight;
  const layout = view.closest(".map-layout");
  const key = layout?.querySelector(":scope > :is(.points, .key-groups)");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  // The map as the view shows it: `zoom` times the fit width, turned `turn`
  // radians clockwise, with the shares `u` and `v` of its width and height at
  // the middle of the box.
  const state = { zoom: 1, turn: 0, u: 0.5, v: 0.5 };
  // The map's size at zoom 1, in pixels.
  let size = { w: 1, h: 1 };

  view.classList.add("zoomable");
  view.tabIndex = 0;
  layout?.style.setProperty("--ratio", ratio);
  layout?.classList.add("shaped");

  const width = () => view.clientWidth;
  const height = () => view.clientHeight;

  // Marks whether the key sits beside the map, where it scrolls in the
  // map's height, or has wrapped under it.
  function placeKey() {
    if (!layout || !key) return;
    layout.style.setProperty("--view-height", `${view.offsetHeight}px`);
    layout.classList.toggle("key-beside", key.offsetTop < view.offsetTop + view.offsetHeight);
  }

  // The width at which the whole map is in view, unturned, and its height.
  function measure() {
    const fit = Math.min(width(), height() * ratio);
    size = { w: fit, h: fit / ratio };
    map.style.width = `${fit}px`;
  }

  // The least zoom at a turn: the one at which the whole turned map is in view.
  function leastZoom(turn) {
    const cos = Math.abs(Math.cos(turn));
    const sin = Math.abs(Math.sin(turn));
    const fit = Math.min(
      width() / (size.w * cos + size.h * sin),
      height() / (size.w * sin + size.h * cos),
    );
    return Math.min(1, fit);
  }

  // Keeps the zoom in its range and the middle of the box on the map. A map
  // whose box is within the map's own edges at a quarter turn has no blank
  // edge to show; at an eighth of a turn the corners cannot all be kept
  // filled, so the box is let off more the further the turn is from a
  // quarter's.
  function settle(next) {
    next.zoom = Math.min(MAX_ZOOM, Math.max(leastZoom(next.turn), next.zoom));
    const cos = Math.abs(Math.cos(next.turn));
    const sin = Math.abs(Math.sin(next.turn));
    const strict = 1 - Math.abs(Math.sin(2 * next.turn));
    const halfW = ((width() * cos + height() * sin) / (2 * next.zoom)) * strict;
    const halfH = ((width() * sin + height() * cos) / (2 * next.zoom)) * strict;
    next.u = keepWithin(next.u, halfW / size.w);
    next.v = keepWithin(next.v, halfH / size.h);
  }

  function keepWithin(share, half) {
    return half >= 0.5 ? 0.5 : Math.min(1 - half, Math.max(half, share));
  }

  let settling = 0;
  function render() {
    const { zoom, turn, u, v } = state;
    const [x, y] = rotate(u * size.w * zoom, v * size.h * zoom, turn);
    map.style.transform =
      `translate(${width() / 2 - x}px, ${height() / 2 - y}px) rotate(${turn}rad) scale(${zoom})`;
    map.style.setProperty("--turn", `${turn}rad`);
    map.style.setProperty("--unzoom", 1 / zoom);
    map.classList.add("moving");
    clearTimeout(settling);
    settling = setTimeout(() => map.classList.remove("moving"), SETTLE_TIME);
  }

  // The spot of the map, in pixels at zoom 1, under a spot of the box.
  function under(x, y) {
    const [dx, dy] = rotate(x - width() / 2, y - height() / 2, -state.turn);
    return [state.u * size.w + dx / state.zoom, state.v * size.h + dy / state.zoom];
  }

  // Moves the map so that its spot `pin` is under the box's spot (x, y).
  function hold(x, y, [px, py]) {
    const [dx, dy] = rotate(x - width() / 2, y - height() / 2, -state.turn);
    state.u = (px - dx / state.zoom) / size.w;
    state.v = (py - dy / state.zoom) / size.h;
  }

  // A glide: the state eases toward `goal` over frames. One around an anchor,
  // a spot of the box, keeps the map's spot under it fixed while it zooms and
  // turns; one with no anchor moves the middle to the goal's u and v.
  let goal = null;
  let frame = 0;
  let last = 0;

  const target = () => goal ?? state;

  function glide(next, anchor) {
    goal = { ...target(), ...next, anchor, pin: anchor && under(...anchor) };
    goal.zoom = Math.min(MAX_ZOOM, Math.max(leastZoom(goal.turn), goal.zoom));
    if (calm.matches) {
      Object.assign(state, goal);
      if (anchor) hold(...anchor, goal.pin);
      goal = null;
      settle(state);
      render();
    } else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }

  function step(now) {
    frame = 0;
    if (!goal) return;
    const share = 1 - Math.exp(-Math.min(now - last, 50) / GLIDE_TIME);
    last = now;
    state.zoom *= (goal.zoom / state.zoom) ** share;
    state.turn += (goal.turn - state.turn) * share;
    if (goal.anchor) hold(...goal.anchor, goal.pin);
    else {
      state.u += (goal.u - state.u) * share;
      state.v += (goal.v - state.v) * share;
    }
    const arrived =
      Math.abs(Math.log(goal.zoom / state.zoom)) < 1e-3 &&
      Math.abs(goal.turn - state.turn) < 1e-3 &&
      (goal.anchor || Math.hypot(goal.u - state.u, goal.v - state.v) < 1e-4);
    if (arrived) {
      state.zoom = goal.zoom;
      state.turn = goal.turn;
      if (goal.anchor) hold(...goal.anchor, goal.pin);
      else Object.assign(state, { u: goal.u, v: goal.v });
      goal = null;
    }
    settle(state);
    render();
    if (goal) frame = requestAnimationFrame(step);
  }

  function halt() {
    cancelAnimationFrame(frame);
    frame = 0;
    goal = null;
  }

  const middle = () => [width() / 2, height() / 2];

  function zoomBy(factor, anchor = middle()) {
    glide({ zoom: target().zoom * factor }, anchor);
  }

  // Turns by `angle`, clockwise if positive, about the middle. A map that was
  // fitted stays fitted.
  function turnBy(angle) {
    const now = target();
    const turn = now.turn + angle;
    const fitted = now.zoom <= leastZoom(now.turn) * 1.001;
    glide({ turn, ...(fitted ? { zoom: leastZoom(turn) } : {}) }, middle());
  }

  // Moves the view by shares of the box in the screen's directions.
  function panBy(right, down) {
    const now = target();
    const [x, y] = rotate(right * width() * STEP_PAN, down * height() * STEP_PAN, -now.turn);
    glide(
      { u: now.u + x / (now.zoom * size.w), v: now.v + y / (now.zoom * size.h) },
      null,
    );
  }

  function showAll() {
    halt();
    state.turn = wrap(state.turn);
    glide({ zoom: 1, turn: 0, u: 0.5, v: 0.5 }, null);
  }

  view.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT : 1;
      zoomBy(Math.exp(-event.deltaY * lines * WHEEL_SPEED), spot(event));
    },
    { passive: false },
  );

  // The pointer's spot in the box, from the corner inside its border.
  function spot(event) {
    const box = view.getBoundingClientRect();
    return [event.clientX - box.left - view.clientLeft, event.clientY - box.top - view.clientTop];
  }

  // Pointers down on the map. One pans, or with the mouse's right button
  // turns; two pinch, twist and pan together. Once a gesture has moved, the
  // points let the pointer through, so letting go on one does not open its
  // entry.
  const pointers = new Map();
  let gesture = null;
  let quiet = 0;
  let blockClick = false;

  const angleAt = ([x, y]) => Math.atan2(y - height() / 2, x - width() / 2);

  function begin() {
    const [first, second] = [...pointers.values()];
    const moved = gesture?.moved ?? false;
    if (!first) gesture = null;
    else if (!second && first.turning) {
      gesture = { kind: "turn", from: first.at, angle: angleAt(first.at), turn: state.turn, moved };
    } else if (!second) {
      gesture = { kind: "pan", from: first.at, u: state.u, v: state.v, moved };
    } else {
      const middleOf = pinchMiddle(first.at, second.at);
      gesture = {
        kind: "pinch",
        pin: under(...middleOf),
        distance: Math.hypot(second.at[0] - first.at[0], second.at[1] - first.at[1]),
        angle: Math.atan2(second.at[1] - first.at[1], second.at[0] - first.at[0]),
        zoom: state.zoom,
        turn: state.turn,
        moved: true,
      };
      grab();
    }
  }

  const pinchMiddle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

  function grab() {
    clearTimeout(quiet);
    view.classList.add("dragging");
    for (const id of pointers.keys()) {
      try {
        view.setPointerCapture(id);
      } catch {
        // The pointer is gone already.
      }
    }
  }

  view.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0 && event.button !== 2) return;
    halt();
    pointers.set(event.pointerId, {
      at: spot(event),
      turning: event.pointerType === "mouse" && event.button === 2,
    });
    begin();
  });

  view.addEventListener("pointermove", (event) => {
    const pointer = pointers.get(event.pointerId);
    if (!pointer || !gesture) return;
    pointer.at = spot(event);
    const { kind } = gesture;
    if (kind === "pinch") {
      const [a, b] = [...pointers.values()];
      const [dx, dy] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
      const angle = Math.atan2(dy, dx);
      gesture.turn += wrap(angle - gesture.angle);
      gesture.angle = angle;
      state.turn = gesture.turn;
      state.zoom = (gesture.zoom * Math.hypot(dx, dy)) / gesture.distance;
      state.zoom = Math.min(MAX_ZOOM, Math.max(leastZoom(state.turn), state.zoom));
      hold(...pinchMiddle(a.at, b.at), gesture.pin);
    } else {
      const moved = Math.hypot(pointer.at[0] - gesture.from[0], pointer.at[1] - gesture.from[1]);
      if (!gesture.moved && moved < DRAG_START) return;
      if (!gesture.moved) {
        gesture.moved = true;
        grab();
      }
      if (kind === "turn") {
        state.turn = gesture.turn + wrap(angleAt(pointer.at) - gesture.angle);
      } else {
        const [x, y] = rotate(
          pointer.at[0] - gesture.from[0],
          pointer.at[1] - gesture.from[1],
          -state.turn,
        );
        state.u = gesture.u - x / (state.zoom * size.w);
        state.v = gesture.v - y / (state.zoom * size.h);
      }
    }
    settle(state);
    render();
  });

  const release = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (gesture?.moved) {
      blockClick = true;
      state.turn = wrap(state.turn);
      render();
    }
    begin();
    if (!pointers.size) {
      quiet = setTimeout(() => {
        view.classList.remove("dragging");
        blockClick = false;
      });
    }
  };
  view.addEventListener("pointerup", release);
  view.addEventListener("pointercancel", release);
  view.addEventListener("dragstart", (event) => event.preventDefault());
  view.addEventListener(
    "click",
    (event) => {
      if (!blockClick) return;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
  // The right button turns the map, so its menu stays shut except on a link,
  // which a reader may want to open in a new tab.
  view.addEventListener("contextmenu", (event) => {
    if (!event.target.closest("a")) event.preventDefault();
  });

  // The keyboard's focus on a point out of sight brings it to the middle, as
  // a scrolling box would have shown it.
  view.addEventListener("focusin", (event) => {
    if (event.target === view) return;
    const room = view.getBoundingClientRect();
    const rect = event.target.getBoundingClientRect();
    const inside =
      rect.left >= room.left && rect.right <= room.right &&
      rect.top >= room.top && rect.bottom <= room.bottom;
    if (inside) return;
    const [x, y] = under(
      rect.left + rect.width / 2 - room.left - view.clientLeft,
      rect.top + rect.height / 2 - room.top - view.clientTop,
    );
    glide({ u: x / size.w, v: y / size.h }, null);
  });

  view.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const steps = {
      "+": () => zoomBy(STEP_ZOOM),
      "=": () => zoomBy(STEP_ZOOM),
      "-": () => zoomBy(1 / STEP_ZOOM),
      "0": showAll,
      "[": () => turnBy(-STEP_TURN),
      "]": () => turnBy(STEP_TURN),
      r: () => turnBy(QUARTER_TURN),
      R: () => turnBy(-QUARTER_TURN),
      ArrowLeft: () => panBy(-1, 0),
      ArrowRight: () => panBy(1, 0),
      ArrowUp: () => panBy(0, -1),
      ArrowDown: () => panBy(0, 1),
    };
    if (!Object.hasOwn(steps, event.key)) return;
    steps[event.key]();
    event.preventDefault();
  });

  const bar = document.querySelector(".map-bar");
  if (bar) {
    bar.hidden = false;
    bar.querySelector(".map-zoom-in").addEventListener("click", () => zoomBy(STEP_ZOOM));
    bar.querySelector(".map-zoom-out").addEventListener("click", () => zoomBy(1 / STEP_ZOOM));
    bar.querySelector(".map-turn-left").addEventListener("click", () => turnBy(-QUARTER_TURN));
    bar.querySelector(".map-turn-right").addEventListener("click", () => turnBy(QUARTER_TURN));
    bar.querySelector(".map-fit").addEventListener("click", showAll);
  }

  function refit() {
    placeKey();
    measure();
    settle(state);
    render();
  }
  addEventListener("resize", refit);
  new ResizeObserver(refit).observe(view);
  refit();
}
