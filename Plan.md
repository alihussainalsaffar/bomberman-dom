# Bomberman-DOM Development Plan

---

## Current Game Idea

A browser-based Bomberman game where **2 to 4 players** battle in real time on a shared map until only one player is left standing. Players connect via WebSockets, enter a nickname, wait in a lobby, and then fight across a grid-based arena.

Each player starts in one of the **4 corners** of the map with **3 lives**. Players place bombs to destroy soft blocks, eliminate opponents, and collect power-ups. The last player alive wins.

**Stage completion mechanic (current solo remnant):** The solo mode has a hidden door and enemy AI progression across 5 stages — this is legacy behavior and is considered a bonus/optional feature, not the core game.

**Current tech stack:**
- Vanilla JS ES modules
- **HTML5 Canvas** for all gameplay rendering ← violates the project spec
- Custom in-project reactive framework (`public/js/framework/`) currently used only for UI overlays (lobby, chat, nickname)
- Node.js + WebSockets (`server.js`) for multiplayer sync

**Target tech stack (after migration):**
- All game rendering must move to **DOM elements** using the project framework (`h`, `createApp`, `createStore`)
- No canvas, no WebGL, no external UI libraries
- Framework renders everything: map, walls, blocks, players, bombs, explosions, power-ups, HUD

---

## Current Issues

### Critical

#### 1. Game Uses Canvas — Violates Project Spec
The entire game (map, players, bombs, explosions, HUD) is rendered on an HTML5 Canvas. The requirement explicitly forbids canvas and WebGL. The game must be fully migrated to DOM-based rendering using the project framework. This is the highest-priority issue and blocks everything else.

#### 2. Framework Is Only Used for Overlays, Not the Game
The framework (`h`, `createApp`, `createStore`) is currently limited to the multiplayer nickname panel, lobby, and chat. Per the spec, it must be used to build the actual game world.

### High Priority

#### 3. Multiplayer Is Treated as Optional — It Is the Core
The previous plan proposed removing Multiplayer and Co-op. This is wrong. The project requirement is a **multiplayer-first** game (2–4 players, last man standing). Solo mode is the optional bonus.

#### 4. Lobby Timer Logic Is Incomplete
The server has a `countdownMs` value but the exact spec behavior is not fully implemented:
- If **2+ players** join and **4 is not reached within 20 seconds** → a 10-second countdown starts
- If **4 players** join before the 20 seconds expire → the 10-second countdown starts immediately
This logic needs to be verified and corrected in `server.js`.

#### 5. No Performance Guarantees
The game has no enforced 60fps target, no frame drop detection, and `requestAnimationFrame` is used inconsistently. The spec requires the game to run at **60fps at all times** with no frame drops and proper RAF usage.

#### 6. Player Sprite Animation Is Incorrect
The player walking animation is misaligned. Frame width was corrected from 16 to 15 px but the animation across all 4 movement directions still needs review and fixing.

#### 7. Pause Menu Is Incomplete
The current pause menu only has Continue and Restart (full game restart). Missing: Restart Stage, Settings, Quit to Main Menu.

#### 8. Game Over Screen Has No Buttons
When all lives are lost the screen shows "Press Enter" only — no Restart or Go to Main Menu buttons.

#### 9. No Settings Menu
No screen exists to control audio volume, SFX volume, mute/unmute, or key bindings.

#### 10. Save System Is Broken (Solo Mode)
Pressing `S` saves to `localStorage` but there is no way to load it back — no Continue option exists in the main menu. Relevant only to the solo bonus mode.

---

## Features to Add

### Priority 1 — Critical (Multiplayer Core)

1. **Migrate game rendering from Canvas to DOM** using `h()` and the framework — map grid, hard walls, soft blocks, players, bombs, explosions, power-ups must all become DOM elements (divs/spans styled with CSS)
2. **Enforce 60fps game loop** — use `requestAnimationFrame` correctly, measure frame timing, skip or defer non-critical work to maintain frame rate; integrate `PerformanceMonitor` properly
3. **Fix lobby timer logic** — implement the exact spec rules: 20-second wait window, 10-second countdown triggered by either 4 players or 2+ players after 20s
4. **Multiplayer nickname + lobby screen** — already partially built; ensure it is fully framework-driven and covers all edge cases (disconnect, rejoin, player count display)
5. **Real-time WebSocket chat** — in-game chat panel for all connected players; already partially implemented, must be completed and integrated with the DOM-based game view

### Priority 2 — Game Improvements

6. **Redesign Main Menu** — replace current canvas-drawn menu with a framework-built HTML menu: **New Journey**, **Continue** (disabled when no save), **Settings**; remove the raw canvas menu
7. **Improved Pause Menu** — Continue, Restart Stage (current stage only, lives and power-ups intact), Settings, Quit to Main Menu; built with the framework
8. **Improved Game Over Screen** — Restart and Go to Main Menu buttons; built with the framework
9. **Game Win Screen** — shown when one player is left standing; displays winner nickname and final score; links to leaderboard
10. **Settings Menu** — music volume, SFX volume, mute toggle, key binding display; built with the framework; accessible from main menu and pause menu
11. **Fix Player Animation** — audit all 4 direction animations, correct frame data and timing in the DOM-based renderer
12. **Power-Up Score Bonus** — award +200 score per power-up collected (currently gives no score)

### Priority 3 — New Systems

13. **Leaderboard** — store top scores in `localStorage`; entries include score, survival time, and date; display on main menu
14. **Data-driven Power-Up Registry** — define power-ups as `{ type, label, image, apply(game) }` entries so new types can be added without restructuring core logic

### Bonus / Optional Features

15. **Solo + AI Co-op Mode** — AI-controlled enemies; all human players win if AI is defeated
16. **Local Co-op** — two players on same keyboard (WASD + Arrow Keys)
17. **Extra Power-Ups** — Bomb Push (throw placed bomb), Bomb Pass (walk through bombs), Block Pass (walk through soft blocks), Detonator (manual bomb trigger), 1 Up (extra life), drop power-up on death
18. **Team Mode** — 2v2 matchmaking
19. **Ghost Mode After Death** — dead players become ghosts; touching a living player revives them; caught in explosion = permanent death

---

## Framework Usage Requirement

**All rendering and UI must use the project framework at `public/js/framework/`.**

| Export | File | Purpose |
|---|---|---|
| `h(tag, props, ...children)` | `dom.js` | Build virtual DOM nodes |
| `text(value)` | `dom.js` | Create text nodes |
| `createApp({ root, view, store, router })` | `renderer.js` | Mount a reactive app; patches DOM on store/router change |
| `createStore(initialState)` | `store.js` | Reactive state — `getState`, `setState`, `update`, `subscribe` |
| `createRouter()` | `router.js` | Client-side routing between screens |

**How to render the game:** The game state (player positions, bomb timers, block states) lives in a `createStore`. Each `requestAnimationFrame` tick calls `store.update(newState)` which triggers the framework to diff and patch only the changed DOM nodes. CSS handles visual positioning via `position: absolute` and `transform: translate`.

**Reference implementation:** `MultiplayerClient` in `main.js` already uses `createApp` + `createStore` + `h` for the nickname/lobby/chat panels. All new work follows this same pattern.

---

## Performance Requirements

- Game loop must run at **60fps** at all times
- Use `requestAnimationFrame` for every frame — never `setInterval` or `setTimeout` for game ticks
- No frame drops under normal gameplay conditions
- Use the existing `PerformanceMonitor` (`public/js/performance/PerformanceMonitor.js`) to measure and display FPS
- DOM updates must go through the framework's patch system — never directly mutate game element styles inside the RAF loop except for positional transforms
- Measure performance in both Firefox and Chrome developer tools

---

## Development Plan — Task Division (4 Members)

---

### Member 1 — DOM Game Rendering (Map & Environment)

**Scope:** Migrate the map, walls, and blocks from canvas to DOM using the framework.

**Tasks:**
- Replace the canvas element with a DOM-based game board built using `h()` and CSS grid or absolute positioning
- Render hard walls and soft blocks as DOM elements driven by game state in a `createStore`
- Implement soft block destruction animation in DOM (CSS transition or class swap)
- Render power-up items as DOM elements when blocks are destroyed
- Render the hidden door as a DOM element
- Ensure the full map is always visible (fixed viewport, no scroll)
- Wire `requestAnimationFrame` loop to `store.update()` so the framework patches only changed cells

**Files likely touched:**
- `public/js/main.js` (map rendering, `createMapLayout`, `drawCellBase`)
- New file: `public/js/game/MapRenderer.js`
- CSS: `public/css/` (game board layout, cell styles, block animations)

---

### Member 2 — DOM Player Rendering & Movement

**Scope:** Migrate player entities to DOM, fix animation, handle input and collision.

**Tasks:**
- Render each player (local and remote) as a DOM element positioned with `transform: translate`
- Fix walking animation for all 4 directions using CSS sprite sheet or frame-stepping in JS
- Implement smooth movement at 60fps via the RAF loop updating player position in the store
- Handle keyboard input for local player; apply remote player positions from WebSocket messages
- Implement collision detection against hard walls, soft blocks, and bombs (DOM-coordinate based)
- Render player death animation and respawn/invincibility state
- Display lives count and player nickname above each player element

**Files likely touched:**
- `public/js/main.js` (`updatePlayer`, `drawPlayer`, `FRAME_DATA`)
- New file: `public/js/game/PlayerRenderer.js`
- `public/js/config/GameRuntimeConfig.js` (speed, frame data)

---

### Member 3 — Bombs, Explosions, Power-Ups & WebSocket Sync

**Scope:** Migrate bombs and explosions to DOM, implement power-up score, keep multiplayer sync working.

**Tasks:**
- Render bombs as DOM elements with a CSS animation for the fuse timer
- Render explosions as DOM elements per affected cell with directional CSS classes
- Implement explosion collision: detect which players and blocks are hit using store state
- Migrate power-up items to DOM elements (bomb-up, fire-up, speed-up sprites as background images)
- Add +200 score per power-up collected (`applyPowerUp` in `main.js`)
- Build the data-driven `POWER_UP_REGISTRY` so new types plug in without core changes
- Ensure all bomb place, detonate, and pickup events are broadcast and received correctly over WebSocket
- Fix lobby timer logic in `server.js` (20s window, 10s countdown)

**Files likely touched:**
- `public/js/main.js` (`placeBomb`, `explodeBomb`, `applyPowerUp`, `checkPickups`)
- `server.js` (lobby timer, `advanceStage`, broadcast logic)
- New file: `public/js/systems/PowerUpRegistry.js`
- New file: `public/js/game/BombRenderer.js`

---

### Member 4 — Menus, Chat, Lobby & Settings

**Scope:** All UI screens built with the framework, WebSocket chat, lobby, leaderboard.

**Tasks:**
- Build the new **Main Menu** using `h` + `createApp` + `createStore`: New Journey, Continue (greyed out when no save), Settings, Leaderboard
- Build the **Settings screen**: music volume, SFX volume, mute toggle, key binding display (wired to `AudioManager` and `GAME_CONTROLS_CONFIG`)
- Rebuild the **Pause Menu** using the framework: Continue, Restart Stage, Settings, Quit to Main Menu
- Rebuild the **Game Over screen**: Restart, Go to Main Menu buttons
- Build the **Game Win screen**: winner display, final score, save to leaderboard
- Complete the **in-game chat panel** via WebSockets (already partially built in `MultiplayerClient`)
- Build the **Leaderboard screen**: top 10 scores from `localStorage`, shown on main menu
- Ensure the **nickname entry** and **lobby waiting screen** are fully framework-driven with live player counter

**Files likely touched:**
- `public/js/main.js` (menu state machine, pause/gameover/complete states)
- `public/js/main.js` → `MultiplayerClient` (chat, lobby, nickname)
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
| 1 | Migrate map + blocks from canvas to DOM | 1 | Critical |
| 2 | 60fps RAF game loop + performance monitoring | 1 | Critical |
| 3 | Migrate player rendering + fix animation | 2 | Critical |
| 4 | Migrate bombs + explosions to DOM | 3 | Critical |
| 5 | Fix lobby timer (20s window / 10s countdown) | 3 | Critical |
| 6 | Complete WebSocket chat | 4 | Critical |
| 7 | New main menu (New Journey, Continue, Settings) | 4 | High |
| 8 | Settings screen (audio, key bindings) | 4 | High |
| 9 | Improved pause menu | 4 | High |
| 10 | Game Over screen with buttons | 4 | High |
| 11 | Game Win screen | 4 | High |
| 12 | Power-up score bonus (+200) | 3 | Medium |
| 13 | Leaderboard system | 4 | Medium |
| 14 | Data-driven power-up registry | 3 | Medium |
| 15 | Solo + AI co-op mode | Any | Bonus |
| 16 | Extra power-ups (Push, Pass, Detonator, 1Up) | Any | Bonus |
| 17 | Team 2v2 mode | Any | Bonus |
| 18 | Ghost mode after death | Any | Bonus |
