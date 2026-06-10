# Bomberman-DOM Development Plan

---

## Current Game Idea

A browser-based Bomberman game where **2 to 4 players** battle in real time on a shared map until only one player is left standing. Players connect via WebSockets, enter a nickname, wait in a lobby, and then fight across a grid-based arena.

Each player starts in one of the **4 corners** of the map with **3 lives**. Players place bombs to destroy soft blocks, eliminate opponents, and collect power-ups. The last player alive wins.

**Stage completion mechanic (current solo remnant):** The solo mode has a hidden door and enemy AI progression across 5 stages — this is legacy behavior and is considered a bonus/optional feature, not the core game.

**Confirmed working (tested):**
- Multiplayer mode (2–4 players connecting and playing together)
- Co-op mode (team and 2v2 flows)
- WebSocket chat (players can message each other in real time)
- Nickname entry and lobby waiting screen
- WebSocket sync for player state, bombs, and map updates
- Game rendering is fully DOM-based — no canvas used anywhere in the project

**Current tech stack:**
- Vanilla JS ES modules
- **DOM-based rendering** — all game objects (walls, players, bombs, explosions, HUD) are rendered as `<div>` and `<img>` elements using `h()` from the framework, collected into `renderNodes`, and patched onto the page each frame via `createApp` + `createStore`
- Custom in-project reactive framework (`public/js/framework/`) used for both game rendering and UI overlays
- Node.js + WebSockets (`server.js`) for multiplayer sync

---

## Current Issues

### High Priority

#### 1. Game Rebuilds All DOM Nodes Every Frame
The current rendering approach builds the entire node list from scratch every `requestAnimationFrame` tick via `beginRender()` → `renderNodes = []` → push everything → `commitRender()`. Even tiles that have not changed are re-created as virtual nodes each frame. The framework diffs them, but the virtual node creation cost is unnecessary for static elements. Static elements (hard walls, floor tiles) should be rendered once; only dynamic elements (players, bombs, explosions) need per-frame updates.

#### 2. Menu Screens Are Built Imperatively, Not as Framework Components
The main menu, pause menu, co-op menu, and game over screen are built using the same `addNode` / `addText` / `commitRender` pipeline as the game world — they are re-created every frame alongside the game. The multiplayer lobby and chat (`MultiplayerClient`) are the correct pattern: standalone `createApp` + `createStore` components that only re-render when their own state changes. All menu screens should follow this pattern.

#### 3. Lobby Timer Logic Needs Verification
The server has a `countdownMs` value but the exact spec behavior must be confirmed:
- If **2+ players** join and **4 is not reached within 20 seconds** → a 10-second countdown starts
- If **4 players** join before the 20 seconds expire → the 10-second countdown starts immediately

#### 4. No Performance Guarantees
The game has no enforced 60fps target and no frame drop detection. The spec requires the game to run at **60fps at all times** with proper `requestAnimationFrame` usage. The existing `PerformanceMonitor` at `public/js/performance/PerformanceMonitor.js` should be integrated properly.

#### 5. Player Sprite Animation Is Incorrect
The player walking animation is misaligned. Frame width was corrected from 16 to 15 px but the animation across all 4 movement directions still needs review and fixing.

#### 6. Pause Menu Is Incomplete
The current pause menu only has Continue and Restart (full game restart). Missing: Restart Stage, Settings, Quit to Main Menu.

#### 7. Game Over Screen Has No Buttons
When all lives are lost the screen shows "Press Enter" only — no Restart or Go to Main Menu buttons.

#### 8. No Settings Menu
No screen exists to control audio volume, SFX volume, mute/unmute, or key bindings.

#### 9. Save System Is Broken (Solo Mode)
Pressing `S` saves to `localStorage` but there is no way to load it back — no Continue option exists in the main menu. Relevant only to the solo bonus mode.

---

## Features to Add

### Priority 1 — Core Rendering & Performance

1. **Split static and dynamic rendering** — render hard walls and floor tiles once into a static layer on game start; only re-render dynamic elements (players, bombs, explosions, power-ups) each RAF tick via the framework store
2. **Enforce 60fps game loop** — validate `requestAnimationFrame` usage, measure frame timing with `PerformanceMonitor`, ensure no dropped frames under normal gameplay
3. **Verify and polish lobby timer logic** — confirm the 20s window and 10s countdown match the spec exactly in `server.js`

### Priority 2 — UI Screens (Framework Components)

4. **Redesign Main Menu** as a standalone `createApp` component: **New Journey**, **Continue** (disabled when no save), **Settings**, **Leaderboard**
5. **Redesign Pause Menu** as a standalone `createApp` component: Continue, Restart Stage (current stage only), Settings, Quit to Main Menu
6. **Redesign Game Over Screen** as a standalone `createApp` component: Restart, Go to Main Menu buttons
7. **Game Win Screen** — shown when one player is left standing; displays winner nickname and final score; saves to leaderboard
8. **Settings Menu** — music volume, SFX volume, mute toggle, key binding display; wired to `AudioManager` and `GAME_CONTROLS_CONFIG`
9. **Polish WebSocket chat UI** — confirmed working; needs layout and style adjustments

### Priority 3 — Game Improvements

10. **Fix Player Animation** — audit all 4 direction animations, correct frame data and timing
11. **Power-Up Score Bonus** — award +200 score per power-up collected; currently gives no score
12. **Leaderboard** — store top 10 scores in `localStorage`; entries include score, survival time, and date; displayed on main menu
13. **Data-driven Power-Up Registry** — define power-ups as `{ type, label, image, apply(game) }` entries so new types can be added without restructuring core logic

### Bonus / Optional Features

14. **Solo + AI Co-op Mode** — AI-controlled enemies; all human players win if AI is defeated
15. **Local Co-op** — two players on same keyboard (WASD + Arrow Keys)
16. **Extra Power-Ups** — Bomb Push (throw placed bomb), Bomb Pass (walk through bombs), Block Pass (walk through soft blocks), Detonator (manual bomb trigger), 1 Up (extra life), drop power-up on death
17. **Team Mode** — 2v2 matchmaking
18. **Ghost Mode After Death** — dead players become ghosts; touching a living player revives them; caught in explosion = permanent death

---

## Framework Usage

**All rendering and UI already uses and must continue to use the project framework at `public/js/framework/`.**

| Export | File | Purpose |
|---|---|---|
| `h(tag, props, ...children)` | `dom.js` | Build virtual DOM nodes |
| `text(value)` | `dom.js` | Create text nodes |
| `createApp({ root, view, store, router })` | `renderer.js` | Mount a reactive app; patches DOM on store/router change |
| `createStore(initialState)` | `store.js` | Reactive state — `getState`, `setState`, `update`, `subscribe` |
| `createRouter()` | `router.js` | Client-side routing between screens |

**How the game currently renders:** Each RAF tick, `beginRender()` clears `renderNodes`, every `drawXxx()` call pushes virtual nodes via `addNode()` / `addImage()`, then `commitRender()` calls `renderStore.update()` which triggers the framework to diff and patch only changed DOM nodes.

**Correct pattern for new UI components:** `MultiplayerClient` in `main.js` — it uses a dedicated `createApp` + `createStore` and only re-renders when its own store changes. All new menu screens must follow this pattern instead of being rebuilt every game frame.

---

## Performance Requirements

- Game loop must run at **60fps** at all times
- Use `requestAnimationFrame` for every frame — never `setInterval` or `setTimeout` for game ticks
- No frame drops under normal gameplay conditions
- Use `PerformanceMonitor` (`public/js/performance/PerformanceMonitor.js`) to measure and display FPS
- Static elements must not be re-created as virtual nodes every frame
- Measure performance in both Firefox and Chrome developer tools

---

## Development Plan — Task Division (4 Members)

---

### Member 1 — Rendering Performance & Map

**Scope:** Improve the existing DOM rendering pipeline for the map and environment.

**Tasks:**
- Separate the map into a **static layer** (hard walls, floor tiles — rendered once on stage start) and a **dynamic layer** (soft blocks, door, power-ups — updated only when their state changes)
- Wire the static layer to stage start so it is built once via `h()` and never rebuilt unless a new stage begins
- Implement soft block destruction as a state change in a `createStore` (set `destroyed: true` → CSS class triggers fade-out animation)
- Render power-up items as DOM elements that appear when a block is destroyed
- Enforce 60fps: integrate `PerformanceMonitor`, validate RAF loop, remove any non-RAF timed updates
- Ensure the full map is always visible with no scroll

**Files likely touched:**
- `public/js/main.js` (`beginRender`, `commitRender`, `drawCellBase`, `createMapLayout`, `renderGame`)
- New file: `public/js/game/MapRenderer.js`
- `public/js/performance/PerformanceMonitor.js`
- CSS: `public/css/` (block destruction animation, static layer styles)

---

### Member 2 — Player Rendering, Animation & Movement

**Scope:** Fix player animation and improve player entity rendering.

**Tasks:**
- Fix walking animation for all 4 directions — audit frame width (15 px), height (16 px), frame count, and timing in `FRAME_DATA` and `drawPlayerEntity`
- Verify idle frame displays correctly when the player is stationary
- Ensure remote player positions from WebSocket messages are applied smoothly at 60fps
- Render player death animation and invincibility flicker state correctly
- Display lives count and player nickname above each player element
- Review `playerSpeed` (150 px/s base) and Speed Up increment (20 px/s) for game feel

**Files likely touched:**
- `public/js/main.js` (`drawPlayer`, `drawPlayerEntity`, `drawRemotePlayers`, `FRAME_DATA`, `updatePlayer`)
- `public/js/config/GameRuntimeConfig.js` (speed tuning, frame data)

---

### Member 3 — Bombs, Explosions, Power-Ups & Server

**Scope:** Improve bomb/explosion rendering, power-up score, and server-side lobby logic.

**Tasks:**
- Add CSS animation to bomb elements (pulse on fuse) using class-based state in the store rather than per-frame manual scaling
- Add directional CSS classes to explosion elements (horizontal, vertical, core) for cleaner styling
- Add **+200 score per power-up collected** in `applyPowerUp()`
- Build a data-driven `POWER_UP_REGISTRY` — `{ type, label, image, apply(game) }` — so new power-up types can be added without changing core logic; migrate existing 3 types into it
- Verify and fix lobby timer in `server.js`: 20s wait window, 10s countdown triggered by 4 players or 2+ after 20s
- Ensure all bomb, explosion, and pickup WebSocket events remain correctly synced across clients

**Files likely touched:**
- `public/js/main.js` (`placeBomb`, `explodeBomb`, `applyPowerUp`, `checkPickups`, `drawExplosion`, `drawSprite`)
- `server.js` (lobby timer, broadcast logic)
- New file: `public/js/systems/PowerUpRegistry.js`

---

### Member 4 — Menus, Chat, Lobby & Settings

**Scope:** Rebuild all menu screens as standalone framework components; polish chat and lobby.

**Tasks:**
- Build the new **Main Menu** as a standalone `createApp` component: New Journey, Continue (greyed out when no save exists in `localStorage`), Settings, Leaderboard
- Build the **Settings screen**: music volume slider, SFX volume slider, mute toggle, key binding display (read from `GAME_CONTROLS_CONFIG`, wired to `AudioManager`)
- Rebuild the **Pause Menu** as a standalone `createApp` component: Continue, Restart Stage, Settings, Quit to Main Menu
- Rebuild the **Game Over screen**: Restart, Go to Main Menu buttons
- Build the **Game Win screen**: winner display, final score, save to leaderboard
- Polish the **in-game chat panel** (confirmed working; needs layout and style improvements)
- Build the **Leaderboard screen**: top 10 scores from `localStorage`, accessible from main menu
- Ensure nickname entry and lobby waiting screen handle edge cases (disconnect mid-lobby, player count accuracy)

**Files likely touched:**
- `public/js/main.js` (menu state machine, `MultiplayerClient`, pause/gameover/complete states)
- New file: `public/js/ui/MainMenuUI.js`
- New file: `public/js/ui/SettingsUI.js`
- New file: `public/js/ui/PauseMenuUI.js`
- New file: `public/js/ui/GameOverUI.js`
- New file: `public/js/ui/GameWinUI.js`
- New file: `public/js/ui/LeaderboardUI.js`

---

## Summary Table

| # | Feature / Fix | Member | Priority |
|---|---|---|---|
| 1 | Split static/dynamic rendering layers | 1 | High |
| 2 | 60fps RAF loop + PerformanceMonitor integration | 1 | High |
| 3 | Verify + fix lobby timer (20s / 10s) | 3 | High |
| 4 | Fix player animation (all 4 directions) | 2 | High |
| 5 | New main menu as framework component | 4 | High |
| 6 | Pause menu as framework component | 4 | High |
| 7 | Game Over screen with buttons | 4 | High |
| 8 | Game Win screen | 4 | High |
| 9 | Settings screen (audio + key bindings) | 4 | High |
| 10 | Polish WebSocket chat UI | 4 | Medium |
| 11 | Power-up score bonus (+200) | 3 | Medium |
| 12 | Data-driven power-up registry | 3 | Medium |
| 13 | Leaderboard system | 4 | Medium |
| 14 | Bomb CSS pulse animation | 3 | Medium |
| 15 | Solo + AI co-op mode | Any | Bonus |
| 16 | Extra power-ups (Push, Pass, Detonator, 1Up) | Any | Bonus |
| 17 | Team 2v2 mode | Any | Bonus |
| 18 | Ghost mode after death | Any | Bonus |
