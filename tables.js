// A long table of a page, the book's own or a rules section's overview of
// its items: a reader sorts it by a column, by clicking the column's heading
// and again to reverse, and filters its rows by typing. A table of at least
// MIN_ROWS rows besides its heading gets both, a shorter one neither. A
// column whose cells mostly start with a number sorts as numbers, so "12 kr"
// and "2T6+1" go by their 12 and 2, and its other cells come last; any
// other column sorts as words in the page's language. A table whose body
// has a cell spanning rows or columns is left as it is, since a row of it
// would no longer be a row of cells. The filter keeps a row when each word
// typed is somewhere in it, whatever the case or the accents.
// Without the script a table is just a table.

const MIN_ROWS = 12;
const TABLES = "table.book-table-cells, table.item-table";
const NUMBER = /^\s*([-−+]?)(\d+(?:[  ]\d{3})*(?:[.,]\d+)?|[.,]\d+)/u;
const NOTHING = /^[-–—−?\s]*$/u;
const script = document.querySelector('script[src$="tables.js"]');
const words = script ? script.dataset : {};
const collator = new Intl.Collator(document.documentElement.lang || undefined, {
  numeric: true,
  sensitivity: "base",
});

function textOf(cell) {
  return cell.textContent.replace(/\s+/g, " ").trim();
}

function plain(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

// The number a text starts with, or null when it starts with none.
function leadingNumber(text) {
  const found = NUMBER.exec(text);
  if (!found) return null;
  const digits = found[2].replace(/[  ]/g, "").replace(",", ".");
  return (found[1] === "-" || found[1] === "−" ? -1 : 1) * parseFloat(digits);
}

function spans(cell) {
  return cell.rowSpan > 1 || cell.colSpan > 1;
}

// The table as its head rows, its body rows and the width of both, or null
// when a body row is not a plain row of that many cells.
function layout(table) {
  const rows = [...table.rows];
  let heads = 0;
  while (heads < rows.length && [...rows[heads].cells].every((c) => c.tagName === "TH")) {
    heads += 1;
  }
  const body = rows.slice(heads);
  if (!body.length) return null;
  const width = body[0].cells.length;
  const regular = body.every(
    (row) => row.cells.length === width && ![...row.cells].some(spans),
  );
  if (!regular) return null;
  return { head: rows.slice(0, heads), body, width };
}

// A sorted copy of the rows by the column at `index`: smallest first, or
// largest first for `descending`. Rows with nothing in the column come last
// either way, as do the cells of a number column that start with no number.
function sorted(rows, index, descending) {
  const texts = rows.map((row) => textOf(row.cells[index]));
  const numbers = texts.map((text) => leadingNumber(text));
  const filled = texts.filter((text) => !NOTHING.test(text)).length;
  const counted = numbers.filter((number) => number !== null).length;
  const byNumber = counted * 2 > filled;
  const order = rows.map((_, at) => at);
  const rank = (at) => (NOTHING.test(texts[at]) ? 2 : byNumber && numbers[at] === null ? 1 : 0);
  order.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (rank(a) === 2) return a - b;
    const sign = descending ? -1 : 1;
    const by =
      byNumber && rank(a) === 0 && numbers[a] !== numbers[b]
        ? numbers[a] - numbers[b]
        : collator.compare(texts[a], texts[b]);
    return rank(a) === 0 ? sign * by : by;
  });
  return order.map((at) => rows[at]);
}

function toolbar(table, rows) {
  const tools = document.createElement("div");
  tools.className = "table-tools";
  const box = document.createElement("input");
  box.type = "search";
  box.autocomplete = "off";
  box.placeholder = words.filter || "";
  box.setAttribute("aria-label", words.filter || "");
  const count = document.createElement("span");
  count.className = "table-count";
  count.setAttribute("role", "status");
  tools.append(box, count);
  (table.closest(".item-table-box") || table).before(tools);

  const haystacks = rows.map((row) => plain(textOf(row)));
  function filter() {
    const wanted = plain(box.value).split(/\s+/).filter(Boolean);
    let shown = 0;
    rows.forEach((row, at) => {
      row.hidden = !wanted.every((word) => haystacks[at].includes(word));
      if (!row.hidden) shown += 1;
    });
    count.textContent = wanted.length
      ? (words.shown || "").replace("{shown}", shown).replace("{total}", rows.length)
      : "";
  }
  box.addEventListener("input", filter);
  box.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !box.value) return;
    box.value = "";
    filter();
  });
}

function sortable(head, rows, width) {
  const cells = [...head.cells];
  if (cells.length !== width || cells.some(spans)) return;
  const parent = rows[0].parentNode;
  if (!rows.every((row) => row.parentNode === parent)) return;
  cells.forEach((cell, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sort";
    button.append(...cell.childNodes);
    cell.append(button);
    button.addEventListener("click", () => {
      const descending = cell.getAttribute("aria-sort") === "ascending";
      for (const other of cells) other.removeAttribute("aria-sort");
      cell.setAttribute("aria-sort", descending ? "descending" : "ascending");
      parent.append(...sorted(rows, index, descending));
    });
  });
}

for (const table of document.querySelectorAll(TABLES)) {
  const found = layout(table);
  if (!found) continue;
  if (found.body.length < MIN_ROWS) continue;
  toolbar(table, found.body);
  if (found.head.length === 1) sortable(found.head[0], found.body, found.width);
}
