// The long in-world texts of an entry page, each with its later paragraphs
// in a details element. A browser draws the summary first, so an open text
// would grow below the control that opened it. This script shows the
// button at the end of each text instead, hidden without it, and the style
// hides the summary of an open text, so the reader folds the text where
// they finish it. Folding brings the summary back into view, with focus on
// it, since the text shrinks above the reader. Without the script the
// summary opens and folds the text as it always does.

for (const box of document.querySelectorAll(".in-world.long details")) {
  const summary = box.querySelector(":scope > summary");
  const fold = box.querySelector(":scope > button.fold");
  if (!summary || !fold) continue;
  box.classList.add("folds");
  fold.hidden = false;
  fold.addEventListener("click", () => {
    box.open = false;
    summary.scrollIntoView({ block: "nearest" });
    summary.focus();
  });
}
