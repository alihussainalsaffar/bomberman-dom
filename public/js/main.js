import {
  GAME_CONTROLS_CONFIG,
  GAME_RUNTIME_CONFIG,
  PERFORMANCE_MONITOR_CONFIG
} from './config/GameRuntimeConfig.js';
import {
  IMAGE_SOURCES,
  PLAYER_SUIT_COLORS,
  SAVE_KEY,
  STAGES
} from './config/constants.js';
import { applyStoredAudioSettings } from './config/SettingsStore.js';
import { createApp, createStore, h } from './framework/index.js';
import { PerformanceMonitor } from './performance/PerformanceMonitor.js';
import { createMainMenuUI } from './ui/MainMenuUI.js';
import { createSettingsUI } from './ui/SettingsUI.js';
import { createPauseMenuUI } from './ui/PauseMenuUI.js';
import { createGameOverUI } from './ui/GameOverUI.js';
import { createGameWinUI } from './ui/GameWinUI.js';
import { createLeaderboardUI } from './ui/LeaderboardUI.js';
import { InputController } from './input/InputController.js';
import { MultiplayerClient } from './net/MultiplayerClient.js';
import { AudioManager } from './audio/AudioManager.js';
import {
  createSeededRandom,
  loadImages,
  shuffle
} from './utils/helpers.js';
import { applyMixin } from './utils/mixin.js';
import { GameRenderer } from './render/GameRenderer.js';
import { BombSystem } from './game/BombSystem.js';
import { MultiplayerSync } from './game/MultiplayerSync.js';
import { FlowControl } from './game/FlowControl.js';
import { EffectsState } from './game/EffectsState.js';
import { EntitySystem } from './game/EntitySystem.js';
import { PlayerState } from './game/PlayerState.js';
import { GridUtils } from './game/GridUtils.js';

export class VanillaBombermanGame {
    constructor(config) {
        this.config = config;
        this.tileSize = config.tileSize;
        this.assets = {};
        this.input = new InputController(GAME_CONTROLS_CONFIG);
        this.surface = document.createElement('div');
        this.surface.className = 'game-surface';
        this.surface.style.width = `${config.width}px`;
        this.surface.style.height = `${config.height}px`;
        this.surface.tabIndex = 0;
        this.surface.setAttribute('aria-label', 'Bomberman DOM game');
        this.container = document.getElementById(config.parent);
        this.container.textContent = '';
        this.container.appendChild(this.surface);
        this.renderNodes = [];
        this.committedRenderNodes = [];
        this.emptyStaticLayerNode = h('div', {
            className: 'game-static-layer',
            'aria-hidden': 'true'
        });
        this.emptyMapDynamicLayerNode = h('div', {
            className: 'game-map-dynamic-layer',
            'aria-hidden': 'true'
        });
        this.staticLayerNode = this.emptyStaticLayerNode;
        this.mapDynamicLayerNode = this.emptyMapDynamicLayerNode;
        this.staticLayerDirty = true;
        this.mapDynamicLayerDirty = true;
        this.renderUsesStaticLayer = false;
        this.renderVersion = 0;
        this.renderStore = createStore({ version: 0 });
        this.softWallStore = createStore({ destroyedWalls: {} });
        this.bombStore = createStore({ fuseClasses: {} });
        this.softWallStore.subscribe(() => this.invalidateMapDynamicLayer());
        this.onSurfacePointer = (event) => this.handleSurfacePointer(event);
        this.renderApp = createApp({
            root: this.surface,
            store: this.renderStore,
            view: () => h(
                'div',
                {
                    className: 'game-render-layer',
                    onPointerdown: this.onSurfacePointer
                },
                [
                    this.renderUsesStaticLayer ? this.staticLayerNode : this.emptyStaticLayerNode,
                    this.renderUsesStaticLayer ? this.mapDynamicLayerNode : this.emptyMapDynamicLayerNode,
                    h('div', { className: 'game-dynamic-layer' }, this.committedRenderNodes)
                ]
            )
        });
        this.state = 'loading';
        this.stageIndex = 0;
        this.score = 0;
        this.lives = config.startingLives;
        this.mapLayout = null;
        this.softWalls = new Set();
        this.bombs = [];
        this.explosions = [];
        this.enemies = [];
        this.message = '';
        this.messageUntil = 0;
        this.transitionUntil = 0;
        this.transitionAction = null;
        this.pauseSelection = 0;
        this.menuSelection = 0;
        this.coopSelection = 0;
        this.matchOverSelection = 0;
        this.pauseReturnState = 'playing';
        this.mode = 'solo';
        this.multiplayerMode = 'multiplayer';
        this.multiplayerPlayers = [];
        this.remotePlayers = new Map();
        this.lastMultiplayerStateSent = 0;
        this.lastEnemyStateSent = 0;
        this.lastEnemyStateReceived = 0;
        this.multiplayerHitIds = new Set();
        this.multiplayerSeed = '';
        this.multiplayerStageStartedAt = 0;
        this.matchRestartAt = 0;
        this.stageAdvancePending = false;
        this.lastTime = 0;
        this.accumulator = 0;
        this.scheduledActions = [];
        this.viewportFitRaf = 0;
        this.onViewportResize = () => this.requestViewportFit();
        this.timeLeft = config.stageTimeSeconds;
        this.player = null;
        this.powerUps = [];
        this.door = null;
        this.powerState = this._getDefaultPowerState();
        this.multiplayer = new MultiplayerClient(this);
        this.audio = new AudioManager();
        this.mainMenuUI = null;
        this.settingsUI = null;
        this.settingsCallerState = 'menu';
        this.pauseMenuUI = null;
        this.gameOverUI = null;
        this.gameWinUI = null;
        this.winnerName = '';
        this.leaderboardUI = null;
        window.addEventListener('resize', this.onViewportResize);
        window.addEventListener('orientationchange', this.onViewportResize);
        this.requestViewportFit();
    }

    async start() {
        this.assets = await loadImages(IMAGE_SOURCES);
        this.state = 'menu';
        applyStoredAudioSettings(this.audio);
        this.audio.playMusic('title');
        this.requestViewportFit();
        requestAnimationFrame((time) => this.loop(time));
    }

    loop(time) {
        const deltaMs = Math.min(time - (this.lastTime || time), 100);
        this.lastTime = time;
        this.update(deltaMs / 1000, time);
        this.render(time);
        requestAnimationFrame((nextTime) => this.loop(nextTime));
    }

    handleSurfacePointer(event) {
        this.surface.focus();

        if (this.state === 'paused') {
            this.handlePausePointer(event);
            return;
        }
        if (this.state === 'matchover') {
            this.handleMatchOverPointer(event);
            return;
        }
        if (this.state === 'menu') {
            this.handleMenuPointer(event);
            return;
        }
        if (this.state === 'coop') {
            this.handleCoopPointer(event);
        }
    }

    update(dt, time) {
        this.runScheduledActions(time);
        this.processSoftWallDestructions(time);

        if (this.state === 'paused') {
            this.handlePauseInput();
            if (this.state === 'paused' && this.mode === 'multiplayer') {
                this.updatePausedMultiplayerWorld(dt, time);
            }
            return;
        }

        if (this.state === 'menu') {
            this.handleMenuInput();
            return;
        }

        if (this.state === 'settings') {
            return;
        }

        if (this.state === 'leaderboard') {
            return;
        }

        if (this.state === 'coop') {
            this.handleCoopInput();
            return;
        }

        if (this.state === 'nickname' || this.state === 'lobby') {
            return;
        }

        if (this.mode === 'multiplayer') {
            this.updateRemotePlayerSmoothing(dt);
        }

        if (this.state === 'spectating') {
            if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
                this.pauseGame();
                return;
            }
            this.syncMultiplayerClock();
            this.updateBombs(dt);
            this.updateExplosions(dt);
            this.updateEnemies(dt);
            this.sendMultiplayerPlayerState(time);
            return;
        }

        if (this.state === 'matchover') {
            this.handleMatchOverInput();
            return;
        }

        if (this.state === 'gameover') {
            return;
        }

        if (this.state === 'complete') {
            // GameWinUI owns the win screen and the PLAY AGAIN interaction.
            return;
        }

        if (this.state === 'transition') {
            if (this.mode === 'multiplayer') {
                this.syncMultiplayerClock();
                this.updateBombs(dt);
                this.updateExplosions(dt);
                this.updateEnemies(dt);
                this.sendMultiplayerPlayerState(time);
            }
            if (time >= this.transitionUntil && this.transitionAction) {
                const action = this.transitionAction;
                this.transitionAction = null;
                action();
            }
            return;
        }

        if (this.state !== 'playing') {
            return;
        }

        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
            this.pauseGame();
            return;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.saveGame)) {
            this.saveGame();
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.putBomb)) {
            this.placeBomb();
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.explodeBomb)) {
            const toExplode = this.bombs.filter((b) => this.isOwnBomb(b));
            for (const bomb of toExplode) {
                if (this.mode === 'multiplayer' && bomb.id) {
                    this.multiplayer.sendBombDetonate({ stageIndex: this.stageIndex, id: bomb.id });
                }
                this.explodeBomb(bomb);
            }
        }

        if (this.mode === 'multiplayer') {
            this.syncMultiplayerClock();
        } else {
            this.timeLeft -= dt;
        }
        if (this.timeLeft <= 0) {
            this.killPlayer('TIME OUT');
            return;
        }

        this.updatePlayer(dt);
        this.sendMultiplayerPlayerState(time);
        this.updateBombs(dt);
        this.updateExplosions(dt);
        this.updateEnemies(dt);
        this.checkPickups();
        this.checkDoor();
    }

    updatePausedMultiplayerWorld(dt, time) {
        this.syncMultiplayerClock();
        this.updateRemotePlayerSmoothing(dt);
        this.updateBombs(dt);
        this.updateExplosions(dt);
        this.updateEnemies(dt);
        this.sendMultiplayerPlayerState(time);
    }

    startNewGame() {
        this.stageIndex = 0;
        this.score = 0;
        this.lives = this.config.startingLives;
        this.powerState = this._getDefaultPowerState();
        localStorage.removeItem(SAVE_KEY);
        this.startStage(false);
    }

    startSoloGame() {
        this.mode = 'solo';
        this.multiplayerMode = 'multiplayer';
        this.multiplayerPlayers = [];
        this.remotePlayers.clear();
        this.multiplayerSeed = '';
        this.multiplayerStageStartedAt = 0;
        this.matchRestartAt = 0;
        this.stageAdvancePending = false;
        this.multiplayer.hide();
        this.multiplayer.disconnect();
        this.startNewGame();
    }

    openMultiplayerNickname(gameMode = 'multiplayer') {
        this.mode = 'multiplayer';
        this.multiplayerMode = gameMode;
        this.state = 'nickname';
        this.input.clearPressed();
        this.multiplayer.showNickname(gameMode);
    }

    startMultiplayerGame(players, seed, stageIndex = 0, stageStartedAt = Date.now(), gameMode = 'multiplayer') {
        this.mode = 'multiplayer';
        this.multiplayerMode = gameMode;
        this.multiplayerPlayers = players;
        this.remotePlayers.clear();
        this.multiplayerSeed = seed || '';
        this.multiplayerStageStartedAt = stageStartedAt || Date.now();
        this.matchRestartAt = 0;
        this.stageAdvancePending = false;
        this.multiplayerHitIds.clear();
        this.lastEnemyStateReceived = performance.now();
        this.stageIndex = stageIndex ?? 0;
        this.lives = this.config.startingLives;
        this.multiplayer.outSent = false;
        this.pauseReturnState = 'playing';
        this.multiplayer.showPlayingChat();
        this.score = 0;
        this.powerState = this._getDefaultPowerState();
        localStorage.removeItem(SAVE_KEY);
        this.startStage(false);
        this.createRemotePlayersFromLobby();
        this.syncMultiplayerClock();
        this.sendMultiplayerPlayerState(performance.now(), true);
        this.showMessage('MULTIPLAYER READY', 1200);
    }

    startStage(keepMap) {
        this.timeLeft = this.config.stageTimeSeconds;
        const shouldCreateMap = !keepMap || !this.mapLayout;
        if (shouldCreateMap) {
            this.clearSoftWallDestructionState();
            this.mapLayout = this.createMapLayout();
            this.invalidateStaticLayer();
            this.invalidateMapDynamicLayer();
        }
        this.resetAttempt(keepMap);
        this.state = 'playing';
        if (this.mode === 'multiplayer') {
            this.lastEnemyStateReceived = performance.now();
            this.syncMultiplayerClock();
        }
        this.showMessage(`STAGE ${this.stageIndex + 1}`, 1400);
        this.input.clearPressed();
        this.audio.stopMusic();
        this.audio.playSound('levelStart');
        this.scheduleRafAction(2500, () => {
            if (this.state === 'playing' || this.state === 'transition') {
                this.audio.playMusic('stageTheme');
            }
        });
    }

    isMatchActive() {
        return this.state === 'playing' ||
            this.state === 'transition' ||
            this.state === 'paused' ||
            this.state === 'spectating' ||
            this.state === 'matchover';
    }

    showMatchOver(message) {
        this.matchRestartAt = message.restartAt || Date.now() + 15000;
        this.matchOverSelection = 0;
        this.state = 'matchover';
        this.input.clearPressed();
    }

    syncMultiplayerClock() {
        if (this.mode !== 'multiplayer' || !this.multiplayerStageStartedAt) {
            return;
        }
        const elapsedSeconds = Math.max(0, (Date.now() - this.multiplayerStageStartedAt) / 1000);
        this.timeLeft = Math.max(0, this.config.stageTimeSeconds - elapsedSeconds);
    }

    syncMultiplayerStage(message) {
        this.stageAdvancePending = false;
        const winner = this.getStageWinnerText(message);
        const clearedStage = message.clearedStage ?? this.stageIndex + 1;

        if (message.complete || message.stageIndex >= STAGES.length) {
            this.stageIndex = Math.min(message.stageIndex ?? STAGES.length, STAGES.length - 1);
            this.winnerName = winner;
            this.showMessage(`${winner} WINS`, 1800);
            this.state = 'complete';
            return;
        }

        if (message.stageIndex < this.stageIndex) {
            return;
        }

        const wasSpectating = this.state === 'spectating' || this.lives <= 0;
        this.stageIndex = message.stageIndex;
        this.multiplayerStageStartedAt = message.stageStartedAt || Date.now();
        this.mapLayout = null;
        this.createRemotePlayersFromLobby();
        this.powerState = this._getDefaultPowerState();
        this.lives = this.config.startingLives;
        this.startStage(false);
        this.syncMultiplayerClock();
        if (wasSpectating) {
            this.state = 'spectating';
        }
        this.showMessage(`${winner} WON STAGE ${clearedStage}`, 1600);
    }

    getStageWinnerText(message) {
        if (this.multiplayer.gameMode === 'team' || this.multiplayer.gameMode === '2v2') {
            const winners = Array.isArray(message.winners) && message.winners.length > 0
                ? message.winners
                : this.getFallbackWinnerNames(message);
            return winners.filter(Boolean).join(' AND ') || 'TEAM';
        }
        return message.winner || 'PLAYER';
    }

    getFallbackWinnerNames(message) {
        if (this.multiplayer.gameMode !== '2v2') {
            return this.multiplayer.players.map((player) => player.nickname);
        }
        if (!Number.isFinite(message.winnerTeam)) {
            return [message.winner || 'PLAYER'];
        }
        return this.multiplayer.players
            .filter((player) => player.teamIndex === message.winnerTeam)
            .map((player) => player.nickname);
    }

    resetAttempt(keepMap) {
        const startCell = this.getLocalStartCell();
        const start = this.cellCenter(startCell.col, startCell.row);
        this.player = {
            x: start.x,
            y: start.y,
            radius: 13,
            speed: this.powerState.speed,
            direction: startCell.direction ?? 'down',
            moving: false,
            invincibleMs: 1200,
            dead: false,
            deathStartedAt: 0,
            deathDurationMs: 0,
            spawnIndex: this.multiplayer.getOwnSpawnIndex(),
            suitColor: this.getLocalPlayerSuitColor()
        };
        if (!keepMap) {
            this.softWalls = new Set(this.mapLayout.softWalls);
            this.door = { ...this.mapLayout.door, visible: false };
            this.powerUps = [];
            this.bombs = [];
            this.clearBombFuseState();
            this.explosions = [];
            this.enemies = this.createEnemies();
            this.invalidateMapDynamicLayer();
        }
        this.sendMultiplayerPlayerState(performance.now(), true);
    }

    getLocalStartCell() {
        if (this.mode !== 'multiplayer') {
            return this.config.startCell;
        }
        return this.getStartCellForIndex(this.multiplayer.getOwnSpawnIndex());
    }

    getStartCellForIndex(index) {
        const cells = this.config.multiplayerStartCells ?? [this.config.startCell];
        return cells[index % cells.length] ?? this.config.startCell;
    }

    getLocalPlayerSuitColor() {
        if (this.mode !== 'multiplayer') {
            return '';
        }
        return this.getPlayerSuitColor(this.multiplayer.getOwnSpawnIndex());
    }

    getPlayerSuitColorForId(id) {
        return this.getPlayerSuitColor(this.getSpawnIndexForPlayerId(id));
    }

    getSpawnIndexForPlayerId(id) {
        const player = this.multiplayer.players.find((item) => item.id === id) ??
            this.multiplayerPlayers.find((item) => item.id === id);
        return player?.spawnIndex ?? 0;
    }

    getTeamIndexForPlayerId(id) {
        const player = this.multiplayer.players.find((item) => item.id === id) ??
            this.multiplayerPlayers.find((item) => item.id === id);
        return Number.isFinite(player?.teamIndex) ? player.teamIndex : null;
    }

    getPlayerSuitColor(spawnIndex) {
        return PLAYER_SUIT_COLORS[Math.abs(spawnIndex) % PLAYER_SUIT_COLORS.length];
    }

    getActiveStartCells() {
        if (this.mode === 'multiplayer' && this.multiplayerPlayers.length > 0) {
            return this.config.multiplayerStartCells ?? [this.config.startCell];
        }
        return [this.config.startCell];
    }

    getStageRandom(scope) {
        if (this.mode === 'multiplayer' && this.multiplayerSeed) {
            return createSeededRandom(`${this.multiplayerSeed}:${this.stageIndex}:${scope}`);
        }
        return Math.random;
    }

    requestViewportFit() {
        if (this.viewportFitRaf) {
            return;
        }

        this.viewportFitRaf = requestAnimationFrame(() => {
            this.viewportFitRaf = 0;
            this.fitSurfaceToViewport();
        });
    }

    fitSurfaceToViewport() {
        const baseWidth = this.surface.offsetWidth || this.config.width;
        const baseHeight = this.surface.offsetHeight || this.config.height;
        const powerBar = document.getElementById('powerup-bar');
        const controls = document.getElementById('game-controls');
        const isMultiplayerPlaying = this.container.dataset.multiplayer === 'playing';
        const chatWidth = isMultiplayerPlaying && !this.multiplayer.root.hidden
            ? this.multiplayer.root.offsetWidth
            : 0;
        const chatGap = chatWidth > 0 ? 16 : 0;
        const reservedHeight = (powerBar?.offsetHeight ?? 0) + (controls?.offsetHeight ?? 0) + 16;
        const availableWidth = Math.max(1, window.innerWidth - chatWidth - chatGap - 16);
        const availableHeight = Math.max(1, window.innerHeight - reservedHeight);
        const scale = Math.min(1, availableWidth / baseWidth, availableHeight / baseHeight);

        this.container.style.setProperty('--game-scale', String(scale));
        this.container.style.setProperty('--game-fit-width', `${Math.ceil(baseWidth * scale)}px`);
        this.container.style.setProperty('--game-fit-height', `${Math.ceil(baseHeight * scale)}px`);
    }

    createMapLayout() {
        const free = this.getFreeCells().filter((cell) => !this.isSafeStartCell(cell.col, cell.row));
        shuffle(free, this.getStageRandom('walls'));
        const wallCount = Math.min(60, Math.max(45, 45 + this.stageIndex * 3));
        const softWalls = free.slice(0, wallCount).map((cell) => this.cellKey(cell.col, cell.row));
        const hidden = softWalls.slice(10);
        return {
            softWalls,
            door: this.parseCellKey(hidden[0] ?? softWalls[0])
        };
    }

    _createMainMenu() {
        return createMainMenuUI({
            surface:      this.surface,
            hasSave:      !!localStorage.getItem(SAVE_KEY),
            onSolo:       () => { this.mainMenuUI?.destroy(); this.mainMenuUI = null; this.startSoloGame(); },
            onMultiplayer:() => { this.mainMenuUI?.destroy(); this.mainMenuUI = null; this.openMultiplayerNickname(); },
            onCoop:       () => { this.mainMenuUI?.destroy(); this.mainMenuUI = null; this.openCoopMenu(); },
            onContinue:   () => { this.mainMenuUI?.destroy(); this.mainMenuUI = null; this.loadSavedGame(); },
            onSettings:   () => {
                this.mainMenuUI?.destroy();
                this.mainMenuUI = null;
                this.settingsCallerState = 'menu';
                this.state = 'settings';
            },
            onLeaderboard: () => {
                this.mainMenuUI?.destroy();
                this.mainMenuUI = null;
                this.state = 'leaderboard';
            },
        });
    }

    _createSettingsUI() {
        return createSettingsUI({
            surface: this.surface,
            audio:   this.audio,
            onBack:  () => {
                this.settingsUI?.destroy();
                this.settingsUI = null;
                this.state = this.settingsCallerState || 'menu';
            },
        });
    }

    _createPauseMenu() {
        return createPauseMenuUI({
            surface:        this.surface,
            onResume:       () => { this.pauseMenuUI?.destroy(); this.pauseMenuUI = null; this.resumeGame(); },
            onRestartStage: () => { this.pauseMenuUI?.destroy(); this.pauseMenuUI = null; this.restartStage(); },
            onSettings:     () => {
                this.pauseMenuUI?.destroy();
                this.pauseMenuUI = null;
                this.settingsCallerState = 'paused';
                this.state = 'settings';
            },
            onQuitToMenu:   () => { this.pauseMenuUI?.destroy(); this.pauseMenuUI = null; this.quitToMenu(); },
        });
    }

    _createGameOverUI() {
        return createGameOverUI({
            surface:    this.surface,
            score:      this.score,
            onRestart:  () => { this.gameOverUI?.destroy(); this.gameOverUI = null; this.startNewGame(); },
            onMainMenu: () => {
                this.gameOverUI?.destroy();
                this.gameOverUI = null;
                this.audio.playMusic('title');
                this.state = 'menu';
            },
        });
    }

    _createGameWinUI() {
        const winnerName = this.winnerName || this.multiplayer.getOwnNickname() || 'PLAYER';
        return createGameWinUI({
            surface:     this.surface,
            winnerName,
            score:       this.score,
            onPlayAgain: () => {
                this.gameWinUI?.destroy();
                this.gameWinUI = null;
                this.audio.playMusic('title');
                this.state = 'menu';
                if (this.mode === 'multiplayer') {
                    this.multiplayer.hide();
                    this.multiplayer.disconnect();
                    this.mode = 'solo';
                }
            },
        });
    }

    _createLeaderboardUI() {
        return createLeaderboardUI({
            surface: this.surface,
            onBack:  () => {
                this.leaderboardUI?.destroy();
                this.leaderboardUI = null;
                this.state = 'menu';
            },
        });
    }

    loadSavedGame() {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) { this.showMessage('NO SAVE FOUND', 1000); this.state = 'menu'; return; }
        let data;
        try {
            data = JSON.parse(raw);
        } catch {
            this.showMessage('SAVE DATA CORRUPT', 1000);
            this.state = 'menu';
            return;
        }
        // Multiplayer cleanup (same as startSoloGame minus the startNewGame call,
        // which would reset stageIndex/score/lives and delete the save)
        this.mode = 'solo';
        this.multiplayerMode = 'multiplayer';
        this.multiplayerPlayers = [];
        this.remotePlayers.clear();
        this.multiplayerSeed = '';
        this.multiplayerStageStartedAt = 0;
        this.matchRestartAt = 0;
        this.stageAdvancePending = false;
        this.multiplayer.hide();
        this.multiplayer.disconnect();
        // Restore saved progress
        this.stageIndex  = data.stageIndex  ?? 0;
        this.score       = data.score       ?? 0;
        this.lives       = data.lives       ?? this.config.startingLives;
        if (data.powerState) this.powerState = data.powerState;
        if (data.mapLayout)  this.mapLayout  = data.mapLayout;
        this.startStage(!!data.mapLayout);
        // Restore timer after startStage resets it
        if (data.timeLeft > 0) this.timeLeft = data.timeLeft;
    }

    showMessage(message, durationMs) {
        this.message = message;
        this.messageUntil = performance.now() + durationMs;
    }

    _getDefaultPowerState() {
        return {
            maxBombs: 1,
            flameLength: 1,
            speed: this.config.playerSpeed
        };
    }
}

applyMixin(
    VanillaBombermanGame,
    GameRenderer,
    BombSystem,
    MultiplayerSync,
    FlowControl,
    EffectsState,
    EntitySystem,
    PlayerState,
    GridUtils
);

export async function startBombermanGame(
    gameConfig = GAME_RUNTIME_CONFIG,
    monitorConfig = PERFORMANCE_MONITOR_CONFIG
) {
    const performanceMonitor = new PerformanceMonitor(monitorConfig);
    const game = new VanillaBombermanGame(gameConfig);
    await game.start();
    return { game, performanceMonitor };
}
