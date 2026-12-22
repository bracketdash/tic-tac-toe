const T = window.TicTacToe;
const STORAGE_KEY = "tictactoehelper";
const NAMES = { x: "X", o: "O" };
const NEXT_CELL = { ".": "x", x: "o", o: "." };
const COUNT = { 3: "three", 4: "four" };

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const sizesEl = document.getElementById("sizes");
const misereEl = document.getElementById("misere");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");

let scores = null;     // every move with its score, best first, for the position shown
let searchedTo = 0;    // how many moves ahead those scores looked
let editing = null;    // { b, player, top, length } while the board is being edited
let cells = [];

/* ---------- the position ---------- */

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state: T.normalize(state), player: player === 2 ? 2 : 1 };
};

/** What the board shows: the game, or the board being edited. */
const shown = (minnie) => {
  if (!editing) return current(minnie);
  const { state } = current(minnie);
  return { state: T.stateFor(editing.b, state.size, state.misere), player: editing.player };
};

/**
 * New Game starts the size and rule being played.
 * Kept in step with the board shown, so undoing back into another size works too.
 */
function matchVariant(minnie) {
  const { state } = current(minnie);
  const start = minnie.initialState;
  if (start.size === state.size && start.misere === state.misere) return;
  minnie.initialState = T.initialState(state.size, state.misere);
}

/* ---------- the keyboard's place ---------- */

// A square can't hold the keyboard's focus while it's disabled (once played, or on MinnieMax's
// turn), so the last one used with the keyboard is remembered, and gets the focus back.
let keyboardAt = null;
boardEl.addEventListener("keydown", (e) => { keyboardAt = e.target; });
document.addEventListener("focusin", (e) => { if (keyboardAt) keyboardAt = boardEl.contains(e.target) ? e.target : null; });
document.addEventListener("pointerdown", () => { keyboardAt = null; });

/** If the focus was lost from the board, give it to the nearest square that can take it. */
function keepKeyboardPlace(els, cols) {
  const at = els.indexOf(keyboardAt);
  const now = document.activeElement;
  if (at < 0 || (now && now !== document.body && !now.disabled)) return;
  const far = (i) => Math.hypot(Math.floor(i / cols) - Math.floor(at / cols), (i % cols) - (at % cols));
  let to = -1;
  els.forEach((el, i) => { if (!el.disabled && el.tabIndex >= 0 && (to < 0 || far(i) < far(to))) to = i; });
  if (to >= 0) els[to].focus({ preventScroll: true });
}

/* ---------- drawing ---------- */

function buildBoard(size) {
  if (cells.length === size * size) return;
  boardEl.innerHTML = "";
  boardEl.style.setProperty("--size", size);
  boardEl.classList.toggle("four", size === 4);
  cells = Array.from({ length: size * size }, (_, i) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "cell";
    el.dataset.i = i;
    el.innerHTML = '<span class="outcome"></span>';
    boardEl.appendChild(el);
    return el;
  });
}

/** What a move's score means for the player making it, and how soon. */
function verdict(entry, state) {
  const exact = searchedTo >= T.empties(state.b);
  const kind = T.outcome(entry.score, exact);
  // A win scores WIN plus the moves left unused, so the moves it took are what's left of the depth.
  const plies = kind === "win" || kind === "lose" ? searchedTo - (Math.abs(entry.score) - T.WIN) : 0;
  return { kind, plies };
}

const OUTCOME_LABEL = { win: "Win", draw: "Draw", lose: "Lose", even: "" };

function render(minnie) {
  const { state, player } = shown(minnie);
  buildBoard(state.size);
  const symbol = T.symbolOf(player);
  const over = T.isOver(state);
  const winCells = new Set(state.w ? [].concat(...T.linesOf(state.b, "x", state.size), ...T.linesOf(state.b, "o", state.size)) : []);
  const aiTurn = !editing && minnie.isAiTurn(); // MinnieMax is choosing its own move
  const live = !editing && !over && scores;
  const byMove = new Map(live ? scores.map((s) => [s.move, s]) : []);
  const best = live && scores.length ? scores[0].move : null;

  cells.forEach((el, i) => {
    const cell = state.b[i];
    const playable = !editing && !over && !aiTurn && cell === ".";
    el.className = "cell" + (cell !== "." ? " " + cell : "");
    el.classList.toggle("playable", playable);
    el.classList.toggle("editable", !!editing);
    el.classList.toggle("suggested", i === best);
    el.classList.toggle("won", winCells.has(i));
    el.disabled = !playable && !editing;
    const entry = byMove.get(i);
    const v = entry ? verdict(entry, state) : null;
    const showOutcome = v && v.kind !== "even"; // scores come only while "Highlight best move" is ticked
    el.dataset.outcome = showOutcome ? v.kind : "";
    el.firstChild.textContent = showOutcome ? OUTCOME_LABEL[v.kind] : "";
    const r = Math.floor(i / state.size) + 1, c = (i % state.size) + 1;
    const what = cell === "." ? "blank" : NAMES[cell];
    let label = `Row ${r}, column ${c}: ${what}`;
    if (editing) label += ", tap to change";
    else if (i === best) label += ", best move";
    if (showOutcome) label += ", " + OUTCOME_LABEL[v.kind].toLowerCase();
    el.setAttribute("aria-label", label);
  });

  boardEl.classList.toggle("over", over);
  boardEl.classList.toggle("editing", !!editing);

  statusEl.className = "ps-turn" + (over ? " is-over" : "");
  if (state.w) {
    const lineMaker = state.misere ? NAMES[state.w === "x" ? "o" : "x"] : NAMES[state.w];
    statusEl.textContent = state.misere
      ? `${lineMaker} made ${COUNT[state.size]} in a row, so ${NAMES[state.w]} wins.`
      : `${NAMES[state.w]} wins!`;
  } else if (over) {
    statusEl.textContent = "It's a draw.";
  } else {
    statusEl.innerHTML = `<span class="mark ${symbol}"></span>${NAMES[symbol]} to move`;
  }

  let hint = hintText(state, player, over, !minnie.shouldShowBestMove(), aiTurn);
  if (live && scores.some((s) => verdict(s, state).kind === "even")) {
    hint += ` Unlabeled squares have no sure result within ${searchedTo} moves.`;
  }
  hintEl.textContent = hint;

  sizesEl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.size) === state.size)));
  misereEl.checked = state.misere;
  misereEl.closest("label").firstChild.textContent = `Making ${COUNT[state.size]} in a row loses `;
  turnEl.textContent = NAMES[T.symbolOf(T.other(player))] + "'s turn instead";
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  turnEl.disabled = aiTurn;
  editEl.classList.toggle("ps-btn--primary", !!editing);
  clearEl.hidden = !editing;
  keepKeyboardPlace(cells, Math.sqrt(cells.length));
}

function hintText(state, player, over, playing, aiTurn) {
  if (editing) return "Tap a square to change it: blank, X, O. Tap Done when the board matches yours.";
  if (over) return "Undo a move, edit the board or start a new game.";
  if (aiTurn) return `MinnieMax is choosing ${NAMES[T.symbolOf(player)]}'s move…`;
  if (playing) return "Your move.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const me = NAMES[T.symbolOf(player)];
  const them = NAMES[T.symbolOf(T.other(player))];
  const { kind, plies } = verdict(scores[0], state);
  const mine = Math.ceil(plies / 2);
  // In misère a win comes on the other player's move, once every square they have left finishes a line.
  if (kind === "win" && plies === 2) return `Best move: the ringed square. Then ${them} has to make ${COUNT[state.size]} in a row, so ${me} wins.`;
  if (kind === "win") return mine === 1 ? `${me} wins with the ringed square.` : `Best move: the ringed square. ${me} can force a win in ${mine} moves.`;
  if (kind === "draw") return "Best move: the ringed square. With best play from here, it's a draw.";
  if (kind === "lose") return `${them} can force a win from here. The ringed square holds out longest.`;
  return `Best move, looking ${searchedTo} moves ahead: the ringed square.`;
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  if (editing || !minnie.shouldShowBestMove()) return; // "Highlight best move" is off, or MinnieMax is to move
  const { state, player } = current(minnie);
  if (T.isOver(state)) return;
  minnie.getScoredMoves(state, player).then((scored) => {
    if (!scored || editing || !minnie.shouldShowBestMove()) return; // the board changed while it was waiting to think
    scores = scored;
    // How far it looked: as far as the effort's time allowed, or to the end of every line.
    searchedTo = scored.length ? scored[0].depth : 0;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

function play(minnie, i) {
  if (editing || minnie.isAiTurn()) return;
  const { state, player } = current(minnie);
  if (T.isOver(state) || state.b[i] !== ".") return;
  const next = T.getNextState(state, player, i);
  minnie.pushState(next.state, next.player); // onChange thinks about the new board
}

/** A new game with another size or rule, kept as a step so Undo brings the old game back. */
function setVariant(minnie, size, misere) {
  const { state } = current(minnie);
  if (state.size === size && state.misere === misere) return;
  editing = null;
  minnie.pushState(T.initialState(size, misere), 1); // onChange thinks about the new board
}

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  if (editing) {
    editing.player = T.other(editing.player);
    return render(minnie);
  }
  const { state, player } = current(minnie);
  minnie.replaceState(state, T.other(player));
}

function startEditing(minnie) {
  const { state, player } = current(minnie);
  editing = { b: state.b, player, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { b, player } = editing;
  const { state } = current(minnie);
  editing = null;
  if (b !== state.b) minnie.pushState(T.stateFor(b, state.size, state.misere), player);
  else minnie.replaceState(state, player); // maybe a new turn; either way the game carries on
}

/** Arrow keys move between squares, skipping taken ones (they can't take focus). */
function moveFocus(e) {
  const i = cells.indexOf(e.target);
  if (i < 0) return;
  const n = Math.sqrt(cells.length);
  // Jumps over taken squares to the next open one that way.
  const to = Playset.grid.arrow(i, e.key, n, n, { skip: (j) => cells[j].disabled });
  if (to < 0) return;
  e.preventDefault();
  if (to !== i) cells[to].focus();
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  initialState: T.initialState(3),
  getMoves: ({ state }) => T.getMoves(T.normalize(state)),
  getNextState: ({ state, player, move }) => T.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => T.getStateScore(state, player, movesRemaining),
  // While the board is being edited the game waits, so MinnieMax doesn't move and drop the edit.
  isGameOver: ({ state }) => !!editing || T.isOver(state),
  getStateKey: ({ state, player }) => state.b + player,
  onChange: ({ minnie }) => {
    // Undo and New Game drop an unfinished edit; changing how far to think keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    matchVariant(minnie);
    think(minnie);
  },
  onReady: ({ minnie }) => {
    // A saved game from an older or broken copy: a board that makes sense on every step.
    minnie.history = minnie.history.map(({ state, player }) => ({ state: T.normalize(state), player }));

    boardEl.addEventListener("click", (e) => {
      const cell = e.target.closest(".cell");
      if (!cell) return;
      const i = Number(cell.dataset.i);
      if (editing) {
        editing.b = editing.b.slice(0, i) + NEXT_CELL[editing.b[i]] + editing.b.slice(i + 1);
        return render(minnie);
      }
      play(minnie, i);
    });
    boardEl.addEventListener("keydown", moveFocus);
    sizesEl.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) setVariant(minnie, Number(b.dataset.size), current(minnie).state.misere);
    });
    misereEl.addEventListener("change", () => setVariant(minnie, current(minnie).state.size, misereEl.checked));
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.b = ".".repeat(editing.b.length);
      render(minnie);
    });
    window.TicTacToeApp = {
      minnie, play, switchTurn, setVariant,
      get scores() { return scores; },
      get editing() { return !!editing; },
    };
  },
});
