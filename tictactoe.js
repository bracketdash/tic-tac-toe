/* Tic-tac-toe rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * A state is { b, size, misere, w }:
 *   b       the board, row by row: "." blank, "x" or "o" (size × size characters)
 *   size    3 (three in a row) or 4 (four in a row)
 *   misere  true when making a line loses instead of wins
 *   w       the winner, "x" or "o", or "" while nobody has won
 * Player 1 plays X and player 2 plays O. X moves first.
 *
 * The page runs MinnieMax with these functions. A win scores
 * WIN plus the moves left to look ahead, so a sooner win scores higher; a
 * position the search stops short of scores by its open lines.
 */
(function (root) {
  "use strict";

  const SIZES = [3, 4];
  const SYMBOLS = { 1: "x", 2: "o" };
  const WIN = 1000;
  const LINE_WEIGHTS = [0, 1, 4, 16, 64];

  const symbolOf = (player) => SYMBOLS[player];
  const other = (player) => (player === 1 ? 2 : 1);

  const Grid = typeof Playset !== "undefined" ? Playset.grid : require("playset/utils").grid;

  /** Every row, column and both diagonals, as lists of square numbers. */
  const LINES = {};
  for (const n of SIZES) LINES[n] = Grid.lines(n, n);

  /** Squares nearest the middle first: good moves come up sooner, so the search prunes more. */
  const ORDER = {};
  for (const n of SIZES) {
    const mid = (n - 1) / 2;
    const dist = (i) => Math.abs(Math.floor(i / n) - mid) + Math.abs((i % n) - mid);
    ORDER[n] = Array.from({ length: n * n }, (_, i) => i).sort((a, b) => dist(a) - dist(b) || a - b);
  }

  function initialState(size = 3, misere = false) {
    const n = SIZES.includes(size) ? size : 3;
    return { b: ".".repeat(n * n), size: n, misere: !!misere, w: "" };
  }

  /** The lines a symbol has filled. */
  function linesOf(board, symbol, size) {
    return LINES[size].filter((line) => line.every((i) => board[i] === symbol));
  }

  const isFull = (board) => board.indexOf(".") === -1;
  const isOver = (state) => !!state.w || isFull(state.b);
  const empties = (board) => board.split(".").length - 1;

  /** Who has won once `symbol` has just played: the maker of a line, or in misère their opponent. */
  function winnerAfter(board, symbol, size, misere) {
    if (!linesOf(board, symbol, size).length) return "";
    return misere ? (symbol === "x" ? "o" : "x") : symbol;
  }

  function getMoves(state) {
    if (isOver(state)) return [];
    return ORDER[state.size].filter((i) => state.b[i] === ".");
  }

  function getNextState(state, player, move) {
    if (isOver(state) || state.b[move] !== ".") return { state, player };
    const symbol = symbolOf(player);
    const b = state.b.slice(0, move) + symbol + state.b.slice(move + 1);
    return {
      state: { b, size: state.size, misere: state.misere, w: winnerAfter(b, symbol, state.size, state.misere) },
      player: other(player),
    };
  }

  /** Whose turn it is on a board, counting marks (X moves first). */
  function playerToMove(board) {
    let x = 0, o = 0;
    for (const c of board) { if (c === "x") x++; else if (c === "o") o++; }
    return x > o ? 2 : 1;
  }

  /** A state with the winner worked out from the board, for boards set by hand. */
  function stateFor(board, size, misere) {
    const x = linesOf(board, "x", size).length > 0;
    const o = linesOf(board, "o", size).length > 0;
    let w = "";
    if (x && !o) w = misere ? "o" : "x";
    else if (o && !x) w = misere ? "x" : "o";
    else if (x && o) w = "x"; // both: can't happen in play, only on an edited board; call it for X
    return { b: board, size, misere: !!misere, w };
  }

  /** A saved state from an older or broken copy: keep what makes sense, or start fresh. */
  function normalize(state) {
    // The first version of this page saved rows of "e", "x" and "o".
    if (Array.isArray(state) && state.length === 3 && state.every((row) => Array.isArray(row) && row.length === 3)) {
      const b = state.map((row) => row.map((c) => (c === "x" || c === "o" ? c : ".")).join("")).join("");
      return stateFor(b, 3, false);
    }
    if (!state || typeof state !== "object") return initialState();
    const size = SIZES.includes(state.size) ? state.size : 3;
    const misere = state.misere === true;
    const ok = typeof state.b === "string" && state.b.length === size * size && /^[.xo]+$/.test(state.b);
    return ok ? stateFor(state.b, size, misere) : initialState(size, misere);
  }

  /** How promising the board looks for one player: lines they could still fill, by how far along. */
  function openLines(state, symbol) {
    let score = 0;
    for (const line of LINES[state.size]) {
      let mine = 0, theirs = 0;
      for (const i of line) {
        if (state.b[i] === symbol) mine++;
        else if (state.b[i] !== ".") theirs++;
      }
      if (mine && !theirs) score += LINE_WEIGHTS[mine];
    }
    // In misère, a line you're building is a line you may be forced to finish.
    return state.misere ? -score : score;
  }

  /** MinnieMax's scorer: what the position is worth to `player`. */
  function getStateScore(state, player, movesRemaining) {
    const symbol = symbolOf(player);
    if (state.w) return state.w === symbol ? WIN + movesRemaining : 0;
    if (isFull(state.b)) return 0;
    return openLines(state, symbol);
  }

  /** What a score from MinnieMax means for the player it was asked for. */
  function outcome(score, exact) {
    if (score >= WIN) return "win";
    if (score <= -WIN) return "lose";
    return exact && score === 0 ? "draw" : "even";
  }

  /**
   * The move that led to the last step of a game, to mark it on the board. null when there isn't one
   * to show: a new game, or a board that was edited.
   */
  function lastMove(history) {
    const [before, now] = history.length > 1 ? history.slice(-2) : [];
    if (!before) return null;
    const state = normalize(before.state);
    const move = getMoves(state, before.player).find((m) => getNextState(state, before.player, m).state.b === now.state.b);
    return move === undefined ? null : move;
  }

  const api = {
    SIZES, WIN, LINES, initialState, linesOf, winnerAfter, isFull, isOver, empties, getMoves, getNextState,
    playerToMove, stateFor, normalize, openLines, getStateScore, outcome, symbolOf, other, lastMove,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TicTacToe = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
