# Bomberman-DOM

A real-time multiplayer Bomberman that runs entirely in the browser DOM — no canvas, no WebGL, no external libraries. 2 to 4 players join a lobby, chat over WebSockets, and battle on a shared grid until one player is left standing. Solo, co-op team and 2v2 modes are included as bonuses.

## Technologies

- Vanilla JavaScript (ES modules), no build step
- Our own mini framework (`public/js/framework/`) for all rendering and UI
- A dependency-free Node.js server (`server.js`) that serves the files and implements the WebSocket protocol by hand
- `package.json` has zero dependencies

## Requirements

- [Node.js](https://nodejs.org) (v16 or newer)
- [Git](https://git-scm.com)

## Run it locally

1. Clone and enter the repo:

   ```bash
   git clone <repository-url>
   cd bomberman-dom
   ```

2. Start the server:

   ```bash
   npm start
   ```

3. Open `http://localhost:3000` in your browser. For multiplayer, open it in 2-4 windows/browsers, pick MULTIPLAYER, enter a nickname and wait in the lobby.

Stop the server with `Ctrl + C`.

## Controls

- **Arrow keys:** move
- **X:** place a bomb
- **Space:** detonate your bombs early
- **S:** save the game (solo)
- **C:** continue a saved game (main menu)
- **Escape:** pause / close menus / go back
- **F3:** toggle the performance overlay (also in Settings)

## Architecture

The game is one class composed from focused mixin modules (`applyMixin` merges their methods onto a shared `this`):

```
public/js/
  bootstrap.js         page shell (renders through the framework)
  main.js              entry point, startBomberGame() builds and starts the game
  app/                 game class core: loop, lifecycle, viewport, map factory
  game/                gameplay mixins: bombs, entities, player state, sync, flow
  render/              DOM renderer (static/dynamic layers, HUD)
  net/                 WebSocket client (nickname, lobby, chat)
  ui/                  standalone screens: menu, settings, pause, game over,
                       game win, leaderboard, power-up bar
  audio/               music + sfx with persisted volume settings
  input/               keyboard controller
  config/              tunables, controls, constants, settings store
  framework/           the mini framework (see below)
server.js              static files + hand-rolled WebSocket lobby/relay
```

### The framework

Everything on screen goes through `public/js/framework/`:

| Export | File | Purpose |
|---|---|---|
| `createElement(tag, props, ...children)` | `dom.js` | build virtual DOM nodes |
| `text(value)` | `dom.js` | build text nodes |
| `createApp({ root, view, store })` | `renderer.js` | mount a view, re-render by diffing on store changes |
| `createStore(initialState)` | `store.js` | reactive state (`getState`, `setState`, `update`, `subscribe`) |
| `createRouter(routes)` | `router.js` | hash router for the page shell |
| `bindEvent(el, type, handler)` | `events.js` | event handling through native `on*` properties (no `addEventListener`) |

Conventions:

- Menus and overlays are standalone `createApp` + `createStore` components that mount and unmount as DOM. They never render inside the game loop.
- The game world renders each frame through a virtual DOM diff. Static map tiles are cached in their own layer and only rebuilt when invalidated, which keeps the game at 60fps.
- The HUD power-up bar is a store-driven component (`ui/PowerUpBar.js`) — updating the store patches only the changed spans.
- Element events are attached by the framework through `on*` properties; app code uses `bindEvent` instead of `addEventListener`.

## Multiplayer

- The server owns the lobby: 20s wait once 2+ players joined, then a 10s countdown (starts immediately at 4 players).
- On start the server broadcasts the player list and a map seed; every client generates the identical map from the seed.
- In-match state (movement, bombs, map changes, enemies) is simulated on the clients and relayed over one WebSocket per player. Remote players are interpolated for smooth 60fps movement.
- Chat works in the lobby and next to the board during a match.
- The layout is responsive: the board always keeps the majority of the width and the chat sidebar scales between 180px and 320px with the window.

## Development workflow

1. Pull the latest `main`.
2. Create a feature branch: `git checkout -b feat/my-change`.
3. Make small, focused commits with one-line messages.
4. Push the branch and open a Pull Request for review — do not push straight to `main`.

## Settings and persistence

Music/SFX volume, mute and the performance overlay toggle live in the Settings screen and persist in `localStorage`, along with the solo save game and the top-10 leaderboard.
