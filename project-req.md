# Project Requirements Audit

---

## What Is Fulfilled

1. **Framework only — no canvas, no WebGL** — the entire game is rendered using the project's own framework (`h`, `createApp`, `createStore` from `public/js/framework/`). A grep across all JS, HTML, and CSS files confirms zero canvas or WebGL usage anywhere in the project.

2. **Nickname entry page** — when a player opens the game and joins multiplayer or co-op, they are presented with a nickname input screen rendered by `MultiplayerClient` before being allowed into the lobby.

3. **Waiting page with live player counter** — after entering a nickname the player is taken to a lobby screen that shows the current player count, updating in real time as others join via WebSocket.

4. **In-lobby chat accessible before the game starts** — the chat panel is available on the waiting page and players can message each other immediately after entering a nickname.

5. **Real-time chat using WebSockets** — chat messages are sent and received via the WebSocket connection in `MultiplayerClient`; confirmed working and tested.

6. **Player counter increments when a new user joins** — the server broadcasts a `lobby` message to all connected clients on every join, which updates the player list and count in the UI.

7. **20-second wait window + 10-second countdown** — `server.js` has `waitMs: 20000` and `countdownMs: 10000`. The countdown starts when `count >= maxPlayers` (4 players) OR when the 20-second wait has expired and at least `minPlayers` (2) are present.

8. **4 players trigger the 10-second countdown immediately** — the condition `count >= config.maxPlayers` fires as soon as the 4th player joins, starting the 10-second countdown without waiting for the 20-second window.

9. **2–4 players supported** — `minPlayers: 2`, `maxPlayers: 4` in server config; the game starts with as few as 2 players after the wait window.

10. **Players start in the 4 corners** — `multiplayerStartCells` in `GameRuntimeConfig.js` places players at corners `(col:1,row:1)`, `(col:23,row:11)`, `(col:23,row:1)`, `(col:1,row:11)`.

11. **Safe starting area around each spawn** — `isSafeStartCell()` in `main.js` excludes all cells within Manhattan distance 2 of any active spawn point from block and enemy placement, giving each player room to dodge their first bomb.

12. **Each player has 3 lives** — `startingLives: 3` in `GameRuntimeConfig.js`; `killPlayer()` decrements lives and triggers game over or spectator mode when lives reach 0.

13. **Player is out after losing all 3 lives** — when `lives <= 0` in multiplayer the player transitions to `state: 'spectating'` and can no longer place bombs or move; `sendPlayerOut()` notifies the server and other clients.

14. **Bomb placement and explosion work** — players can place bombs with `X`, explosions fire after a 2-second fuse in 4 directions up to the current `flameLength`, chain reactions are supported.

15. **Other players lose a life when caught in an explosion** — multiplayer explosion cells are broadcast via WebSocket; each client checks if their local player is hit and calls `killPlayer()`.

16. **Destroyable blocks disappear when bombed** — soft walls are tracked in a `Set`; when an explosion cell matches a soft wall key the block is removed from the set and the DOM node disappears on the next frame.

17. **3 power-up types implemented** — Bomb Up (increases `maxBombs`), Fire Up (increases `flameLength`), Speed Up (increases `player.speed` by 20 px/s); each drops randomly (35% chance) when a block is destroyed.

18. **Power-ups appear in place of destroyed blocks** — `maybeDropPowerUp()` is called per destroyed block; the power-up is added to `powerUps` array and rendered as a DOM image element on the board.

19. **Full map always visible** — the game surface is a fixed-size `div` (`1024×580 px`); no scroll, no panning; all 25×13 tiles fit on screen at once.

20. **requestAnimationFrame used for the game loop** — `loop(time)` at `main.js:741` calls `requestAnimationFrame((nextTime) => this.loop(nextTime))` every frame; no `setInterval` or `setTimeout` drives the game tick.

21. **Co-op mode (Team and 2v2) flows** — selectable from the Co-op menu; routes through the same WebSocket server with separate mode configs; confirmed working and tested.

---

## What Is Missing or Incomplete

1. **No guaranteed 60fps — not measured or enforced** — there is no frame timing check, no delta-time cap, and no mechanism to detect or recover from frame drops. The `PerformanceMonitor` file exists but is not wired into the game loop. The audit requires the game to demonstrably run at 60fps with no drops.

2. **Paint and layer usage not optimized** — the CSS has no `will-change`, `translateZ`, or `translate3d` hints to promote game elements to their own compositor layers. The audit checks that paint is used as little as possible and that layers are promoted properly. Currently every frame the framework re-patches a large flat node list, causing full-area repaints.

3. **All DOM nodes rebuilt every frame** — `beginRender()` clears `renderNodes` and every `drawXxx()` call recreates virtual nodes for every tile, player, bomb, and explosion each tick — including static elements like hard walls that never change. This is unnecessary CPU work and increases repaint surface area.

4. **Main menu is not a standalone framework component** — the main menu, co-op menu, pause menu, game over screen, and win screen are all rendered through the game's `renderNodes` pipeline every frame, not as independent `createApp` components. This means they repaint on every RAF tick even when nothing has changed.

5. **Pause menu is incomplete** — currently only has Continue and Restart (full game restart). Missing buttons: Restart Stage, Settings, Quit to Main Menu.

6. **Game Over screen has no buttons** — shows only the text "Press Enter" with no Restart or Go to Main Menu clickable elements.

7. **No Settings menu** — there is no screen to control music volume, SFX volume, mute/unmute, or key bindings.

8. **Save system broken** — pressing `S` saves to `localStorage` but there is no way to load it back; no Continue option exists in the main menu.

9. **No Game Win screen** — after all stages clear or the last player wins, the game plays a sound but shows no proper screen with the winner's name, final score, or navigation options.

10. **No Leaderboard** — no high score tracking or display.

11. **Player animation misaligned** — walking frames for one or more directions are incorrectly sized or timed; `FRAME_DATA.player.width` is 15 px but the original value was 16 px, and the full animation across all 4 directions has not been fully verified.

12. **Power-up pickup gives no score** — collecting a power-up only applies the stat boost; the spec and report require +200 score per pickup.

13. **Bonus: No Solo + AI Co-op mode** — there is no AI opponent; the bonus mode where AI enemies fight human players is not implemented.

14. **Bonus: No extra power-ups** — Bomb Push, Bomb Pass, Block Pass, Detonator, and 1 Up are not implemented.

15. **Bonus: No power-up drop on death** — when a player dies they do not drop one of their collected power-ups or a random one.

16. **Bonus: Team mode (2v2) not fully implemented at gameplay level** — the 2v2 lobby flow exists and connects correctly, but there is no team-based win condition, shared lives, or team scoring at the gameplay level.

17. **Bonus: No ghost mode after death** — dead players cannot reappear as ghosts, touch living players to revive, or be permanently killed by an explosion as a ghost.
