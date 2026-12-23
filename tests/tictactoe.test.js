// Run with: npm test, or node tests/tictactoe.test.js   (FUZZ=n for more random games)
"use strict";
const T = require("../tictactoe.js");
const { seeded } = require("playset/utils").random;

const { check, eq, done } = require("./check.js").suite();

/** Board from rows like "x.o". */
const B = (...rows) => rows.join("");
const S = (b, misere = false) => T.stateFor(b, Math.sqrt(b.length), misere);

/* ---------- MinnieMax on its own: the app's search, with no page ---------- */
const MinnieMax = require("minnie-max");
// Before each search MinnieMax waits one timer tick, so a page can show its thinking orb. On
// Windows a tick takes several milliseconds, and this file runs thousands of searches, so here
// a zero-delay timer runs right away instead.
const timer = global.setTimeout;
global.setTimeout = (fn, ms, ...args) => (ms ? timer(fn, ms, ...args) : setImmediate(fn, ...args));
const rules = {
  getMoves: ({ state }) => T.getMoves(state),
  getNextState: ({ state, player, move }) => T.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => T.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => T.isOver(state),
  getStateKey: ({ state, player }) => state.b + player,
};
function search(state, player, movesAhead, extra = {}) {
  // Exactly movesAhead moves ahead, with no time limit, unless extra gives the effort a time.
  return new MinnieMax({ ...rules, maxMovesAhead: movesAhead, efforts: { medium: Infinity }, ...extra }).getScoredMoves(state, player);
}
/** Every move scored, looking to the end of the game. */
const solve = (b, misere = false) => search(S(b, misere), T.playerToMove(b), T.empties(b));
const outcomes = (scored) => scored.map((m) => T.outcome(m.score, true));

/** Plain minimax with no pruning: the slow, obviously right answer. +1 win, 0 draw, -1 loss. */
function truth(state, player, memo) {
  const key = state.b + player;
  if (memo.has(key)) return memo.get(key);
  let v;
  if (state.w) v = state.w === T.symbolOf(player) ? 1 : -1;
  else if (T.isFull(state.b)) v = 0;
  else {
    v = -Infinity;
    for (const m of T.getMoves(state)) {
      const n = T.getNextState(state, player, m);
      v = Math.max(v, -truth(n.state, n.player, memo));
    }
  }
  memo.set(key, v);
  return v;
}
const NAME = { 1: "win", 0: "draw", "-1": "lose" };

(async () => {
  /* ---------- the app's time limit changes nothing a quick search can finish ---------- */
  // With a time limit the search stops once every line has ended, so a win's score (WIN plus
  // the moves left) counts from a shorter depth; what it means stays the same.
  const meaning = (scored) => scored.map((m) => {
    const kind = T.outcome(m.score, true);
    return [m.move, kind, kind === "draw" ? 0 : m.depth - (Math.abs(m.score) - T.WIN)];
  });
  const timed = await search(T.initialState(3), 1, 9, { efforts: { medium: MinnieMax.efforts.low } });
  eq("at Low effort, the same advice", meaning(timed), meaning(await search(T.initialState(3), 1, 9)));
  check("and every opening is a draw, looking to the end", timed.length === 9 && timed.every((m) => m.score === 0 && m.depth === 9), timed);
  const midgame = S(B("x.o", ".x.", "..."));
  eq("and the same wins, losses and how soon, mid-game", meaning(await search(midgame, 2, 9, { efforts: { medium: MinnieMax.efforts.low } })), meaning(await search(midgame, 2, 9)));

  /* ---------- lines ---------- */
  eq("8 lines on 3 × 3", T.LINES[3].length, 8);
  eq("10 lines on 4 × 4", T.LINES[4].length, 10);
  check("4 × 4 anti-diagonal", T.LINES[4].some((l) => l.join() === "3,6,9,12"));
  eq("moves come center first", T.getMoves(T.initialState(3))[0], 4);
  eq("all nine squares to start", T.getMoves(T.initialState(3)).length, 9);

  /* ---------- playing ---------- */
  const one = T.getNextState(T.initialState(3), 1, 4);
  eq("X plays first", one.state.b, B("...", ".x.", "..."));
  eq("then it's O's turn", one.player, 2);
  eq("O's mark", T.getNextState(one.state, 2, 0).state.b, B("o..", ".x.", "..."));
  const taken = T.getNextState(one.state, 2, 4);
  check("a taken square changes nothing", taken.state === one.state && taken.player === 2);
  eq("turn from the marks", [T.playerToMove("........."), T.playerToMove("....x...."), T.playerToMove("o...x....")], [1, 2, 1]);

  /* ---------- winning ---------- */
  eq("three in a row wins", T.getNextState(S(B("xx.", "oo.", "...")), 1, 2).state.w, "x");
  eq("a column", T.getNextState(S(B("x.o", "x.o", "...")), 2, 8).state.w, "o");
  eq("a diagonal", T.linesOf(B("x..", ".x.", "..x"), "x", 3), [[0, 4, 8]]);
  eq("four in a row on 4 × 4", T.getNextState(S(B("xxx.", "ooo.", "....", "....")), 1, 3).state.w, "x");
  eq("three isn't enough on 4 × 4", T.getNextState(S(B("xx..", "oo..", "....", "....")), 1, 2).state.w, "");
  eq("misère: making a line loses", T.getNextState(S(B("xx.", "oo.", "..."), true), 1, 2).state.w, "o");
  eq("misère works for O too", T.winnerAfter(B("ooo", "xx.", "x.."), "o", 3, true), "x");
  check("no moves after a win", T.getMoves(S(B("xxx", "oo.", "..."))).length === 0);
  check("a full board with no line is over", T.isOver(S(B("xox", "xoo", "oxx"))));
  eq("a hand-set board finds its winner", S(B("ooo", "xx.", "x..")).w, "o");
  eq("and in misère, the other player", S(B("ooo", "xx.", "x.."), true).w, "x");

  /* ---------- scores ---------- */
  check("a win outscores anything", T.getStateScore(S(B("xxx", "oo.", "...")), 1, 0) >= T.WIN);
  check("a sooner win scores higher", T.getStateScore(S(B("xxx", "oo.", "...")), 1, 3) > T.getStateScore(S(B("xxx", "oo.", "...")), 1, 0));
  eq("the loser scores 0", T.getStateScore(S(B("xxx", "oo.", "...")), 2, 3), 0);
  eq("a draw scores 0", T.getStateScore(S(B("xox", "xoo", "oxx")), 1, 0), 0);
  check("an open line counts", T.openLines(S(B("xx.", "...", "...")), "x") > T.openLines(S(B("xo.", "...", "...")), "x"));
  check("and in misère it counts against you", T.openLines(S(B("xx.", "...", "..."), true), "x") < 0);

  /* ---------- saved states ---------- */
  eq("garbage becomes a new board", T.normalize({ b: "nope" }), T.initialState());
  eq("null", T.normalize(null), T.initialState());
  eq("a bad size becomes 3 × 3", T.normalize({ size: 7, b: "." }), T.initialState());
  eq("size and misère kept", T.normalize({ b: ".".repeat(16), size: 4, misere: true }), T.initialState(4, true));
  eq("a game saved by the first version", T.normalize([["x", "e", "e"], ["e", "o", "e"], ["e", "e", "x"]]), S(B("x..", ".o.", "..x")));
  eq("the winner is recomputed", T.normalize({ b: B("xxx", "oo.", "..."), size: 3, w: "o" }).w, "x");

  /* ---------- MinnieMax's minimax against the slow answer, every 3 × 3 position ---------- */
  for (const misere of [false, true]) {
    const memo = new Map();
    const seen = new Set();
    const positions = [];
    (function walk(state, player) {
      if (seen.has(state.b)) return;
      seen.add(state.b);
      if (T.isOver(state)) return;
      positions.push({ state, player });
      for (const m of T.getMoves(state)) { const n = T.getNextState(state, player, m); walk(n.state, n.player); }
    })(T.initialState(3, misere), 1);
    let wrong = 0, firstWrong = null;
    for (const { state, player } of positions) {
      const scored = await search(state, player, T.empties(state.b));
      const ok = scored.length === T.getMoves(state).length && scored.every(({ move, score }) => {
        const n = T.getNextState(state, player, move);
        return T.outcome(score, true) === NAME[-truth(n.state, n.player, memo)];
      });
      if (!ok) { wrong++; firstWrong = firstWrong || { b: state.b, scored }; }
    }
    eq((misere ? "misère" : "classic") + ": every move of every position scored right (" + positions.length + " positions)", wrong, 0);
    if (firstWrong) console.log(firstWrong);
  }

  /* ---------- known results ---------- */
  check("classic: every opening draws", outcomes(await solve(".........")).every((o) => o === "draw"));
  const misere = await solve(".........", true);
  eq("misère: the center is the only opening that doesn't lose", misere.filter((m) => T.outcome(m.score, true) !== "lose").map((m) => m.move), [4]);
  check("X wins after O answers the center on an edge", T.outcome((await solve(B("...", "ox.", "...")))[0].score, true) === "win");
  const fork = (await solve(B("x..", ".o.", "..x")))[0];
  check("O must take an edge against opposite corners", [1, 3, 5, 7].includes(fork.move) && T.outcome(fork.score, true) === "draw", fork);
  eq("takes a win in one", (await solve(B("xx.", "oo.", "...")))[0].move, 2);
  eq("blocks a line", (await search(S(B("xx.", "o..", "...")), 2, 2))[0].move, 2);
  // Any win now must outscore every slower forced win.
  for (const b of [B("x.x", ".oo", "x.."), B("xo.", ".x.", "o.."), B("x..", ".o.", "x.o")]) {
    const scored = await solve(b);
    const p = T.playerToMove(b);
    const now = scored.filter((m) => T.getNextState(S(b), p, m.move).state.w === T.symbolOf(p));
    const later = scored.filter((m) => !now.includes(m) && T.outcome(m.score, true) === "win");
    check("prefers the quicker win: " + b, now.length && later.every((m) => m.score < Math.min(...now.map((n) => n.score))), scored);
  }

  /* ---------- 4 × 4 ---------- */
  eq("4 × 4: takes four in a row", (await search(S(B("xxx.", "ooo.", "....", "x..o")), 1, 3))[0].move, 3);
  eq("4 × 4: blocks four in a row", (await search(S(B("ooo.", "xx..", "x...", "....")), 1, 4))[0].move, 3);
  const late = await solve(B("xo.x", "o.xo", ".xo.", "ox.."));
  check("4 × 4: solved to the end once the board fills", late.length === 6 && late.every((m) => T.outcome(m.score, true) !== "even"), late);
  const started = Date.now();
  const opening = await search(T.initialState(4), 1, 6);
  check("4 × 4: six moves ahead from an empty board is quick", opening.length === 16 && Date.now() - started < 3000, Date.now() - started);

  /* ---------- games ---------- */
  const rand = seeded(7);
  const games = Number(process.env.FUZZ) || 60;
  for (const misere of [false, true]) {
    let lost = 0;
    for (let g = 0; g < games; g++) {
      const solverPlays = (g % 2) + 1;
      let state = T.initialState(3, misere), player = 1;
      while (!T.isOver(state)) {
        const moves = T.getMoves(state);
        const move = player === solverPlays
          ? (await search(state, player, 9))[0].move
          : moves[Math.floor(rand() * moves.length)];
        ({ state, player } = T.getNextState(state, player, move));
      }
      if (state.w && state.w !== T.symbolOf(solverPlays)) lost++;
    }
    eq((misere ? "misère" : "classic") + ": MinnieMax never loses to random play (" + games + " games)", lost, 0);
    let state = T.initialState(3, misere), player = 1;
    while (!T.isOver(state)) ({ state, player } = T.getNextState(state, player, (await search(state, player, 9))[0].move));
    eq((misere ? "misère" : "classic") + ": MinnieMax against itself draws", state.w, "");
  }

  {
    /* ---------- the last move, marked on the board ---------- */
    const G = require("../tictactoe.js");
    let wrong = 0, found = 0, all = 0;
    for (let g = 0; g < 30; g++) {
      const history = [{ state: G.initialState(3, false), player: 1 }];
      for (let k = 0; k < 60; k++) {
        const { state, player } = history[history.length - 1], moves = G.isOver(state) ? [] : G.getMoves(state, player);
        if (!moves.length) break;
        const m = moves[Math.floor(Math.random() * moves.length)], next = G.getNextState(state, player, m);
        history.push(next);
        const last = G.lastMove(history);
        all++;
        if (last === null || !(last === m)) wrong++;
        else found++;
      }
    }
    eq("the last move is found in random games", wrong, 0);
    check("every time", found === all, { found, all });
    const start = { state: G.initialState(3, false), player: 1 };
    eq("no last move in a new game", G.lastMove([start]), null);
    eq("or when nothing changed", G.lastMove([start, start]), null);
  }

  done();
})();
