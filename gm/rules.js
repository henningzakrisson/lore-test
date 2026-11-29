// The rules box of an entry page, a details element open when the page
// opens: a reader shows or hides it by its heading, and the choice is kept
// for the reader's next page where the browser allows it. Without the
// script, or where the browser keeps nothing, the box opens shown and the
// heading still shows or hides it.

const KEY = "loremaster-rules";
const HIDDEN = "hidden";
const SHOWN = "shown";
const boxes = document.querySelectorAll("details.rules-box");

function remembered() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function remember(choice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // A browser that keeps nothing still shows and hides the box.
  }
}

const hidden = remembered() === HIDDEN;
for (const box of boxes) {
  if (hidden) box.open = false;
  box.addEventListener("toggle", () => remember(box.open ? SHOWN : HIDDEN));
}
