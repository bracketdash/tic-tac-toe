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
const undoEl = document.getElementById("undo");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");

let scores = null;     // every move with its score, best first, for the position shown
let cells = [];

/* ---------- the position ---------- */

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state: T.normalize(state), player: player === 2 ? 2 : 1 };
};

/** What the board shows: the game, or the board being edited. */
const shown = (minnie) => {
  if (!minnie.editing) return current(minnie);
  const { state } = current(minnie);
  return { state: T.stateFor(minnie.editing.state.b, state.size, state.misere), player: minnie.editing.player };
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

/* ---------- the keyboard ---------- */

// Arrow keys go to the next place that can be used, and the keyboard keeps its place when one turns off.
const keys = Playset.grid.keys(boardEl, { cells: () => cells, cols: () => Math.sqrt(cells.length) });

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
  const exact = entry.depth >= T.empties(state.b); // it looked to the end of every line, so an even score is a sure draw
  return { kind: T.outcome(entry.score, exact), plies: MinnieMax.readScore(entry, T.WIN).moves };
}

const OUTCOME_LABEL = { win: "Win", draw: "Draw", lose: "Lose", even: "" };

function render(minnie) {
  const { state, player } = shown(minnie);
  buildBoard(state.size);
  const symbol = T.symbolOf(player);
  const over = T.isOver(state);
  const winCells = new Set(state.w ? [].concat(...T.linesOf(state.b, "x", state.size), ...T.linesOf(state.b, "o", state.size)) : []);
  const aiTurn = minnie.isAiTurn(); // MinnieMax is choosing its own move
  const live = !minnie.editing && !over && scores;
  const byMove = new Map(live ? scores.map((s) => [s.move, s]) : []);
  const best = live ? scores[0].move : null;

  const last = minnie.editing ? null : T.lastMove(minnie.history);

  cells.forEach((el, i) => {
    const cell = state.b[i];
    const playable = !minnie.editing && !over && !aiTurn && cell === ".";
    el.className = "cell" + (cell !== "." ? " " + cell : "");
    el.classList.toggle("playable", playable);
    el.classList.toggle("editable", !!minnie.editing);
    el.classList.toggle("suggested", i === best);
    el.classList.toggle("last", i === last);
    el.classList.toggle("won", winCells.has(i));
    el.disabled = !playable && !minnie.editing;
    const entry = byMove.get(i);
    const v = entry ? verdict(entry, state) : null;
    const showOutcome = v && v.kind !== "even"; // scores come only while "Highlight best move" is ticked
    el.dataset.outcome = showOutcome ? v.kind : "";
    el.firstChild.textContent = showOutcome ? OUTCOME_LABEL[v.kind] : "";
    const r = Math.floor(i / state.size) + 1, c = (i % state.size) + 1;
    const what = cell === "." ? "blank" : NAMES[cell];
    let label = `Row ${r}, column ${c}: ${what}`;
    if (minnie.editing) label += ", tap to change";
    else if (i === best) label += ", best move";
    else if (i === last) label += ", last move";
    if (showOutcome) label += ", " + OUTCOME_LABEL[v.kind].toLowerCase();
    el.setAttribute("aria-label", label);
  });

  boardEl.classList.toggle("over", over);
  boardEl.classList.toggle("editing", !!minnie.editing);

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

  let hint = hintText(minnie, state, player, over, !minnie.shouldShowBestMove(), aiTurn);
  if (live && scores.some((s) => verdict(s, state).kind === "even")) {
    hint += ` Unlabeled squares have no sure result within ${scores[0].depth} moves.`;
  }
  hintEl.textContent = hint;

  sizesEl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.size) === state.size)));
  misereEl.checked = state.misere;
  misereEl.closest("label").firstChild.textContent = `Making ${COUNT[state.size]} in a row loses `;
  undoEl.disabled = !minnie.canUndo();
  turnEl.textContent = NAMES[T.symbolOf(T.other(player))] + "'s turn instead";
  editEl.textContent = minnie.editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  turnEl.disabled = aiTurn;
  editEl.classList.toggle("ps-btn--primary", !!minnie.editing);
  clearEl.hidden = !minnie.editing;
  keys.keep();
}

function hintText(minnie, state, player, over, playing, aiTurn) {
  if (minnie.editing) return "Tap a square to change it: blank, X, O. Tap Done when the board matches yours.";
  if (over) return "Undo a move, edit the board or start a new game.";
  if (aiTurn) return `MinnieMax is choosing ${NAMES[T.symbolOf(player)]}'s move…`;
  if (playing) return "Your move.";
  if (!scores) return "Thinking…";
  const me = NAMES[T.symbolOf(player)];
  const them = NAMES[T.symbolOf(T.other(player))];
  const { kind, plies } = verdict(scores[0], state);
  const mine = Math.ceil(plies / 2);
  // In misère a win comes on the other player's move, once every square they have left finishes a line.
  if (kind === "win" && plies === 2) return `Best move: the ringed square. Then ${them} has to make ${COUNT[state.size]} in a row, so ${me} wins.`;
  if (kind === "win") return mine === 1 ? `${me} wins with the ringed square.` : `Best move: the ringed square. ${me} can force a win in ${mine} moves.`;
  if (kind === "draw") return "Best move: the ringed square. With best play from here, it's a draw.";
  if (kind === "lose") return `${them} can force a win from here. The ringed square holds out longest.`;
  return `Best move, looking ${scores[0].depth} moves ahead: the ringed square.`;
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  minnie.getSuggestions().then((moves) => {
    if (!moves) return; // nothing to show, or the board has changed since
    scores = moves;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

function play(minnie, i) {
  if (minnie.editing || minnie.isAiTurn()) return;
  const { state, player } = current(minnie);
  if (T.isOver(state) || state.b[i] !== ".") return;
  const next = T.getNextState(state, player, i);
  minnie.pushState(next.state, next.player); // onChange thinks about the new board
}

/** A new game with another size or rule, kept as a step so Undo brings the old game back. */
function setVariant(minnie, size, misere) {
  const { state } = current(minnie);
  if (state.size === size && state.misere === misere) return;
  minnie.pushState(T.initialState(size, misere), 1); // onChange thinks about the new board
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  minnie.stopEditing(shown(minnie).state);
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  initialState: T.initialState(3),
  getMoves: ({ state }) => T.getMoves(T.normalize(state)),
  getNextState: ({ state, player, move }) => T.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => T.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => T.isOver(state),
  getStateKey: ({ state, player }) => state.b + player,
  onChange: ({ minnie }) => {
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
      if (minnie.editing) {
        minnie.editing.state.b = minnie.editing.state.b.slice(0, i) + NEXT_CELL[minnie.editing.state.b[i]] + minnie.editing.state.b.slice(i + 1);
        return render(minnie);
      }
      play(minnie, i);
    });
    sizesEl.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) setVariant(minnie, Number(b.dataset.size), current(minnie).state.misere);
    });
    misereEl.addEventListener("change", () => setVariant(minnie, current(minnie).state.size, misereEl.checked));
    undoEl.addEventListener("click", () => minnie.undo());
    turnEl.addEventListener("click", () => minnie.switchTurn());
    editEl.addEventListener("click", () => (minnie.editing ? stopEditing(minnie) : minnie.startEditing()));
    clearEl.addEventListener("click", () => {
      if (!minnie.editing) return;
      minnie.editing.state.b = ".".repeat(minnie.editing.state.b.length);
      render(minnie);
    });
    window.TicTacToeApp = {
      minnie, play, setVariant,
      get scores() { return scores; },
      get editing() { return !!minnie.editing; },
    };
  },
});
