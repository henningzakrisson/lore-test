// The settings pane: whether the pictures a model drew show, and whether
// each picture shows its colourised or its black-and-white version. The
// page loads it in its head, before anything is drawn, so the root's
// classes are set first: `hide-model-made`, which the stylesheet hides
// those pictures by, and `black-and-white`, by which this script swaps
// each marked picture to its black-and-white copy and the link cards pick
// theirs. Both settings are on until the reader turns one off, and the
// choice is kept for the reader's next page where the browser allows it.

{
  const SETTINGS = [
    { name: "model-made", key: "loremaster-model-made-pictures", off: "hide-model-made" },
    { name: "colourised", key: "loremaster-colourised-pictures", off: "black-and-white" },
  ];
  const root = document.documentElement;

  function remembered(setting) {
    try {
      return localStorage.getItem(setting.key) !== "off";
    } catch {
      return true;
    }
  }

  function remember(setting, on) {
    try {
      localStorage.setItem(setting.key, on ? "on" : "off");
    } catch {
      // A browser that keeps nothing still applies the setting to this page.
    }
  }

  function apply(setting, on) {
    root.classList.toggle(setting.off, !on);
  }

  // Each picture whose two versions differ shows the one the setting asks
  // for, from the addresses its `<img>` is marked with.
  function swap() {
    const colour = !root.classList.contains("black-and-white");
    for (const image of document.querySelectorAll("img[data-black-and-white]")) {
      const wanted = colour ? image.dataset.colour : image.dataset.blackAndWhite;
      if (image.getAttribute("src") !== wanted) image.setAttribute("src", wanted);
    }
  }

  function wire() {
    const button = document.querySelector(".settings-button");
    if (button) button.hidden = false;
    for (const setting of SETTINGS) {
      const box = document.querySelector(`.settings input[data-setting="${setting.name}"]`);
      if (!box) continue;
      box.checked = !root.classList.contains(setting.off);
      box.addEventListener("change", () => {
        apply(setting, box.checked);
        remember(setting, box.checked);
        swap();
      });
    }
    swap();
  }

  for (const setting of SETTINGS) apply(setting, remembered(setting));
  document.addEventListener("DOMContentLoaded", wire);
}
