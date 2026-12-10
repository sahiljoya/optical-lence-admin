// Keyboard in forms (manual 5.11, release 1.14), as in the simulator:
// Enter or ↓ moves to the next field, ↑ to the one before. On the last field, Enter presses the main
// button (the one marked data-kbgo, else the submit button). In a list of suggestions (SearchSelect)
// the arrows and Enter work in the list instead.
//
// Turn it on for a form by putting data-kbnav on its box:
//   <div data-kbnav> …fields… <button data-kbgo onClick={save}>Enter / OK</button></div>
// A field can opt out with data-nokb (for example a number grid with its own arrow keys).

const FIELDS = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([readonly]):not([disabled]), select:not([disabled])';

const visible = (el) => el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden";

function onKeyDown(e) {
  const el = e.target;
  if (!el || !el.closest || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  if (!/^(INPUT|SELECT)$/.test(el.tagName) || el.matches("[data-nokb]")) return;
  const box = el.closest("[data-kbnav]");
  if (!box) return;
  const up = e.key === "ArrowUp";
  const fwd = e.key === "Enter" || e.key === "ArrowDown";
  if (!up && !fwd) return;
  if (el.tagName === "SELECT" && e.key !== "Enter") return; // arrows change a select's choice
  if (el.getAttribute("aria-expanded") === "true") return; // an open suggestion list uses the keys
  const F = [...box.querySelectorAll(FIELDS)].filter((x) => visible(x) && !x.matches("[data-nokb]"));
  const i = F.indexOf(el);
  if (i < 0) return;
  const nx = F[up ? i - 1 : i + 1];
  if (nx) {
    e.preventDefault();
    nx.focus();
    if (nx.select && nx.tagName === "INPUT") nx.select();
  } else if (e.key === "Enter") {
    const go = box.querySelector("[data-kbgo]:not([disabled])") || box.querySelector("button[type=submit]:not([disabled])");
    if (go) { e.preventDefault(); go.click(); }
  }
}

let installed = false;
export function installFormKeyboard() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener("keydown", onKeyDown);
}
