import * as ui from "/src/modules/ui.js";
import symbols from "./symbols.json";
import storage from "/src/modules/storage.js";
import * as auth from "/src/modules/auth.js";
import Element from "/src/modules/element.js";

class Autocomplete {
  #start = 0;
  #end = 0;
  #query = "";

  constructor(input, suggestion) {
    this.input = input;
    this.suggestion = suggestion;

    this.input.addEventListener("keydown", (e) => {
      if (!e.key) return;
      if (e.key == "Tab" && this.matches.length != 0) {
        e.preventDefault();
        e.target.setRangeText(symbols[this.matches[0]], this.#start, this.#end, "end");
        this.#start = e.target.selectionEnd;
        this.#query = e.target.value.substring(this.#start, this.#end + 1);
        this.#updateSuggestion();
      }
      if (e.key == "Escape") {
        this.#start = e.target.selectionEnd;
        this.#query = e.target.value.substring(this.#start, this.#end + 1);
        this.#updateSuggestion();
      }
      if (e.key == " ") {
        this.#start = e.target.selectionEnd;
        this.#start++;
        this.#end++;
      }
      if (this.#start > this.#end) {
        this.#start = this.#end;
      }
    });

    this.input.addEventListener("input", () => {
      this.update();
    });
  }

  update() {
    this.#end = this.input.selectionEnd;
    this.#query = this.input.value.substring(this.#start, this.#end + 1);
    if (this.matches.length == 0) {
      this.#start = this.#end;
    }
    this.#updateSuggestion();
    // console.log(this.#start, this.#end, this.#query, this.input.selectionEnd, this.matches);
  }

  get matches() {
    if (this.#query?.trim()) {
      if (this.#query in symbols) {
        return [this.#query];
      } else {
        return Object.keys(symbols).filter((string) => string.startsWith(this.#query));
      }
    } else {
      return [];
    }
  }

  #updateSuggestion() {
    if (this.matches.length != 0) {
      this.suggestion.innerHTML = `<kbd>Tab</kbd> to insert ${symbols[this.matches[0]]} <kbd>Esc</kbd> to cancel`;
    } else if (this.#query?.trim()) {
      this.suggestion.innerHTML = "";
    } else {
      this.suggestion.innerHTML = "";
    }
  }
}

export const uniqueSymbols = [...new Set(Object.values(symbols))];
const answerInput = document.getElementById("answer-input");

export const autocomplete = (answerInput && document.getElementById("answer-suggestion")) ? new Autocomplete(
  answerInput,
  document.getElementById("answer-suggestion"),
) : null;

// Track input focus
let lastFocusedInput = null;
let currentFocusedInput = null;
document.addEventListener('focusin', (event) => {
  if ((event.target.tagName.toLowerCase() === 'input') && event.target.getAttribute("type") && (event.target.getAttribute("type") === "text")) {
    lastFocusedInput = currentFocusedInput;
    currentFocusedInput = event.target;
  };
});

let replacementIndex = null;
const defaultSymbols = Object.values(symbols);
const symbolButtons = document.querySelectorAll("[data-insert-symbol]");

function selectedSymbol(index) {
  const custom = storage.get("customSymbols");
  const value = custom && (typeof custom === "object") && !Array.isArray(custom) ? custom[index] : null;
  return uniqueSymbols.includes(value) ? value : defaultSymbols[index];
}

function refreshSymbolButtons() {
  symbolButtons.forEach(button => {
    const symbol = selectedSymbol(button.getAttribute("data-insert-symbol"));
    button.textContent = symbol;
    const keys = Object.entries(symbols).filter(([, value]) => value === symbol).map(([key]) => key);
    button.setAttribute("tooltip", keys.join(", "));
  });
}

window.addEventListener("custom-symbols-updated", refreshSymbolButtons);
refreshSymbolButtons();

const symbolsDialog = document.querySelector('dialog[data-modal-page="symbols"]');
symbolsDialog?.addEventListener("triggerclose", () => { replacementIndex = null; });
symbolsDialog?.addEventListener("close", () => { replacementIndex = null; });

function replaceSymbol(index, symbol) {
  const existing = storage.get("customSymbols");
  const custom = existing && (typeof existing === "object") && !Array.isArray(existing) ? { ...existing } : {};
  if (symbol === defaultSymbols[index]) {
    delete custom[index];
  } else {
    custom[index] = symbol;
  }
  storage.set("customSymbols", custom);
  refreshSymbolButtons();
  if (storage.get("code") && storage.get("password")) auth.syncPush("customSymbols");
  if (symbolsDialog.querySelector("h2")) symbolsDialog.querySelector("h2").textContent = 'Symbols';
}

// Insert symbol by index
document.querySelectorAll("[data-insert-symbol]").forEach((button) => {
  const index = button.getAttribute("data-insert-symbol");
  let holdTimer;
  let pointer;
  let held = false;
  const cancelHold = () => {
    clearTimeout(holdTimer);
    pointer = null;
  };
  button.addEventListener("pointerdown", event => {
    if ((event.pointerType === "mouse") && (event.button !== 0)) return;
    held = false;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      if (!pointer) return;
      held = true;
      replacementIndex = index;
      ui.view("symbols");
      if (symbolsDialog.querySelector("h2")) symbolsDialog.querySelector("h2").textContent = `Swap ${selectedSymbol(index)}`;
    }, 1000);
  });
  button.addEventListener("pointermove", event => {
    if (pointer && (event.pointerId === pointer.id) && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 10) cancelHold();
  });
  button.addEventListener("pointerup", cancelHold);
  button.addEventListener("pointercancel", cancelHold);
  button.addEventListener("pointerleave", cancelHold);
  button.addEventListener("contextmenu", event => event.preventDefault());
  button.addEventListener("click", () => {
    if (held) {
      held = false;
      return;
    }
    const symbol = selectedSymbol(index);
    var answerMode = document.querySelector('#answer-mode-selector [aria-selected="true"]').getAttribute("data-value");
    if (currentFocusedInput && document.querySelector(`[data-answer-mode="${answerMode}"]`).contains(currentFocusedInput)) {
      insert(symbol, currentFocusedInput);
    } else if (lastFocusedInput && document.querySelector(`[data-answer-mode="${answerMode}"]`).contains(lastFocusedInput)) {
      insert(symbol, lastFocusedInput);
    } else if (button.getAttribute("data-target-input") && document.getElementById(button.getAttribute("data-target-input"))) {
      insert(symbol, document.getElementById(button.getAttribute("data-target-input")));
    } else {
      insert(symbol);
    };
  });
});

if (document.querySelector(".symbols-grid")) {
  // Loop through unique symbols and append them to DOM
  uniqueSymbols.forEach((symbol) => {
    const button = new Element("button", symbol, {
      click: () => {
        if (replacementIndex !== null) {
          const index = replacementIndex;
          replacementIndex = null;
          replaceSymbol(index, symbol);
          ui.view("");
          return;
        }
        // Close the modal
        ui.view("");
        // Insert symbol
        var answerMode = document.querySelector('#answer-mode-selector [aria-selected="true"]').getAttribute("data-value");
        if (currentFocusedInput && document.querySelector(`[data-answer-mode="${answerMode}"]`).contains(currentFocusedInput)) {
          insert(symbol, currentFocusedInput);
        } else if (lastFocusedInput && document.querySelector(`[data-answer-mode="${answerMode}"]`).contains(lastFocusedInput)) {
          insert(symbol, lastFocusedInput);
        } else if (button.getAttribute("data-target-input") && document.getElementById(button.getAttribute("data-target-input"))) {
          insert(symbol, document.getElementById(button.getAttribute("data-target-input")));
        } else {
          insert(symbol);
        };
      },
    }).element;
    // Show symbol name
    const keys = [];
    Object.entries(symbols).forEach(([key, value]) => {
      if (value == symbol) {
        keys.push(key);
      }
    });
    button.title = keys.join(", ");
    document.querySelector(".symbols-grid").append(button);
    ui.addTooltip(button, keys.join(", "));
  });

  // Fill missing space
  const emptySpaces = 6 - (uniqueSymbols.length % 6);
  for (let i = 0; i < emptySpaces; i++) {
    document.querySelector(".symbols-grid").append(document.createElement("div"));
  }

  // Add hold to swap symbol text
  const holdText = new Element("p", "Hold down a symbol on the insert row to swap the symbol with another.").element;
  document.querySelector(".symbols-grid").parentElement.append(holdText);

  // Add suggest symbols button
  const suggestButton = new Element("button", "Suggest Symbol", {
    click: () => {
      ui.suggestionsModal();
    },
  }).element;
  suggestButton.style.marginTop = "5px";
  document.querySelector(".symbols-grid").parentElement.append(suggestButton);
}

// Insert symbol at cursor position
function insert(symbol, customInput) {
  if (customInput) {
    customInput.setRangeText(symbol, customInput.selectionStart, customInput.selectionEnd, "end");
    customInput.focus();
  } else if (answerInput) {
    answerInput.setRangeText(symbol, answerInput.selectionStart, answerInput.selectionEnd, "end");
    answerInput.focus();
  } else if (document.activeElement && (document.activeElement.tagName.toLowerCase() === 'input' && document.activeElement.getAttribute("type") && (document.activeElement.getAttribute("type") === "text") || document.activeElement.tagName.toLowerCase() === 'textarea')) {
    const activeInput = document.activeElement;
    activeInput.setRangeText(symbol, activeInput.selectionStart, activeInput.selectionEnd, "end");
    activeInput.focus();
  }
  autocomplete?.update();
}

// Insert symbol from index
export function insertFromIndex(index) {
  insert(uniqueSymbols[index]);
}
