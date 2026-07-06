# Audit Plan

Practical preparation guide for the Bomberman-DOM audit / presentation.

**How to use this:** each member owns one scope (matching the agreed division in `Plan.md`). Study your files, be ready to explain your topics, and rehearse the likely auditor questions. The git history is concentrated among a few very active contributors, so **some code in your scope may have been written collaboratively or by another member — study it anyway; in the audit you are expected to explain your whole area, not only the lines you personally typed.** Authorship is noted honestly below.

**Repo-wide facts every member must know (auditors will spot-check anyone):**
- Rendering is **100% DOM** — `<div>` / `<img>` elements, no `<canvas>`, no WebGL (grep proves it).
- The UI is built on **our own framework** in `public/js/framework/` (no React/Vue) — `createElement`, `text`, `createApp`, `createStore`, `createRouter`, `bindEvent`. The node builder was renamed from `h` to `createElement` for clarity.
- The framework's **event system does not use `addEventListener`** — handlers are bound via native `on*` element properties in `events.js` (mini-framework requirement).
- One `requestAnimationFrame` loop (`app/gameLoop.js` → `loop()` → `update()` → `render()`); never `setInterval`/`setTimeout` for the game tick. `main.js` is the entry point: `startBomberGame()` builds the game and performance monitor and starts them.
- Multiplayer is **2–4 players** over WebSockets (`server.js`), lobby wait **20s** + countdown **10s**.

---

## Current Status

**Completed:** all core requirements (DOM rendering, own framework, 60fps loop, 2–4 player lobby with 20s/10s counters, chat, lives, the three power-ups, corner spawns, seeded shared maps) plus the bonuses: solo mode with 5 stages, co-op team and 2v2 lobby flows, save/continue, settings with persistence (volume, mute, performance overlay toggle), leaderboard, pause/game-over/win screens, Escape navigation everywhere, responsive layout (fluid lobby card, viewport-scaled chat column so the board always keeps the majority of the space, HUD bar centered above the play area), and a store-driven power-up HUD bar.

**Remaining (optional bonuses only):** extra power-up types (push/pass/detonator/1-up), power-up drop on death, team-level win conditions for 2v2, ghost mode.

**Recent architecture decisions:**
- `main.js` was split into `app/` modules (game class core, loop, lifecycle, viewport, map factory) composed with `applyMixin` — same shared `this`, smaller files.
- The framework's `h` helper is now `createElement`; every call site was updated and no `h` references remain.
- The HUD power-up bar moved from raw `innerHTML` writes to a framework component (`ui/PowerUpBar.js`) driven by a `createStore`.
- The chat sidebar width is a CSS variable `--chat-col: clamp(180px, 24vw, 320px)` shared by the grid, the container width and the HUD bar so they stay aligned at every window size.

---

## Member 1 — Rendering Performance & Map Layer

### Commits
*(Primary author: Sayed Adnan Kadhem — `sayedkadhem`. This is the rendering-engine flagship work.)*
1. `0cb0f3d` init bomberman v001 — design the game
2. `def1a40` phase-one: remove phaser, manual game, requestAnimationFrame + event loop
3. `db41c8d` / PR #8 — "Rebuilds All DOM Nodes Every Frame" (baseline before optimisation)
4. `fc7d319` / PR #9 — extend rebuild to cover the dynamic layer
5. `c76a3ad` / PR #10 — cache rebuild on the same stage when a life is lost
6. `32073bb` / PR #11 — soft-block destruction as a store-driven fade animation
7. `d8b00dc` / PR #12 — performance update
8. `fe775b3` / PR #13 — make the game responsive (viewport fit, no scroll)

### Files to Study
1. `public/js/render/GameRenderer.js` (the render loop: `render`, `beginRender`, `commitRender`, `renderGame`, `ensureStaticLayer`, `ensureMapDynamicLayer`, `invalidateStaticLayer`, `invalidateMapDynamicLayer`, `drawCellBase`, `drawSoftWalls`)
2. `public/js/game/EffectsState.js` (soft-wall destruction state + fade, `scheduleRafAction` / `runScheduledActions`)
3. `public/js/app/VanillaBombermanGame.js` (constructor render setup: `staticLayerNode` / `mapDynamicLayerNode`), `app/gameLoop.js` (`loop`), `app/viewport.js` (`requestViewportFit`, `fitSurfaceToViewport`), `app/mapFactory.js` (`createMapLayout`)
4. `public/js/performance/PerformanceMonitor.js` (FPS / frame-time HUD, F3 toggle)
5. `public/styles/global.css` (static/dynamic layer classes, board sizing)
6. `public/js/framework/renderer.js` (how `patch()` diffs so only changed nodes touch the DOM)

### Topics to Explain During the Audit
1. **Main responsibility:** keeping a DOM-rendered game at 60fps by not rebuilding the whole board every frame.
2. **Implementation details:** the **static layer** (hard walls / floor) is built once and cached; the **map-dynamic layer** (soft walls, door, power-ups) rebuilds only when invalidated; a separate **dynamic layer** (players, bombs, explosions) is diffed each frame. `renderStore.update()` triggers the framework diff, which patches only changed nodes.
3. **Architecture decisions:** trade off virtual-node creation cost vs. diff cost — static elements skip node creation entirely; `invalidate*` flags rebuild a layer only on real state changes (stage start, wall destroyed).
4. **Likely auditor questions:** "Is it 60fps? Prove it." (F3 HUD / DevTools Performance) · "What causes frame drops in DOM games and how did you avoid them?" (layer split + diff) · "Show me there's no canvas." · "Is `requestAnimationFrame` used, never `setInterval`?"
5. **Edge cases:** losing a life re-inits the same stage without a full static rebuild (PR #10); the board must stay fully visible with no scroll at any window size (responsive fit).

### Code References
1. `GameRenderer.render()` — the state switch + `beginRender`/`commitRender` bracket.
2. `GameRenderer.ensureStaticLayer()` / `invalidateStaticLayer()` — the caching heart of the optimisation.
3. `EffectsState.processSoftWallDestructions()` — store-driven fade animation.
4. `main.js` `fitSurfaceToViewport()` — responsive scaling.
5. `PerformanceMonitor` — the live proof of 60fps.

---

## Member 2 — Player Rendering, Animation, Movement & Remote Sync

### Commits
*(Primary author: Sayed Adnan Kadhem — `sayedkadhem`; early sprite fix by Ali Alsaffar; balance fix by Sayed Ali Sharaf. If you present this area and have few commits here, master these before the audit.)*
1. `7384f2b` fix: correct player sprite frame width for walking animation *(Ali Alsaffar)*
2. `eaa04c8` display lives count and player nickname above each player
3. `0fd5782` render player death animation and invincibility flicker
4. `07d59c5` remote player positions applied smoothly at 60fps
5. `7703158` / PR #14 — adjust on config (frame data / speed)
6. `8f76128` / PR #15 — adjust frame count and timing
7. `f2f422d` fix lives and power between stages + sync bomb speed *(Sayed Ali Sharaf)*

### Files to Study
1. `public/js/game/EntitySystem.js` (`updatePlayer`, `moveCircle`, `circleCollides`, `updateEnemies`, `moveEnemyTowardTarget`)
2. `public/js/game/MultiplayerSync.js` (`createRemotePlayersFromLobby`, `updateRemotePlayer`, `updateRemotePlayerSmoothing`, `sendMultiplayerPlayerState`)
3. `public/js/render/GameRenderer.js` (`drawPlayer`, `drawPlayerEntity`, `drawPlayerDeath`, `drawRemotePlayers`, `drawNameTag`, `drawSpriteFrame`, `getSpriteFrameCount`)
4. `public/js/config/constants.js` (`FRAME_DATA`, `PLAYER_DEATH_ANIMATION_MS`, `PLAYER_WALK_FRAME_MS`, `REMOTE_PLAYER_SMOOTHING`, `REMOTE_PLAYER_SNAP_DISTANCE_TILES`)
5. `public/js/config/GameRuntimeConfig.js` (`playerSpeed`, `speedIncrement`)

### Topics to Explain During the Audit
1. **Main responsibility:** correct, smooth player rendering — walking animation in all 4 directions, death/invincibility states, and smoothing remote players received over the network.
2. **Implementation details:** sprite-sheet frame slicing via `FRAME_DATA` and `drawSpriteFrame`; movement is `speed × dt` (frame-rate independent) with **circle-vs-grid collision** (`circleCollides`); remote players are **lerped** toward their latest received position and **snapped** if too far (`REMOTE_PLAYER_SNAP_DISTANCE_TILES`).
3. **Architecture decisions:** local player is simulated instantly for responsiveness; remote players trade strict accuracy for smoothness (interpolation) so movement looks fluid at 60fps despite network jitter.
4. **Likely auditor questions:** "Why circle collision instead of box?" · "How is movement frame-rate independent?" (`× dt`) · "How do you keep other players smooth over the network?" (smoothing/snap) · "How does invincibility after respawn work?" (`invincibleMs` flicker).
5. **Edge cases:** invincibility window blocks death right after (re)spawn; a remote player that jumps too far is snapped rather than slid; the idle frame must show when stationary.

### Code References
1. `EntitySystem.updatePlayer()` + `circleCollides()` — movement + collision.
2. `MultiplayerSync.updateRemotePlayerSmoothing()` — the lerp/snap logic.
3. `GameRenderer.drawSpriteFrame()` + `FRAME_DATA` — animation frame slicing.
4. `GameRenderer.drawNameTag()` — lives + nickname above each player.

---

## Member 3 — Bombs, Explosions, Power-Ups, Score & Server

### Commits
*(Bomb/explosion/power-up/server work primarily by Sayed Adnan Kadhem — `sayedkadhem`; scoreboard and the module split by Sayed Ali Sharaf — `saysharaf`.)*
1. `ee95935` enable the power-up functionality
2. `9d943f1` / `8170a1b` multiplayer bomb, movement & player fixes
3. `f75db01` co-op battle develop
4. `4e5c471` / PR #16 — bomb fuse
5. `d87902f` / PR #17 — visual styling out of `drawExplosion` (directional CSS classes)
6. `056844b` / PR #18 — +200 score in `applyPowerUp`
7. `b87a0d4` / PR #19 — data-driven `POWER_UP_REGISTRY` migration
8. `217be0d` / PR #20 — explosion sync across clients
9. `962515c` fix: bomb damage applied to wrong player in multiplayer
10. `e47bbb6` fix: power-up card only visible to one player after explosion
11. `bd6dafe` fix: waiting-room countdown when the room becomes full · `403be96` waiting time starts from the second player
12. `2a95b40` / `d14a7b8` / PR #7 — scoreboard + "fix scores to 200" *(Sayed Ali Sharaf)*
13. `d2ac270` / PR #21 — "Splitting logic" module refactor (main.js → mixins) *(merged by Sayed Ali Sharaf)*

### Files to Study
1. `public/js/game/BombSystem.js` (`placeBomb`, `getOwnBombCount`, `isOwnBomb`, `updateBombs`, `explodeBomb`, `getExplosionCells`, `addSyncedBomb`)
2. `public/js/game/PlayerState.js` (`checkPickups`, `maybeDropPowerUp`, `applyPowerUp`)
3. `public/js/config/GameRuntimeConfig.js` (`POWER_UP_REGISTRY` — the `{ type, label, image, apply(game) }` entries)
4. `public/js/game/EffectsState.js` (bomb fuse CSS classes: warning/critical ratios)
5. `public/js/render/GameRenderer.js` (`drawBomb`, `drawExplosion`, `drawSprite`, `drawHud` / scoreboard)
6. `server.js` (`handleWebSocketUpgrade`, `handleClientMessage`, `joinLobby`, `evaluateLobby`, `startMatch`, `broadcast`, the `config` timers)
7. `public/js/game/MultiplayerSync.js` (bomb / enemy / power-up broadcast + apply)

### Topics to Explain During the Audit
1. **Main responsibility:** the bomb→explosion→power-up loop, the score system, and the authoritative server (lobby, timers, message relay).
2. **Implementation details:** a bomb is a cell with a fuse; `explodeBomb` computes `getExplosionCells` (rays out `flameLength`, stopped by hard walls), destroys soft walls, can chain-detonate, and drops a power-up 35% of the time; power-ups are a **data-driven registry** so adding one needs no core changes; +200 score per pickup. The **server does the WebSocket handshake by hand** (no `ws` library) and owns the 20s/10s lobby timing.
3. **Architecture decisions:** power-up **registry pattern** over a switch; seeded RNG so all clients build the same map from one seed; server-authoritative lobby but client-simulated + relayed match state.
4. **Likely auditor questions:** "Walk the lobby timer: 20s wait, 10s countdown, immediate at 4." · "Do you use a WebSocket library?" (no — hand-rolled handshake + frame parsing) · "What stops an explosion ray?" (hard wall) · "How are power-ups extensible?" (registry) · "How is the map identical for everyone?" (seed).
5. **Common mistakes to avoid saying:** don't claim the server validates movement/bombs — it mostly relays; be precise that lobby timing is authoritative but in-match is client-simulated.
6. **Edge cases:** chain reactions (filter `this.bombs` into a copy before iterating — `explodeBomb` mutates it); dropping below `minPlayers` resets the countdown; bomb damage must hit the right player id in multiplayer (fixed in `962515c`).

### Code References
1. `BombSystem.explodeBomb()` + `getExplosionCells()` — detonation geometry.
2. `PlayerState.applyPowerUp()` + `POWER_UP_REGISTRY` — the registry pattern + +200 score.
3. `server.js` `evaluateLobby()` / `startMatch()` — the 20s/10s timing (`waitMs`, `countdownMs`).
4. `server.js` `handleWebSocketUpgrade()` — proof no WebSocket library is used.

---

## Member 4 — Menus, UI, Settings, Leaderboard, Chat & Framework Integration

### Commits
*(Author: Ali Alsaffar — committed as `Ali Alsaffar` / `alialsaffarcodexals` / `Ali Hussain Alsaffar`.)*
1. `3fdd7f9` docs: development plan (4-member task division); `cae52f8` / `3b9e1c6` / `81e1ca2` Plan.md; `ee382b0` project-req.md
2. `b9792d0` feat: integrate music and sound effects
3. `a2ecd07` / PR #1 — main menu as a standalone `createApp` component (member 4 task 1); `88cf0fb`; `1ef49b9` destroy-overlay fix
4. `5e5513f` / PR #2 — wire Space to manually detonate bombs
5. `6a062c9` / PR #3 — SettingsUI (volume, mute, key bindings)
6. `c104f12` / PR #4 — PauseMenuUI (continue / restart stage / settings / quit)
7. `e2235ce` / PR #5 — fix Save & Continue (restore stage/score/map/timer)
8. `c378de3` / PR #6 — GameOverUI (score + Restart / Main Menu)
9. `bf9a860` game win screen · `c7d5898` leaderboard screen · `fa8b2fe` chat panel polish · `092e545` lobby edge cases
10. `25bfd5d` / PR #23 — persist player settings across sessions
11. `3e489d0` / PR #24 — fix main-menu music autoplay + add `C` continue shortcut
12. `0cd3add` / PR #25 — replace framework event system with on-property binding (no `addEventListener`)
13. `b293d98` / PR #27 — chat panel overflow fix, responsive multiplayer UI, Escape navigation, HUD bar centering, performance overlay toggle, comment cleanup
14. current branch — lobby card containment, viewport-scaled chat column, power-up bar as a framework component, `h` → `createElement` rename, docs refresh

### Files to Study
1. `public/js/ui/MainMenuUI.js`, `SettingsUI.js`, `PauseMenuUI.js`, `GameOverUI.js`, `GameWinUI.js`, `LeaderboardUI.js`, `PowerUpBar.js` (each a standalone `createApp` + `createStore` component)
2. `public/js/net/MultiplayerClient.js` (nickname entry, lobby, chat rendering + polish, disconnect handling)
3. `public/js/config/SettingsStore.js` + `public/js/audio/AudioManager.js` (persistent settings wired to audio)
4. `public/js/framework/events.js`, `renderer.js`, `index.js` (the on-property event system + integration)
5. `public/js/ui/screenFactories.js` (`_createMainMenu` / `_createSettingsUI` / … factories), `public/js/systems/saveSystem.js` (`loadSavedGame`), `public/js/app/gameLoop.js` (menu/settings/leaderboard state handling) and `public/js/game/FlowControl.js` (`handleMenuInput`, Escape navigation, pause flow)

### Topics to Explain During the Audit
1. **Main responsibility:** every menu/overlay as a standalone framework component (mounts/unmounts as DOM, zero cost during gameplay), the settings/leaderboard/chat systems, and the framework's event-system integration.
2. **Implementation details:** each overlay owns its own `createApp` + `createStore` and lazy-mounts from the render loop on a state change; settings persist to `localStorage` (`bombermanSettings`) and are applied at startup (`applyStoredAudioSettings`); the leaderboard reads what the win screen writes (`bombermanLeaderboard`, top 10); chat adds per-author colours + timestamps + auto-scroll; the framework now binds events via native `on*` properties (`bindEvent`), **not `addEventListener`**.
3. **Architecture decisions:** overlays as independent components (the fix for "menus rebuilt every frame"); a shared `SettingsStore` so new settings plug in; keep per-instance `createStore` (the game needs many stores) rather than a global singleton; generalise the event API so it supports `pointerdown`/`submit`/`input`, not a fixed map.
4. **Likely auditor questions:** "Did you build your own framework? Show it doesn't use `addEventListener`." · "How does a component re-render?" (`store.setState` → subscribers → `patch` diff) · "Menus aren't drawn in the game loop — prove it." · "How does the `C` shortcut reuse the Continue logic?" (`triggerButton('continue')`) · "Why did the menu music not play on launch?" (autoplay policy → resume on first gesture).
5. **Edge cases:** Continue is disabled when no save exists; unexpected lobby disconnect returns to menu after 2s (`intentionalClose` flag); empty/whitespace nickname is rejected; the `start` handler guards an empty player list; autoplay-blocked music resumes on the first user gesture without duplicating.

### Code References
1. `framework/events.js` `bindEvent` / `unbindEvent` — on-property binding (the mini-framework "no addEventListener" requirement).
2. `main.js` `_createMainMenu()` and the `render()` lazy-mount blocks — the component pattern.
3. `config/SettingsStore.js` `applyStoredAudioSettings()` + `main.js start()` — persistence applied at launch.
4. `ui/GameWinUI.js` + `ui/LeaderboardUI.js` — the shared `bombermanLeaderboard` data contract.
5. `net/MultiplayerClient.js` `handleUnexpectedDisconnect()` / `handleNicknameSubmit()` — lobby edge cases.

---

## Quick Audit-Day Checklist (all members)
- [ ] Server running (`node server.js`) and the game open in 2–4 windows before the auditor arrives.
- [ ] F3 performance HUD toggled on to show 60fps.
- [ ] Be ready to `grep` for `canvas` (none) and `addEventListener` inside `public/js/framework/` (only the router's `hashchange`).
- [ ] Each member can point to their files above and explain them without reading the code live.
