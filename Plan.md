# Bomberman-DOM Development Plan

---

## Current Game Idea

A single-player browser-based Bomberman game rendered on an HTML5 canvas. The player navigates a grid-based map, places bombs to destroy soft walls and enemies, collects power-ups revealed by destroyed walls, and must find a hidden door after eliminating all enemies to advance to the next stage.

The game consists of **5 stages** with increasing difficulty:
- Each stage adds one more enemy (4 → 8)
- Enemy speed increases by 6 px/s per stage, plus 2 px/s per additional enemy
- Soft wall density increases by 3 walls per stage (45 → 57)

The player starts with **3 lives**. Losing all lives triggers Game Over. Clearing all 5 stages triggers a win state.

**Score** is awarded as `timeLeft × 10` on each stage clear.

**Power-ups** (Bomb Up, Fire Up, Speed Up) drop randomly (35% chance) from destroyed walls and persist across stages.

**Tech stack:** Vanilla JS ES modules, HTML5 Canvas for gameplay, a custom in-project reactive framework (`public/js/framework/`) for DOM-based UI overlays (menus, lobby, chat). No external UI libraries.

---

## Current Issues

### 1. Save System Is Broken
Pressing `S` during gameplay saves progress (stage, score, lives, power-ups, map layout) to `localStorage`, but there is no way to load it back. The main menu has no "Continue" option, and selecting "SOLO" immediately wipes the save and starts a fresh game.

### 2. Main Menu Structure Is Wrong
The current main menu shows **SOLO**, **MULTIPLAYER**, and **CO-OP**. Per the project spec, Multiplayer and Co-op must be removed. The menu should be replaced with **New Journey**, **Continue**, and **Settings**.

### 3. Player Sprite Animation Is Incorrect
The player walking animation is not displaying correctly. The frame width was previously corrected from 16 to 15 px, but the overall animation alignment still needs review and testing across all four movement directions.

### 4. Pause Menu Is Incomplete
The current pause menu only offers **CONTINUE** and **RESTART** (which restarts the whole game, not just the current stage). It is missing: Restart Stage, Settings, and Quit to Main Menu.

### 5. Game Over Screen Has No Buttons
When all lives are lost, the screen shows "Press Enter" only. There are no explicit buttons for Restart or Go to Main Menu.

### 6. No Settings Menu
There is no settings screen. Audio volume (music, SFX), mute/unmute, and key bindings cannot be adjusted in-game.

### 7. No Game Win Screen
After clearing all 5 stages the game transitions to a `complete` state and plays bonus music, but there is no proper win screen showing the final score or offering navigation options.

### 8. No Leaderboard
There is no system to record or display high scores.

### 9. Power-Up Pickup Gives No Score
Collecting a power-up currently only improves stats. The spec requires +200 score (and +200 XP if an XP system is added) per pickup.

---

## Features to Add

### Priority 1 — Core Fixes (Blocking)
1. **Redesign Main Menu** — New Journey / Continue / Settings using the framework (`h`, `createApp`, `createStore`)
2. **Fix Save System** — wire Continue to load saved state; wire New Journey to reset and delete any existing save
3. **Fix Player Animation** — audit all 4 direction animations, correct frame data and timing

### Priority 2 — UI/UX Improvements
4. **Improved Pause Menu** — Continue, Restart Stage (current stage only, no life loss), Settings (opens settings overlay), Quit to Main Menu
5. **Improved Game Over Screen** — explicit Restart and Go to Main Menu buttons built with the framework
6. **Game Win Screen** — displayed after clearing Stage 5; shows final score; links to leaderboard save

### Priority 3 — New Systems
7. **Settings Menu** — music volume slider, SFX volume slider, mute toggle, key binding display (read from `GAME_CONTROLS_CONFIG`); built with the framework
8. **Leaderboard** — store top scores in `localStorage`; display on main menu or as a dedicated screen; entries include score, stages completed, and completion time
9. **Power-Up Score Bonus** — award +200 score per power-up collected

### Future / Optional Features
10. **Local Co-op Mode** — two players on the same keyboard (WASD + Arrow Keys); requires second player entity, split controls, shared map
11. **New Power-Ups** — Flame Pass (immunity to own explosions), Wall Pass (move through soft walls), Remote Control Bomb (manual detonation replaces fuse timer), Speed Fire (reduced bomb fuse time); design the power-up system to be data-driven so new types can be added without structural changes

---

## Framework Usage Requirement

All menu screens, overlays, and UI panels **must** be built using the project's own framework located at `public/js/framework/`:

| Export | File | Purpose |
|---|---|---|
| `h(tag, props, ...children)` | `dom.js` | Build virtual DOM nodes |
| `text(value)` | `dom.js` | Create text nodes |
| `createApp({ root, view, store, router })` | `renderer.js` | Mount a reactive app into a DOM element; patches on store/router change |
| `createStore(initialState)` | `store.js` | Reactive state store with `getState`, `setState`, `update`, `subscribe` |
| `createRouter()` | `router.js` | Client-side routing (use for navigating between menu screens) |

**Pattern to follow:** `MultiplayerClient` in `main.js` is the existing reference implementation — it uses `createApp`, `createStore`, and `h` to render the nickname panel, lobby panel, and chat overlay as HTML on top of the canvas. All new UI work must follow the same pattern.

---

## Development Plan — Task Division (4 Members)

---

### Member 1 — Menu System & Settings

**Scope:** All menu screens and the settings system.

**Tasks:**
- Remove Multiplayer and Co-op from the main menu
- Build the new main menu (New Journey, Continue, Settings) using `h` + `createApp` + `createStore`
  - Continue button must be disabled/greyed out when no save exists in `localStorage`
- Build the Settings screen:
  - Music volume control (wire to `AudioManager`)
  - SFX volume control (wire to `AudioManager`)
  - Mute / Unmute toggle
  - Key binding display (read-only display of `GAME_CONTROLS_CONFIG` values; editable key bindings are a stretch goal)
- Integrate Settings as an overlay accessible from the main menu and from the pause menu
- All panels built as HTML overlays using the framework, styled to match the existing multiplayer UI style

**Files likely touched:**
- `public/js/main.js` (menu state machine, `getMainMenuButtons`, `activateMenuSelection`)
- `public/js/config/GameRuntimeConfig.js` (possibly add audio defaults)
- New file: `public/js/ui/MainMenuUI.js`
- New file: `public/js/ui/SettingsUI.js`

---

### Member 2 — Save System & Game Flow

**Scope:** Save/load, New Journey, Continue, Game Over screen, Game Win screen.

**Tasks:**
- Fix `saveGame()` so it is called automatically on stage clear and on pause (not just on `S` key press); keep manual save as well
- Implement `loadGame()` — restore `stageIndex`, `score`, `lives`, `powerState`, `mapLayout` from `localStorage` and resume play at the saved stage
- Wire **New Journey** to `startNewGame()` (clear save, start Stage 1)
- Wire **Continue** to `loadGame()` (restore save, skip to saved stage)
- Rebuild the **Game Over screen** using the framework:
  - Show final score
  - Buttons: Restart (new game), Go to Main Menu
- Build the **Game Win screen** using the framework:
  - Show final score and stages cleared
  - Trigger leaderboard save (coordinate with Member 4)
  - Buttons: Play Again, Go to Main Menu

**Files likely touched:**
- `public/js/main.js` (`saveGame`, new `loadGame`, `startNewGame`, `startSoloGame`, game over / complete state rendering)
- New file: `public/js/ui/GameOverUI.js`
- New file: `public/js/ui/GameWinUI.js`

---

### Member 3 — Player, Animation & Power-Up Score

**Scope:** Player sprite, movement animation correctness, power-up score bonus.

**Tasks:**
- Audit the player walking sprite sheet — verify correct frame width (15 px), height (16 px), number of frames per direction, and frame timing
- Test all 4 movement directions (up, down, left, right); fix any misaligned or skipped frames
- Verify idle frame renders correctly when the player is stationary
- Add **+200 score per power-up collected** inside `applyPowerUp()` in `main.js`
- (Stretch) Design a visible pickup effect or floating score text when a power-up is collected
- Review `playerSpeed` base value (150 px/s) and Speed Up increment (20 px/s) for game feel; adjust if needed
- Document the `FRAME_DATA` structure so future sprite additions follow the same convention

**Files likely touched:**
- `public/js/main.js` (`applyPowerUp`, player sprite drawing, `FRAME_DATA`)
- `public/js/config/GameRuntimeConfig.js` (player speed tuning)
- Player sprite assets if re-slicing is needed

---

### Member 4 — Leaderboard, Pause Menu & Future Power-Up Architecture

**Scope:** Leaderboard system, improved pause menu, and extensible power-up system design.

**Tasks:**
- Build the **Leaderboard** system:
  - Store top 10 scores in `localStorage` under a dedicated key
  - Each entry: `{ score, stagesCleared, completionTimeSeconds, date }`
  - Expose a `saveHighScore(entry)` function for Member 2 to call on game win
  - Build a Leaderboard screen using the framework (accessible from main menu)
- Rebuild the **Pause Menu** using the framework:
  - Continue (resume game)
  - Restart Stage (restart current stage, keep lives and power-ups intact, reset timer)
  - Settings (open settings overlay — coordinate with Member 1)
  - Quit to Main Menu (return to menu without saving progress beyond last auto-save)
- Refactor the power-up system to be **data-driven**:
  - Define power-ups as entries in a `POWER_UP_REGISTRY` object with `{ type, label, image, apply(game) }` shape
  - Existing power-ups (bomb, flame, speed) migrate to this registry
  - New types (Flame Pass, Wall Pass, Remote Control Bomb, Speed Fire) can be added as registry entries without changing core logic
  - Stub out Flame Pass and Wall Pass with placeholder `apply()` functions

**Files likely touched:**
- `public/js/main.js` (`pauseGame`, `getPauseButtons`, `handlePauseInput`, `applyPowerUp`, `POWER_UP_TYPES`)
- New file: `public/js/ui/PauseMenuUI.js`
- New file: `public/js/ui/LeaderboardUI.js`
- New file: `public/js/systems/PowerUpRegistry.js`

---

## Summary Table

| # | Feature / Fix | Member | Priority |
|---|---|---|---|
| 1 | New main menu (New Journey, Continue, Settings) | 1 | High |
| 2 | Settings screen (audio, key bindings) | 1 | High |
| 3 | Fix save system + load game | 2 | High |
| 4 | Game Over screen with buttons | 2 | High |
| 5 | Game Win screen with final score | 2 | High |
| 6 | Fix player animation | 3 | High |
| 7 | +200 score per power-up pickup | 3 | Medium |
| 8 | Improved pause menu | 4 | Medium |
| 9 | Leaderboard system | 4 | Medium |
| 10 | Data-driven power-up registry | 4 | Medium |
| 11 | Local co-op mode | Any | Low / Future |
| 12 | New power-ups (Flame Pass, Wall Pass, etc.) | 4 (stub) | Low / Future |
