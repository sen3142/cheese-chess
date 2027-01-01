# Deployment Guide

## Run the room server

Use Node.js 24. From the repository root, run `npm ci`, `npm run build:web`, and `npm start`. If you are using the portable package instead, extract all of `release/cheese-online.zip`, including `node_modules/ws`, and run `npm start`. On Windows you can also double-click `start-online.cmd`.

The server binds to `0.0.0.0:8787` by default and serves the website and WebSocket endpoint on the same port. Players on the same local network can use the LAN address printed at launch. For a quick test on one machine, use separate browser profiles or a regular and private window. Each server process keeps its own rooms, so both players must use the same host and port.

## Play across different networks

Run the Node service on a host that both players can reach. For a hosted deployment, use these settings.

| Setting | Value |
| --- | --- |
| Runtime | Node.js 24 |
| Root directory | Repository root |
| Build command | `npm ci --include=dev && npm run build:web` |
| Start command | `npm start` |
| Listener | `0.0.0.0` on the host-provided `PORT` |

Open the HTTPS address assigned by your host. The browser connects to the same site over WebSocket at `/api/room`. You can also use a private network that both players already have access to for a small test.

For a self-hosted HTTPS deployment, bind Node to loopback and put it behind a reverse proxy. Preserve the public `Host` and `Origin` for the WebSocket upgrade on `/api/room`. With Caddy, replace `play.example.org` with your domain.

```caddyfile
play.example.org {
    reverse_proxy 127.0.0.1:8787
}
```

To bind the Node service to loopback in PowerShell, run the following commands.

```powershell
$env:HOST = '127.0.0.1'
$env:PORT = '8787'
npm.cmd start
```

Rooms live in one Node process. A restart or redeploy ends active games. Waiting rooms expire after 30 minutes, and completed rooms expire after 15 minutes. The server allows up to 300 rooms and 60 new connections per minute per source address. A reverse proxy can cause players to share that connection limit. The first player to enter a valid room code claims the open seat, and reconnecting uses a separate seat credential stored in the browser.

## Publish the static edition

A static host can serve local two-player and computer games. Online play requires a WebSocket backend on the same origin at `/api/room`.

Upload the contents of `release/cheese-web.zip`, or build and publish the `dist-web/` directory. Keep `index.html`, `assets/`, `cheese-source.zip`, and `licenses.txt` together. Players can download the source and notices from **How to Play**. For a standalone offline edition, build and open `dist/index.html`.

| Setting | Value |
| --- | --- |
| Project root | The directory containing `package.json` |
| Install command | `npm ci` |
| Build command | `npm run build:web` |
| Publish directory | `dist-web` |
| Entry page | `index.html` |
| Optional build variable | `SITE_URL` with the full public site URL |

Set `SITE_URL` to add the canonical and sharing URLs. The default build uses relative asset paths. The room endpoint remains at the origin’s root. The cheese.com label is the project name, and you can use an HTTPS address assigned by the host or a domain you control.

## Build and test

To build and preview from the repository on Windows, run these commands in PowerShell.

```powershell
npm.cmd ci
npm.cmd run build:web
npm.cmd run preview -- --host 127.0.0.1
```

In a workspace with the local `tests/` directory, `npm run check` runs the unit tests, both builds, and browser tests. The browser tests default to Edge. To use Chrome, set `BROWSER_CHANNEL` to `chrome`. The web build includes type checking.

Run `npm run release` to create both distribution packages. When updating a running server, wait until active games are over before restarting it.

## Source and licensing

The app uses [Chessground](https://github.com/lichess-org/chessground#license) from the Lichess team and is distributed under GPL-3.0-or-later. Include the matching source archive and license notices with every deployment and rollback.

The build plugin `sourceBundle.ts` generates the source archive and notices. Update its file list when moving required assets or adding new source directories. Verify that the extracted source can install dependencies and build independently.

## Caching and rollback

- On hosts that support a `_headers` file, apply the rules copied from `web/_headers`. Otherwise, configure the equivalent responses with your host. Adjust the paths when serving the app under a subdirectory.
- Use `Cache-Control: no-cache` for the entry page, source archive, and license notices. Use long-lived caching only for content-hashed assets. Deploy the complete build together, or upload assets before updating the entry page and keep the previous assets available for open tabs.
- Keep `blob:` in the content security policy’s `worker-src` so the computer opponent can start its Web Worker. The hash in `style-src-attr` permits the fixed `color-scheme:light only` style Chessground uses for arrow overlays. Retest the policy after upgrading Chessground.
- Keep a complete copy of the previous build. If a deployment breaks the page, asset loading, or moves, restore that build and refresh the entry page cache. Players can export important games through **My Games**.

## Verify a deployment

1. Use two separate browser sessions on the deployed site. Create and join a room, play a regular move and a skill move, and check that both boards and clocks agree. Refresh either tab and verify that it rejoins the correct seat.
2. On a desktop browser and a real phone, check board rendering, sound, and dragging. Test both phone orientations.
3. Choose **Play Computer** and try both colors. Check that a skill, an undo, and switching away and back leave the expected position and turn.
4. Make a few moves, refresh, and start a new game. Restore the previous game under **My Games**, then test exporting and importing it.
5. In **How to Play**, download the source and license notices. Check the browser console and network panel for failed requests, script errors, or policy blocks.

Browser storage is tied to the site’s origin. Export any games you want to keep before changing the site address and import them at the new address. The game includes no ads, tracking, or third-party analytics. Host logs, DNS, and certificates depend on the hosting setup.
