# Tic-Tac-Toe Helper

1. Go here: https://bracketdash.github.io/tic-tac-toe/
2. Play the game as normal: tap a square to place the next mark. X goes first. The line above the board says whose turn it is, and who won. The last mark made is on a yellow square.
3. See the best next move ringed, with how the game will go from here: a forced win (and how soon), a draw, or which move holds out longest. Each open square is labeled Win, Draw or Lose, for how the game turns out if you play there.
4. Pick a variant: **3 × 3, three in a row** or **4 × 4, four in a row**, and **Making three in a row loses** (misère; four on 4 × 4), where whoever completes a line loses instead.
5. To match a game already in progress, tap Edit board, tap squares to cycle them between blank, X and O, then tap Done. Switch whose turn it is at any time and undo moves (on a phone, with the arrow beside whose turn it is).
6. Or play against MinnieMax: the control bar has a row for each player: P1 for X (who moves first) and P2 for O. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move*, under the rows, shows you the best move and the Win, Draw and Lose labels on your turns; untick it to play on your own. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best. On 3 × 3 it looks 9 moves ahead, to the end of every game, so the advice is perfect. On 4 × 4 it looks as far as it can in its time, and a square with no sure result that far ahead gets no label. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time.

## Built with

[MinnieMax](https://bracketdash.github.io/minnie-max/) does the thinking and draws the control bar, and [Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window and the light / dark / system switch. Playset's utils plugin moves between squares with the arrow keys and finds every line on both board sizes. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `tictactoe.js` (the rules) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/tictactoe.test.js` checks that the last move is found in random games. It also checks the rules on 3 × 3 and 4 × 4 and in misère, old saves, and that the look-ahead draws every classic opening. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
