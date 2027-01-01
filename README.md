# cheese.com · Skill Chess

A chess variant with randomized piece skills. Play a friend online, challenge the computer, or share a board on one device.

## Run the game

Use Node.js 24. From the project root, install dependencies, build the site, and start the game server.

```sh
npm ci
npm run build:web
npm start
```

Open `http://127.0.0.1:8787/` on the host computer. To connect another device on the same local network, open the LAN address printed in the server terminal. For friends on different networks, deploy a server that both players can reach. [Deployment guide](DEPLOY.md)

For a portable release, run `npm run release` and unzip `release/cheese-online.zip` in full. Start it with `npm start`, or double-click `start-online.cmd` on Windows. For offline games, open `dist/index.html` after running `npm run build:offline`. The offline file bundles the code, graphics, font, and sound effects.

## Play with a friend

1. Both players open the same game site.
2. The host selects **Play a Friend**, chooses a color and time control, then clicks **Create Room**.
3. Share the six-digit room code or invite link. Your friend enters the code under **Play a Friend** and selects **Join**. An invite link fills in the code.
4. White moves first. The server picks the shared skills, checks moves, runs the clocks after the first move, and decides the result. The clocks keep running while you review moves or read the Piece Guide.

Online games use Skill Chess. You can review moves during the game. Undo and skill rerolls are available in local play. After a game, both players can agree to a rematch with swapped colors and a new set of skills.

If you disconnect, the game tries to reconnect. You can refresh the original tab if session storage is available. You forfeit after three minutes offline, or sooner if your clock runs out. Leaving an active game counts as a resignation.

Share room codes with the people you intend to invite. The first player to enter a valid code takes the open seat. Waiting rooms expire after 30 minutes, and completed rooms stay open for 15 minutes. A server restart clears rooms. Completed game records are saved in **My Games** in your browser.

## Play and review games

Select **Play Computer** to challenge the computer, or **New Game** to choose an opponent, a mode, and a time control. You can play as either color against the computer. Difficulty options are **Easy**, **Standard**, and **Hard**.

Select a piece and then a destination, or drag the piece to its destination. Try selecting the knight on b1 and choosing a square marked with a gold diamond. Dots mark regular moves, red rings mark captures, and gold diamonds or outlines mark skill moves. On a touchscreen, a dragged piece appears just above your finger so the destination stays visible. Drop outside the board or press Esc to cancel a drag.

On desktop, right-click to mark a square or right-drag to draw an arrow. Repeat a mark to remove it, or press Esc to clear all marks. Marks are temporary.

- **Skill Chess** draws one of three forms for each of the six piece types, for 729 possible sets of skills. Both players get the same forms, and one-use skills are tracked per piece. In a local game, select **Reroll** before the first move to choose a new set.
- **Classic Chess** uses standard moves. Choose 5, 10, 15, or 30 minutes per side, or select **Untimed**. These time controls also apply to Skill Chess.
- **Piece Guide** covers all 18 forms. Hover over a piece or skill entry on desktop, or select a piece on mobile to see its skill. A small minus sign on a piece means its one-use skill has been spent.
- **Moves** lets you step through the game. A sparkle marks a skill move. Select **Return to Current Position** to resume play. Undo restores the board, remaining skills, and clocks. Against the computer, it returns to your previous turn.
- **My Games** keeps up to eight recent games. Export or import a game as JSON to move it between browsers, devices, or site addresses. Imports are replayed to validate each move and include the setup, moves, clocks, and result. Preferences are stored separately.
- **Settings** offers four board colors, move hints, coordinates, animations, and sound previews. Auto-flip is available for local two-player games. Use the speaker button to mute or unmute.
- **Clocks** start after the first move. In local play, clocks pause while you review moves, open a dialog, or switch away from the page.

## Rules and saves

Using a skill takes a turn. A skill that can capture can also give check, and a move must leave your own king safe. A promoting pawn gains the selected piece type’s form. The Revival Bishop stays in place and revives a captured friendly pawn on an orthogonally adjacent empty square. Revival is unavailable on the first and last ranks. The revived pawn counts as having moved and has spent any one-use skill.

Checkmate, resignation, and timeouts decide a winner. Stalemate, threefold repetition, the fifty-move rule, and positions with only the two kings are automatic draws. Classic Chess also recognizes standard insufficient-material draws. Skill Chess retains play while pieces with additional moves remain.

The browser stores the current game, recent games, and settings locally. Starting a new game archives a game you played or finished. If another tab updates the active game, reload to continue from the latest position. Each site address and the offline file have separate browser storage. The app currently uses invite rooms for online play and has no accounts, matchmaking, or cloud saves.

## Development

The project uses React, TypeScript, Vite, and Chessground 10.5.0. On Windows PowerShell, `npm.cmd` can be used in place of `npm`.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependencies. |
| `npm run dev` | Start the development server. |
| `npm run build:web` | Check types and build the website into `dist-web/`. |
| `npm run build:offline` | Check types and build the standalone offline page. |
| `npm run build` | Build the web and offline editions. |
| `npm run preview` | Preview the web build locally. |
| `npm start` | Serve `dist-web/` and the WebSocket room service. |
| `npm run release` | Build both editions and create the online and static ZIP packages. |

In a workspace with the local `tests/` directory, `npm test` runs the unit tests, `npm run test:browser` builds and runs browser tests, and `npm run check` runs both. Browser tests use Edge by default. Set `BROWSER_CHANNEL=chrome` to use Chrome. Test screenshots go to `.checks/`.

The HTTP and room servers live in `server/index.ts` and `server/rooms.ts`. The game engine and skill definitions are in `src/game.ts` and `src/rules.ts`. The Chessground integration in `src/ground.ts` uses the game engine for legality, skill effects, and outcomes. [Media credits](src/media/CREDITS.md)

## Source and license

The project is licensed under [GPL-3.0-or-later](LICENSE) and uses [Chessground](https://github.com/lichess-org/chessground), developed by the Lichess team. Dependencies and media retain their own license notices.

Open **How to Play** for **Download Source** and **Licenses and Credits**. The web build serves both files from the site root, and the offline edition embeds them. The source archive includes the app, assets, build configuration, lockfile, and a copy of the corresponding Chessground source under `vendor/chessground/`. From the extracted project root, run `npm ci` and `npm run build` to build it with the locked npm dependencies.
