import { GAME_CONTROLS_CONFIG } from '../config/GameRuntimeConfig.js';
import { IMAGE_SOURCES } from '../config/constants.js';
import { applyStoredAudioSettings } from '../config/SettingsStore.js';
import { createApp, createStore, createElement } from '../framework/index.js';
import { InputController } from '../input/InputController.js';
import { MultiplayerClient } from '../net/MultiplayerClient.js';
import { AudioManager } from '../audio/AudioManager.js';
import { loadImages } from '../utils/helpers.js';
import { applyMixin } from '../utils/mixin.js';
import { GameRenderer } from '../render/GameRenderer.js';
import { BombSystem } from '../game/BombSystem.js';
import { MultiplayerSync } from '../game/MultiplayerSync.js';
import { FlowControl } from '../game/FlowControl.js';
import { EffectsState } from '../game/EffectsState.js';
import { EntitySystem } from '../game/EntitySystem.js';
import { PlayerState } from '../game/PlayerState.js';
import { GridUtils } from '../game/GridUtils.js';
import { GameLoop } from './gameLoop.js';
import { GameLifecycle } from './lifecycle.js';
import { PlayerSlots } from './playerSlots.js';
import { MapFactory } from './mapFactory.js';
import { ViewportManager } from './viewport.js';
import { ScreenFactories } from '../ui/screenFactories.js';
import { SaveSystem } from '../systems/saveSystem.js';
import { MessageState } from './messageState.js';

class VanillaBombermanGame {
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
        this.emptyStaticLayerNode = createElement('div', {
            className: 'game-static-layer',
            'aria-hidden': 'true'
        });
        this.emptyMapDynamicLayerNode = createElement('div', {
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
            view: () => createElement(
                'div',
                {
                    className: 'game-render-layer',
                    onPointerdown: this.onSurfacePointer
                },
                [
                    this.renderUsesStaticLayer ? this.staticLayerNode : this.emptyStaticLayerNode,
                    this.renderUsesStaticLayer ? this.mapDynamicLayerNode : this.emptyMapDynamicLayerNode,
                    createElement('div', { className: 'game-dynamic-layer' }, this.committedRenderNodes)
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
        this.powerUpBar = null;
        this.winnerName = '';
        this.matchResults = null;
        this.matchOverWaiting = false;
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























}

applyMixin(
    VanillaBombermanGame,
    GameLoop,
    GameLifecycle,
    PlayerSlots,
    MapFactory,
    ViewportManager,
    ScreenFactories,
    SaveSystem,
    MessageState,
    GameRenderer,
    BombSystem,
    MultiplayerSync,
    FlowControl,
    EffectsState,
    EntitySystem,
    PlayerState,
    GridUtils
);

export { VanillaBombermanGame };
