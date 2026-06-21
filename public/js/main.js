import {
  GAME_CONTROLS_CONFIG,
  GAME_RUNTIME_CONFIG,
  PERFORMANCE_MONITOR_CONFIG,
  POWER_UP_REGISTRY,
  POWER_UP_TYPES
} from './config/GameRuntimeConfig.js';
import { createApp, createStore, h } from './framework/index.js';
import { PerformanceMonitor } from './performance/PerformanceMonitor.js';
import { createMainMenuUI } from './ui/MainMenuUI.js';
import { createSettingsUI } from './ui/SettingsUI.js';
import { createPauseMenuUI } from './ui/PauseMenuUI.js';
import { createGameOverUI } from './ui/GameOverUI.js';
const SAVE_KEY = '_bombermanJS_vanilla_save';
const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
};
const POWER_BAR_HEIGHT = 40;
const STAGES = [
    { enemies: 4 },
    { enemies: 5 },
    { enemies: 6 },
    { enemies: 7 },
    { enemies: 8 }
];
const PLAYER_SUIT_COLORS = ['#4bd7ff', '#ff4f78', '#f3d536', '#66e56e'];
const PLAYER_DEATH_ANIMATION_MS = 700;
const PLAYER_DEATH_FRAME_MS = 100;
const PLAYER_WALK_FRAME_MS = 150;
const PLAYER_IDLE_FRAME = 1;
const REMOTE_PLAYER_SMOOTHING = 18;
const REMOTE_PLAYER_SNAP_DISTANCE_TILES = 2;
const SOFT_WALL_DESTROY_ANIMATION_MS = 360;
const BOMB_FUSE_WARNING_RATIO = 0.55;
const BOMB_FUSE_CRITICAL_RATIO = 0.25;
function getPowerUpAssetKey(type) {
    return `powerUp_${type}`;
}

const IMAGE_SOURCES = {
    title: '/game/images/menu-title.png',
    hardWall: '/game/map/hard-wall.png',
    softWall: '/game/sprites/wall/wall.png',
    playerLeft:  '/game/sprites/player/walking_left.png',
    playerRight: '/game/sprites/player/walking_right.png',
    playerDown:  '/game/sprites/player/walking_down.png',
    playerUp:    '/game/sprites/player/walking_up.png',
    playerDeath: '/game/sprites/player/killing.png',
    bomb: '/game/sprites/bomb/bomb.png',
    door: '/game/images/door.png',
    ...Object.fromEntries(Object.values(POWER_UP_REGISTRY).map((powerUp) => [
        getPowerUpAssetKey(powerUp.type),
        powerUp.image
    ])),
    enemy: '/game/sprites/enemies/ballom.png'
};
const FRAME_DATA = {
    player: { width: 16, height: 16 },
    playerDeath: { width: 16, height: 21 },
    bomb: { width: 17, height: 18 },
    enemy: { width: 16, height: 16 },
    softWall: { width: 16, height: 16 }
};
const ENEMY_SYNC_STALE_MS = 1500;

class InputController {
    constructor(bindings) {
        this.bindings = bindings;
        this.down = new Set();
        this.pressed = new Set();
        this._onKeyDown = (event) => {
            if (this._shouldCapture(event)) {
                event.preventDefault();
            }
            if (!this.down.has(event.code)) {
                this.pressed.add(event.code);
            }
            this.down.add(event.code);
        };
        this._onKeyUp = (event) => {
            this.down.delete(event.code);
        };
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    isDown(code) {
        return this.down.has(code);
    }

    wasPressed(code) {
        if (!this.pressed.has(code)) {
            return false;
        }
        this.pressed.delete(code);
        return true;
    }

    clearPressed() {
        this.pressed.clear();
    }

    _shouldCapture(event) {
        const tagName = event.target?.tagName;
        if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'BUTTON') {
            return false;
        }
        const code = event.code;
        return Object.values(this.bindings).includes(code);
    }
}

class MultiplayerClient {
    constructor(game) {
        this.game = game;
        this.socket = null;
        this.playerId = '';
        this.nickname = '';
        this.gameMode = 'multiplayer';
        this.minPlayers = 2;
        this.maxPlayers = 4;
        this.players = [];
        this.messages = [];
        this.screen = 'hidden';
        this.statusMessage = '';
        this.lobbyStatusMessage = '';
        this.outSent = false;
        this.renderVersion = 0;
        this.renderStore = createStore({ version: 0 });
        this.root = document.createElement('section');
        this.root.id = 'multiplayer-ui';
        this.root.hidden = true;
        this.root.dataset.state = this.screen;
        this.game.container.appendChild(this.root);

        this.renderApp = createApp({
            root: this.root,
            store: this.renderStore,
            view: () => this.view()
        });
    }

    view() {
        return h(
            'div',
            { className: 'multiplayer-ui-frame' },
            this.renderNicknamePanel(),
            this.renderLobbyPanel(),
            this.renderPlayingChat()
        );
    }

    renderNicknamePanel() {
        return h(
            'div',
            { className: 'multiplayer-card', 'data-panel': 'nickname' },
            h('h2', {}, 'ENTER NICKNAME'),
            h(
                'form',
                {
                    'data-role': 'nickname-form',
                    className: 'multiplayer-form',
                    onSubmit: (event) => this.handleNicknameSubmit(event)
                },
                h('input', {
                    'data-role': 'nickname-input',
                    maxlength: '16',
                    autocomplete: 'off',
                    placeholder: 'NICKNAME'
                }),
                h('button', { type: 'submit' }, 'JOIN')
            ),
            h('p', { 'data-role': 'status' }, this.statusMessage)
        );
    }

    renderLobbyPanel() {
        return h(
            'div',
            { className: 'multiplayer-card', 'data-panel': 'lobby' },
            h(
                'div',
                { className: 'multiplayer-row' },
                h('strong', { 'data-role': 'counter' }, `${this.players.length} / ${this.maxPlayers}`)
            ),
            h('p', { 'data-role': 'lobby-status' }, this.lobbyStatusMessage || this.statusMessage),
            h(
                'ul',
                { 'data-role': 'player-list' },
                this.players.map((player) => {
                    const teamLabel = this.gameMode === '2v2' && Number.isFinite(player.teamIndex)
                        ? `T${player.teamIndex + 1} - `
                        : '';
                    return h(
                        'li',
                        { 'data-self': player.id === this.playerId ? 'true' : null },
                        `${teamLabel}${player.nickname} - ${player.lives} LIVES`
                    );
                })
            ),
            h(
                'div',
                { className: 'multiplayer-chat' },
                this.renderMessageList(),
                this.renderChatForm('TYPE MESSAGE')
            )
        );
    }

    renderPlayingChat() {
        return h(
            'div',
            { className: 'multiplayer-play-chat', 'data-panel': 'playing' },
            h(
                'div',
                { className: 'multiplayer-row' },
                h('strong', {}, 'CHAT'),
                h('span', { 'data-role': 'playing-counter' }, `${this.players.length} / ${this.maxPlayers}`)
            ),
            this.renderMessageList(),
            this.renderChatForm('MESSAGE')
        );
    }

    renderMessageList() {
        return h(
            'div',
            { 'data-role': 'messages', className: 'multiplayer-messages' },
            this.messages.map((message) => {
                const isOwnMessage = !message.system &&
                    (message.id === this.playerId || message.nickname === this.nickname);
                return h(
                    'div',
                    {
                        className: message.system
                            ? 'multiplayer-message system'
                            : 'multiplayer-message'
                    },
                    h('strong', {}, `${isOwnMessage ? 'ME' : message.nickname}: `),
                    h('span', {}, message.text)
                );
            })
        );
    }

    renderChatForm(placeholder) {
        return h(
            'form',
            {
                'data-role': 'chat-form',
                className: 'multiplayer-form',
                onSubmit: (event) => this.handleChatSubmit(event)
            },
            h('input', {
                'data-role': 'chat-input',
                maxlength: '180',
                autocomplete: 'off',
                placeholder
            }),
            h('button', { type: 'submit' }, 'SEND')
        );
    }

    render() {
        this.renderStore.update({ version: ++this.renderVersion });
    }

    scrollMessagesToBottom() {
        requestAnimationFrame(() => {
            for (const list of this.root.querySelectorAll('[data-role="messages"]')) {
                list.scrollTop = list.scrollHeight;
            }
        });
    }

    handleNicknameSubmit(event) {
        event.preventDefault();
        const input = event.target.querySelector('[data-role="nickname-input"]');
        const nickname = input.value.trim();

        if (!nickname) {
            this.setStatus('NICKNAME REQUIRED');
            input.focus();
            return;
        }

        this.connect(nickname);
    }

    handleChatSubmit(event) {
        event.preventDefault();
        const input = event.target.querySelector('[data-role="chat-input"]');
        this.sendChat(input.value);
        input.value = '';
    }

    showNickname(gameMode = 'multiplayer') {
        this.disconnect();
        this.gameMode = gameMode;
        this.minPlayers = this.getModeMinPlayers(gameMode);
        this.maxPlayers = this.getModeMaxPlayers(gameMode);
        this.nickname = '';
        this.playerId = '';
        this.players = [];
        this.messages = [];
        this.outSent = false;
        this.setScreen('nickname');
        this.setStatus('');
        this.renderMessages();
        requestAnimationFrame(() => {
            this.root.querySelector('[data-role="nickname-input"]')?.focus();
        });
    }

    hide() {
        this.root.hidden = true;
        this.screen = 'hidden';
        this.root.dataset.state = this.screen;
        delete this.game.container.dataset.multiplayer;
        this.render();
        this.game.requestViewportFit();
    }

    connect(nickname) {
        this.disconnect();
        this.nickname = nickname;
        this.setScreen('lobby');
        this.setStatus('CONNECTING');
        this.messages = [];
        this.renderMessages();

        const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
        this.socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
        this.socket.addEventListener('open', () => {
            this.send({ type: 'join', nickname, mode: this.gameMode });
        });
        this.socket.addEventListener('message', (event) => {
            try {
                this.handleMessage(JSON.parse(event.data));
            }
            catch {
                this.setStatus('BAD SERVER MESSAGE');
            }
        });
        this.socket.addEventListener('close', () => {
            if (this.screen === 'lobby') {
                this.setStatus('CONNECTION CLOSED');
            }
        });
        this.socket.addEventListener('error', () => {
            this.setStatus('WEBSOCKET ERROR');
        });
    }

    disconnect() {
        if (this.socket && this.socket.readyState <= WebSocket.OPEN) {
            this.socket.close();
        }
        this.socket = null;
    }

    handleMessage(message) {
        if (message.type === 'welcome') {
            this.playerId = message.id;
            this.minPlayers = message.minPlayers ?? this.minPlayers;
            this.maxPlayers = message.maxPlayers ?? this.maxPlayers;
            return;
        }

        if (message.type === 'lobby') {
            this.gameMode = message.mode ?? this.gameMode;
            this.minPlayers = message.minPlayers ?? this.minPlayers;
            this.maxPlayers = message.maxPlayers ?? this.maxPlayers;
            this.players = message.players ?? [];
            this.renderLobby(message);
            if (!message.started && this.game.state === 'matchover') {
                this.setScreen('lobby');
                this.game.state = 'lobby';
                return;
            }
            if (!message.started && !this.game.isMatchActive()) {
                this.game.state = 'lobby';
            }
            return;
        }

        if (message.type === 'chat') {
            this.addMessage(message);
            return;
        }

        if (message.type === 'playerState') {
            this.updatePlayerListState(message);
            if (message.id !== this.playerId) {
                this.game.updateRemotePlayer(message);
            }
            return;
        }

        if (message.type === 'mapUpdate') {
            this.game.applyMultiplayerMapUpdate(message);
            return;
        }

        if (message.type === 'bombPlace') {
            this.game.addSyncedBomb(message);
            return;
        }

        if (message.type === 'enemyState') {
            this.game.applyEnemyState(message);
            return;
        }

        if (message.type === 'playerLeft') {
            this.players = this.players.filter((player) => player.id !== message.id);
            this.game.removeRemotePlayer(message.id);
            this.render();
            return;
        }

        if (message.type === 'stageSync') {
            const winners = this.game.getStageWinnerText(message);
            const text = message.complete
                ? `${winners} WINS THE GAME`
                : `${winners} WON STAGE ${message.clearedStage}`;
            this.addMessage({ nickname: 'SYSTEM', text, system: true });
            this.game.syncMultiplayerStage(message);
            return;
        }

        if (message.type === 'matchOver') {
            this.gameMode = message.mode ?? this.gameMode;
            this.minPlayers = message.minPlayers ?? this.minPlayers;
            this.maxPlayers = message.maxPlayers ?? this.maxPlayers;
            this.players = message.players ?? this.players;
            this.addMessage({ nickname: 'SYSTEM', text: 'ALL PLAYERS ARE OUT', system: true });
            this.game.showMatchOver(message);
            return;
        }

        if (message.type === 'start') {
            this.gameMode = message.mode ?? this.gameMode;
            this.minPlayers = message.minPlayers ?? this.minPlayers;
            this.maxPlayers = message.maxPlayers ?? this.maxPlayers;
            this.players = message.players ?? [];
            this.addMessage({ nickname: 'SYSTEM', text: 'GAME STARTED', system: true });
            this.game.startMultiplayerGame(
                this.players,
                message.seed,
                message.stageIndex,
                message.stageStartedAt,
                this.gameMode
            );
            return;
        }

        if (message.type === 'error') {
            this.setStatus(message.message ?? 'SERVER ERROR');
        }
    }

    renderLobby(snapshot) {
        const count = this.players.length;
        const maxPlayers = snapshot.maxPlayers ?? this.maxPlayers;
        const minPlayers = snapshot.minPlayers ?? this.minPlayers;
        this.maxPlayers = maxPlayers;
        this.minPlayers = minPlayers;

        if (snapshot.countdownRemaining !== null && snapshot.countdownRemaining !== undefined) {
            this.lobbyStatusMessage = `GAME STARTS IN ${snapshot.countdownRemaining}`;
        }
        else if (count < minPlayers) {
            this.lobbyStatusMessage = `WAITING FOR ${minPlayers - count} MORE PLAYER`;
        }
        else {
            this.lobbyStatusMessage = `WAITING FOR PLAYER ${maxPlayers} - ${snapshot.waitRemaining}s`;
        }

        this.render();
    }

    updatePlayerListState(message) {
        const player = this.players.find((item) => item.id === message.id);
        if (!player) {
            return;
        }
        if (Number.isFinite(message.lives)) {
            player.lives = message.lives;
        }
        player.out = Boolean(message.out);
        this.render();
    }

    showPlayingChat() {
        this.setScreen('playing');
    }

    getPlayerCount() {
        return this.players.length;
    }

    getMaxPlayers() {
        return this.maxPlayers;
    }

    getModeMinPlayers(gameMode) {
        if (gameMode === 'team') {
            return 1;
        }
        if (gameMode === '2v2') {
            return 4;
        }
        return 2;
    }

    getModeMaxPlayers(gameMode) {
        return gameMode === 'team' ? 2 : 4;
    }

    getOwnPlayer() {
        return this.players.find((player) => player.id === this.playerId) ?? null;
    }

    getOwnNickname() {
        return this.getOwnPlayer()?.nickname ?? this.nickname;
    }

    getOwnSpawnIndex() {
        return this.getOwnPlayer()?.spawnIndex ?? 0;
    }

    sendChat(value) {
        const text = value.trim();
        if (!text) {
            return;
        }
        this.send({ type: 'chat', text });
    }

    sendPlayerOut() {
        if (this.outSent) {
            return;
        }
        this.outSent = true;
        this.send({ type: 'playerOut' });
    }

    sendPlayerState(state) {
        this.send({ type: 'playerState', ...state });
    }

    sendMapUpdate(update) {
        this.send({ type: 'mapUpdate', ...update });
    }

    sendBombPlace(bomb) {
        this.send({ type: 'bombPlace', ...bomb });
    }

    sendEnemyState(state) {
        this.send({ type: 'enemyState', ...state });
    }

    sendStageAdvance(stage) {
        this.send({ type: 'stageAdvance', ...stage });
    }

    send(message) {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
            return;
        }
        this.socket.send(JSON.stringify(message));
    }

    addMessage(message) {
        this.messages.push({
            id: message.id ?? '',
            nickname: message.nickname ?? 'SYSTEM',
            text: message.text ?? '',
            system: Boolean(message.system)
        });
        this.messages = this.messages.slice(-40);
        this.renderMessages();
    }

    renderMessages() {
        this.render();
        this.scrollMessagesToBottom();
    }

    setScreen(screen) {
        this.screen = screen;
        this.root.dataset.state = screen;
        this.game.container.dataset.multiplayer = screen;
        this.root.hidden = false;
        this.render();
        this.game.requestViewportFit();
    }

    setStatus(message) {
        this.statusMessage = message;
        this.lobbyStatusMessage = message;
        this.render();
    }
}

const AUDIO_SOURCES = {
    title:         '/game/music/stage/title-screen.mp3',
    stageTheme:    '/game/music/stage/stage-theme.mp3',
    findDoor:      '/game/music/character/find_the_door.mp3',
    levelStart:    '/game/music/stage/level-start.mp3',
    levelComplete: '/game/music/stage/level-complete.mp3',
    bonusTheme:    '/game/music/stage/bonus-theme.mp3',
    gameOver:      '/game/music/stage/game-over.mp3',
    putBomb:       '/game/music/bomb/put-bomb.wav',
    explosion:     '/game/music/bomb/explosion.mp3',
    powerUp:       '/game/music/character/power-up.wav',
    died:          '/game/music/character/just-died.mp3',
    lose:          '/game/music/character/lose.wav',
    lastEnemy:     '/game/music/enemy/last-enemy.wav',
    walk1:         '/game/music/character/walk.mp3',
    walk2:         '/game/music/character/walk-2.mp3',
};

class AudioManager {
    constructor() {
        this._music = null;
        this._musicKey = null;
        this._walkToggle = false;
        this._walkCooldown = 0;
        this._musicVolume = 0.45;
        this._sfxVolume = 0.7;
        this._muted = false;
    }

    setMusicVolume(v) {
        this._musicVolume = v;
        if (this._music) {
            this._music.volume = this._muted ? 0 : v;
        }
    }

    setSfxVolume(v) {
        this._sfxVolume = v;
    }

    setMuted(bool) {
        this._muted = bool;
        if (this._music) {
            this._music.volume = bool ? 0 : this._musicVolume;
        }
    }

    playMusic(key) {
        if (this._musicKey === key && this._music && !this._music.paused) {
            return;
        }
        this._stopMusic();
        const audio = new Audio(AUDIO_SOURCES[key]);
        audio.loop = true;
        audio.volume = this._muted ? 0 : this._musicVolume;
        this._music = audio;
        this._musicKey = key;
        audio.play().catch(() => {});
    }

    stopMusic() {
        this._stopMusic();
        this._musicKey = null;
    }

    _stopMusic() {
        if (this._music) {
            this._music.pause();
            this._music.currentTime = 0;
            this._music = null;
        }
    }

    playSound(key) {
        const src = AUDIO_SOURCES[key];
        if (!src) return;
        const audio = new Audio(src);
        audio.volume = this._muted ? 0 : this._sfxVolume;
        audio.play().catch(() => {});
    }

    playWalk(dt) {
        this._walkCooldown -= dt;
        if (this._walkCooldown > 0) return;
        this._walkCooldown = 0.32;
        this._walkToggle = !this._walkToggle;
        this.playSound(this._walkToggle ? 'walk1' : 'walk2');
    }

    resetWalk() {
        this._walkCooldown = 0;
    }
}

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
        window.addEventListener('resize', this.onViewportResize);
        window.addEventListener('orientationchange', this.onViewportResize);
        this.requestViewportFit();
    }

    async start() {
        this.assets = await loadImages(IMAGE_SOURCES);
        this.state = 'menu';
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
            if (this.input.wasPressed(GAME_CONTROLS_CONFIG.start)) {
                this.audio.playMusic('title');
                this.state = 'menu';
                if (this.mode === 'multiplayer') {
                    this.multiplayer.hide();
                    this.multiplayer.disconnect();
                    this.mode = 'solo';
                }
            }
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

    handleMenuInput() {
        if (!this.mainMenuUI) return;
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.up)) {
            this.mainMenuUI.navigate(-1);
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.down)) {
            this.mainMenuUI.navigate(1);
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.menuSelect) ||
            this.input.wasPressed(GAME_CONTROLS_CONFIG.start)) {
            this.mainMenuUI.activate();
        }
    }

    handleMenuPointer(event) {
        if (this.mainMenuUI) return;
        const rect = this.surface.getBoundingClientRect();
        const scaleX = this.config.width / rect.width;
        const scaleY = this.config.height / rect.height;
        const x = (event.clientX - rect.left) * scaleX;
        const y = (event.clientY - rect.top) * scaleY;
        const buttons = this.getMainMenuButtons();
        const selectedIndex = buttons.findIndex((button) => (
            x >= button.x &&
            x <= button.x + button.width &&
            y >= button.y &&
            y <= button.y + button.height
        ));
        if (selectedIndex < 0) {
            return;
        }
        this.menuSelection = selectedIndex;
        this.activateMenuSelection();
    }

    activateMenuSelection() {
        if (this.menuSelection === 0) {
            this.startSoloGame();
            return;
        }
        if (this.menuSelection === 1) {
            this.openMultiplayerNickname();
            return;
        }
        this.openCoopMenu();
    }

    openCoopMenu() {
        this.state = 'coop';
        this.coopSelection = 0;
        this.message = '';
        this.input.clearPressed();
    }

    handleCoopInput() {
        const buttons = this.getCoopMenuButtons();
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
            this.state = 'menu';
            this.input.clearPressed();
            return;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.up)) {
            this.coopSelection = (this.coopSelection + buttons.length - 1) % buttons.length;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.down)) {
            this.coopSelection = (this.coopSelection + 1) % buttons.length;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.menuSelect) ||
            this.input.wasPressed(GAME_CONTROLS_CONFIG.start)) {
            this.activateCoopSelection();
        }
    }

    handleCoopPointer(event) {
        const rect = this.surface.getBoundingClientRect();
        const scaleX = this.config.width / rect.width;
        const scaleY = this.config.height / rect.height;
        const x = (event.clientX - rect.left) * scaleX;
        const y = (event.clientY - rect.top) * scaleY;
        const selectedIndex = this.getCoopMenuButtons().findIndex((button) => (
            x >= button.x &&
            x <= button.x + button.width &&
            y >= button.y &&
            y <= button.y + button.height
        ));
        if (selectedIndex < 0) {
            return;
        }
        this.coopSelection = selectedIndex;
        this.activateCoopSelection();
    }

    activateCoopSelection() {
        const option = this.getCoopMenuButtons()[this.coopSelection];
        if (option.id === 'team' || option.id === '2v2') {
            this.openMultiplayerNickname(option.id);
            return;
        }
        this.showMessage(`${option.label} NOT IMPLEMENTED`, 1200);
    }

    pauseGame() {
        this.pauseReturnState = this.state;
        this.state = 'paused';
        this.pauseSelection = 0;
        if (this.player) {
            this.player.moving = false;
        }
        this.sendMultiplayerPlayerState(performance.now(), true);
        this.input.clearPressed();
    }

    resumeGame() {
        this.state = this.mode === 'multiplayer'
            ? (this.pauseReturnState || 'playing')
            : 'playing';
        this.sendMultiplayerPlayerState(performance.now(), true);
        this.input.clearPressed();
    }

    restartFromPause() {
        this.input.clearPressed();
        if (this.mode === 'multiplayer') {
            this.quitMultiplayerToMenu();
            return;
        }
        this.startNewGame();
    }

    restartStage() {
        this.input.clearPressed();
        if (this.mode === 'multiplayer') {
            this.quitMultiplayerToMenu();
            return;
        }
      this.powerState = this._getDefaultPowerState();
        this.startStage(false);
    }

    quitToMenu() {
        this.input.clearPressed();
        if (this.mode === 'multiplayer') {
            this.quitMultiplayerToMenu();
            return;
        }
        this.audio.playMusic('title');
        this.state = 'menu';
    }

    quitMultiplayerToMenu() {
        this.multiplayer.hide();
        this.multiplayer.disconnect();
        this.mode = 'solo';
        this.multiplayerMode = 'multiplayer';
        this.state = 'menu';
        this.multiplayerPlayers = [];
        this.remotePlayers.clear();
        this.multiplayerSeed = '';
        this.multiplayerStageStartedAt = 0;
        this.matchRestartAt = 0;
        this.stageAdvancePending = false;
        this.bombs = [];
        this.clearBombFuseState();
        this.explosions = [];
        this.enemies = [];
        this.powerUps = [];
        this.mapLayout = null;
        this.clearSoftWallDestructionState();
        this.invalidateMapDynamicLayer();
        this.message = '';
        this.input.clearPressed();
    }

    handleMatchOverInput() {
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
            this.quitMultiplayerToMenu();
            return;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.up) ||
            this.input.wasPressed(GAME_CONTROLS_CONFIG.down)) {
            this.matchOverSelection = this.matchOverSelection === 0 ? 1 : 0;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.start) && this.matchOverSelection === 1) {
            this.quitMultiplayerToMenu();
        }
    }

    handleMatchOverPointer(event) {
        const rect = this.surface.getBoundingClientRect();
        const scaleX = this.config.width / rect.width;
        const scaleY = this.config.height / rect.height;
        const x = (event.clientX - rect.left) * scaleX;
        const y = (event.clientY - rect.top) * scaleY;
        const selectedIndex = this.getMatchOverButtons().findIndex((button) => (
            x >= button.x &&
            x <= button.x + button.width &&
            y >= button.y &&
            y <= button.y + button.height
        ));
        if (selectedIndex < 0) {
            return;
        }
        this.matchOverSelection = selectedIndex;
        if (selectedIndex === 1) {
            this.quitMultiplayerToMenu();
        }
    }

    handlePauseInput() {
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
            this.pauseMenuUI?.destroy();
            this.pauseMenuUI = null;
            this.resumeGame();
            return;
        }
        if (!this.pauseMenuUI) return;
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.up)) {
            this.pauseMenuUI.navigate(-1);
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.down)) {
            this.pauseMenuUI.navigate(1);
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.start)) {
            this.pauseMenuUI.activate();
        }
    }

    handlePausePointer(event) {
        if (this.pauseMenuUI) return;
        const rect = this.surface.getBoundingClientRect();
        const scaleX = this.config.width / rect.width;
        const scaleY = this.config.height / rect.height;
        const x = (event.clientX - rect.left) * scaleX;
        const y = (event.clientY - rect.top) * scaleY;
        const buttons = this.getPauseButtons();
        const selectedIndex = buttons.findIndex((button) => (
            x >= button.x &&
            x <= button.x + button.width &&
            y >= button.y &&
            y <= button.y + button.height
        ));
        if (selectedIndex < 0) {
            return;
        }
        this.pauseSelection = selectedIndex;
        if (selectedIndex === 0) {
            this.resumeGame();
            return;
        }
        this.restartFromPause();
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

    createRemotePlayersFromLobby() {
        for (const player of this.multiplayerPlayers) {
            if (player.id === this.multiplayer.playerId) {
                continue;
            }
            const startCell = this.getStartCellForIndex(player.spawnIndex ?? 0);
            const start = this.cellCenter(startCell.col, startCell.row);
            this.remotePlayers.set(player.id, {
                id: player.id,
                nickname: player.nickname,
                x: start.x,
                y: start.y,
                targetX: start.x,
                targetY: start.y,
                radius: 13,
                direction: startCell.direction ?? 'down',
                moving: false,
                lives: player.lives ?? this.config.startingLives,
                dead: false,
                deathStartedAt: 0,
                deathDurationMs: 0,
                out: false,
                spawnIndex: player.spawnIndex ?? 0,
                teamIndex: Number.isFinite(player.teamIndex) ? player.teamIndex : null,
                suitColor: this.getPlayerSuitColor(player.spawnIndex ?? 0),
                lastSeen: performance.now()
            });
        }
    }

    updateRemotePlayer(message) {
        const hadExisting = this.remotePlayers.has(message.id);
        const fallbackSpawnIndex = this.getSpawnIndexForPlayerId(message.id);
        const fallbackStartCell = this.getStartCellForIndex(fallbackSpawnIndex);
        const fallbackStart = this.cellCenter(fallbackStartCell.col, fallbackStartCell.row);
        const existing = this.remotePlayers.get(message.id) ?? {
            id: message.id,
            nickname: message.nickname,
            x: Number.isFinite(message.x) ? message.x : fallbackStart.x,
            y: Number.isFinite(message.y) ? message.y : fallbackStart.y,
            targetX: Number.isFinite(message.x) ? message.x : fallbackStart.x,
            targetY: Number.isFinite(message.y) ? message.y : fallbackStart.y,
            radius: 13,
            direction: 'down',
            moving: false,
            lives: this.config.startingLives,
            dead: false,
            deathStartedAt: 0,
            deathDurationMs: 0,
            spawnIndex: fallbackSpawnIndex,
            teamIndex: this.getTeamIndexForPlayerId(message.id),
            suitColor: this.getPlayerSuitColorForId(message.id)
        };
        const now = performance.now();
        const nextLives = Number.isFinite(message.lives) ? message.lives : existing.lives;
        const fallbackX = Number.isFinite(existing.targetX) ? existing.targetX : existing.x;
        const fallbackY = Number.isFinite(existing.targetY) ? existing.targetY : existing.y;
        const packetX = Number.isFinite(message.x) ? message.x : fallbackX;
        const packetY = Number.isFinite(message.y) ? message.y : fallbackY;
        const becameDead = Boolean(message.dead) || message.out || (hadExisting && nextLives < existing.lives);
        const deathStartedAt = becameDead
            ? existing.dead ? existing.deathStartedAt : now
            : 0;

        if (message.out) {
            this.remotePlayers.set(message.id, {
                ...existing,
                nickname: message.nickname ?? existing.nickname,
                x: packetX,
                y: packetY,
                targetX: packetX,
                targetY: packetY,
                direction: message.direction ?? existing.direction,
                moving: false,
                lives: nextLives,
                dead: true,
                deathStartedAt,
                deathDurationMs: PLAYER_DEATH_ANIMATION_MS,
                out: true,
                lastSeen: now
            });
            return;
        }
        const spawnIndex = existing.spawnIndex ?? this.getSpawnIndexForPlayerId(message.id);
        const renderX = !hadExisting || becameDead || existing.dead ? packetX : existing.x;
        const renderY = !hadExisting || becameDead || existing.dead ? packetY : existing.y;
        this.remotePlayers.set(message.id, {
            ...existing,
            nickname: message.nickname ?? existing.nickname,
            x: renderX,
            y: renderY,
            targetX: packetX,
            targetY: packetY,
            direction: message.direction ?? existing.direction,
            moving: becameDead ? false : Boolean(message.moving),
            lives: nextLives,
            dead: becameDead,
            deathStartedAt,
            deathDurationMs: becameDead ? PLAYER_DEATH_ANIMATION_MS : 0,
            out: false,
            spawnIndex,
            teamIndex: existing.teamIndex ?? this.getTeamIndexForPlayerId(message.id),
            suitColor: existing.suitColor ?? this.getPlayerSuitColor(spawnIndex),
            lastSeen: now
        });
    }

    updateRemotePlayerSmoothing(dt) {
        if (this.mode !== 'multiplayer') {
            return;
        }

        const snapDistance = this.tileSize * REMOTE_PLAYER_SNAP_DISTANCE_TILES;
        const alpha = 1 - Math.exp(-REMOTE_PLAYER_SMOOTHING * dt);

        for (const player of this.remotePlayers.values()) {
            if (player.dead || player.out) {
                continue;
            }
            if (!Number.isFinite(player.targetX) || !Number.isFinite(player.targetY)) {
                if (Number.isFinite(player.x) && Number.isFinite(player.y)) {
                    player.targetX = player.x;
                    player.targetY = player.y;
                }
                continue;
            }
            if (!Number.isFinite(player.x) || !Number.isFinite(player.y)) {
                player.x = player.targetX;
                player.y = player.targetY;
                continue;
            }

            const dx = player.targetX - player.x;
            const dy = player.targetY - player.y;
            const distanceToTarget = Math.hypot(dx, dy);
            if (distanceToTarget < 0.1 || distanceToTarget > snapDistance) {
                player.x = player.targetX;
                player.y = player.targetY;
                continue;
            }

            player.x += dx * alpha;
            player.y += dy * alpha;
        }
    }

    removeRemotePlayer(id) {
        this.remotePlayers.delete(id);
    }

    sendMultiplayerPlayerState(time, force = false) {
        if (this.mode !== 'multiplayer' || !this.player) {
            return;
        }
        if (!force && time - this.lastMultiplayerStateSent < 60) {
            return;
        }
        this.lastMultiplayerStateSent = time;
        this.multiplayer.sendPlayerState({
            x: this.player.x,
            y: this.player.y,
            direction: this.player.direction,
            moving: this.player.moving,
            lives: this.lives,
            dead: Boolean(this.player.dead),
            out: this.lives <= 0 || this.state === 'spectating'
        });
    }

    sendMultiplayerMapUpdate(destroyedWalls, doorVisible, powerUps) {
        if (this.mode !== 'multiplayer' || destroyedWalls.length === 0) {
            return;
        }
        this.multiplayer.sendMapUpdate({
            stageIndex: this.stageIndex,
            destroyedWalls,
            doorVisible,
            powerUps
        });
    }

    sendMultiplayerPowerUpPickup(powerUp) {
        if (this.mode !== 'multiplayer') {
            return;
        }
        this.multiplayer.sendMapUpdate({
            stageIndex: this.stageIndex,
            destroyedWalls: [],
            doorVisible: false,
            powerUps: [],
            removedPowerUps: [{ col: powerUp.col, row: powerUp.row }]
        });
    }

    applyMultiplayerMapUpdate(message) {
        if (this.mode !== 'multiplayer' || message.stageIndex !== this.stageIndex) {
            return;
        }
        let mapChanged = false;
        const destroyedKeys = new Set((message.destroyedWalls ?? []).filter((key) => this.isValidCellKey(key)));
        const powerUpsByKey = new Map((message.powerUps ?? []).map((powerUp) => [
            this.cellKey(powerUp.col, powerUp.row),
            powerUp
        ]));

        for (const key of destroyedKeys) {
            if (!this.softWalls.has(key) || this.isSoftWallDestroying(key)) {
                continue;
            }
            const cell = this.parseCellKey(key);
            const destroysDoor = cell.col === this.door.col && cell.row === this.door.row && message.doorVisible;
            const record = this.markSoftWallDestroyed(cell, {
                doorVisible: destroysDoor,
                powerUp: powerUpsByKey.get(key) ?? null
            });
            mapChanged = Boolean(record) || mapChanged;
        }

        const doorKey = this.door ? this.cellKey(this.door.col, this.door.row) : '';
        if (message.doorVisible && !destroyedKeys.has(doorKey) && !this.door.visible) {
            this.door.visible = true;
            mapChanged = true;
        }

        for (const powerUp of message.powerUps ?? []) {
            if (destroyedKeys.has(this.cellKey(powerUp.col, powerUp.row))) {
                continue;
            }
            mapChanged = this.addSyncedPowerUp(powerUp) || mapChanged;
        }

        for (const powerUp of message.removedPowerUps ?? []) {
            mapChanged = this.removeSyncedPowerUp(powerUp) || mapChanged;
        }

        if (mapChanged) {
            this.invalidateMapDynamicLayer();
        }
    }

    addSyncedPowerUp(powerUp) {
        if (!POWER_UP_TYPES.includes(powerUp.type)) {
            return false;
        }
        if (this.softWalls.has(this.cellKey(powerUp.col, powerUp.row))) {
            return false;
        }
        if (this.powerUps.some((item) => item.col === powerUp.col && item.row === powerUp.row)) {
            return false;
        }
        this.powerUps.push({
            col: powerUp.col,
            row: powerUp.row,
            type: powerUp.type
        });
        return true;
    }

    removeSyncedPowerUp(powerUp) {
        const previousLength = this.powerUps.length;
        this.powerUps = this.powerUps.filter((item) => (
            item.col !== powerUp.col || item.row !== powerUp.row
        ));
        return this.powerUps.length !== previousLength;
    }

    getDestroyedSoftWalls() {
        return this.softWallStore.getState().destroyedWalls ?? {};
    }

    isSoftWallDestroying(key) {
        return Boolean(this.getDestroyedSoftWalls()[key]);
    }

    markSoftWallDestroyed(cell, options = {}) {
        const key = this.cellKey(cell.col, cell.row);
        if (!this.softWalls.has(key) || this.isSoftWallDestroying(key)) {
            return null;
        }

        const now = performance.now();
        const destroyedWalls = this.getDestroyedSoftWalls();
        const record = {
            col: cell.col,
            row: cell.row,
            destroyed: true,
            destroyedAt: now,
            finishAt: now + SOFT_WALL_DESTROY_ANIMATION_MS,
            doorVisible: Boolean(options.doorVisible),
            powerUp: options.powerUp ?? null
        };

        this.softWallStore.update({
            destroyedWalls: {
                ...destroyedWalls,
                [key]: record
            }
        });

        return record;
    }

    processSoftWallDestructions(time) {
        const destroyedWalls = this.getDestroyedSoftWalls();
        for (const [key, record] of Object.entries(destroyedWalls)) {
            if (time >= record.finishAt) {
                this.finishSoftWallDestruction(key);
            }
        }
    }

    finishSoftWallDestruction(key) {
        const destroyedWalls = this.getDestroyedSoftWalls();
        const record = destroyedWalls[key];
        if (!record) {
            return;
        }

        this.softWalls.delete(key);

        if (record.doorVisible) {
            this.door.visible = true;
        }

        if (record.powerUp && !this.powerUps.some((powerUp) => (
            powerUp.col === record.powerUp.col && powerUp.row === record.powerUp.row
        ))) {
            this.powerUps.push({ ...record.powerUp });
        }

        const nextDestroyedWalls = { ...destroyedWalls };
        delete nextDestroyedWalls[key];
        this.softWallStore.update({ destroyedWalls: nextDestroyedWalls });
    }

    clearSoftWallDestructionState() {
        if (Object.keys(this.getDestroyedSoftWalls()).length > 0) {
            this.softWallStore.update({ destroyedWalls: {} });
        }
    }

    getBombFuseClasses() {
        return this.bombStore.getState().fuseClasses ?? {};
    }

    getBombKey(bomb) {
        return bomb.id ?? `${bomb.ownerId || 'solo'}:${bomb.col}:${bomb.row}`;
    }

    getBombFuseClass(bomb) {
        const fuseRatio = this.config.bombFuseMs > 0
            ? Math.max(0, bomb.fuseMs) / this.config.bombFuseMs
            : 0;
        if (fuseRatio <= BOMB_FUSE_CRITICAL_RATIO) {
            return 'fuse-critical';
        }
        if (fuseRatio <= BOMB_FUSE_WARNING_RATIO) {
            return 'fuse-warning';
        }
        return 'fuse-fresh';
    }

    syncBombFuseClasses() {
        const currentClasses = this.getBombFuseClasses();
        const nextClasses = {};
        let changed = false;

        for (const bomb of this.bombs) {
            const key = this.getBombKey(bomb);
            const fuseClass = this.getBombFuseClass(bomb);
            nextClasses[key] = fuseClass;
            if (currentClasses[key] !== fuseClass) {
                changed = true;
            }
        }

        for (const key of Object.keys(currentClasses)) {
            if (!(key in nextClasses)) {
                changed = true;
                break;
            }
        }

        if (changed) {
            this.bombStore.update({ fuseClasses: nextClasses });
        }
    }

    clearBombFuseState() {
        if (Object.keys(this.getBombFuseClasses()).length > 0) {
            this.bombStore.update({ fuseClasses: {} });
        }
    }

    scheduleRafAction(delayMs, action) {
        this.scheduledActions.push({
            runAt: performance.now() + delayMs,
            action
        });
    }

    runScheduledActions(time) {
        if (this.scheduledActions.length === 0) {
            return;
        }

        const pending = [];
        const ready = [];
        for (const item of this.scheduledActions) {
            if (time >= item.runAt) {
                ready.push(item);
            } else {
                pending.push(item);
            }
        }
        this.scheduledActions = pending;

        for (const item of ready) {
            item.action();
        }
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

    createEnemies() {
        const free = this.getFreeCells()
            .filter((cell) => !this.softWalls.has(this.cellKey(cell.col, cell.row)))
            .filter((cell) => !this.isSafeStartCell(cell.col, cell.row));
        const random = this.getStageRandom('enemies');
        shuffle(free, random);
        const count = STAGES[this.stageIndex % STAGES.length].enemies;
        return free.slice(0, count).map((cell, index) => {
            const pos = this.cellCenter(cell.col, cell.row);
            return {
                x: pos.x,
                y: pos.y,
                col: cell.col,
                row: cell.row,
                targetCol: cell.col,
                targetRow: cell.row,
                radius: 16,
                speed: this.config.enemyBaseSpeed + this.stageIndex * 6 + index * 2,
                direction: randomDirection(random),
                decisionMs: 0
            };
        });
    }

    updatePlayer(dt) {
        this.player.invincibleMs = Math.max(0, this.player.invincibleMs - dt * 1000);
        let dx = 0;
        let dy = 0;
        const controls = GAME_CONTROLS_CONFIG;
        if (this.input.isDown(controls.left)) dx -= 1;
        if (this.input.isDown(controls.right)) dx += 1;
        if (this.input.isDown(controls.up)) dy -= 1;
        if (this.input.isDown(controls.down)) dy += 1;
        if (dx !== 0 && dy !== 0) {
            dx = 0;
        }
        this.player.moving = dx !== 0 || dy !== 0;
        if (dx < 0) this.player.direction = 'left';
        if (dx > 0) this.player.direction = 'right';
        if (dy < 0) this.player.direction = 'up';
        if (dy > 0) this.player.direction = 'down';
        if (this.player.moving) {
            this.audio.playWalk(dt);
        } else {
            this.audio.resetWalk();
        }
        this.moveCircle(this.player, dx * this.player.speed * dt, 0, false);
        this.moveCircle(this.player, 0, dy * this.player.speed * dt, false);
        for (const bomb of this.bombs) {
            if (bomb.ignorePlayer && !this.entityTouchesCell(this.player, bomb)) {
                bomb.ignorePlayer = false;
            }
        }
    }

    updateEnemies(dt) {
        if (this.mode === 'multiplayer' && !this.shouldSimulateEnemies()) {
            this.checkEnemyPlayerCollision();
            return;
        }
        for (const enemy of this.enemies) {
            enemy.decisionMs -= dt * 1000;
            if (this.enemyReachedTarget(enemy)) {
                enemy.col = enemy.targetCol;
                enemy.row = enemy.targetRow;
                enemy.direction = this.pickEnemyDirection(enemy);
                this.setEnemyTarget(enemy, enemy.direction);
                enemy.decisionMs = 350 + Math.random() * 700;
            }
            const moved = this.moveEnemyTowardTarget(enemy, dt);
            if (!moved) {
                enemy.direction = randomDirection();
                this.setEnemyTarget(enemy, enemy.direction);
            }
            if (distance(enemy, this.player) < enemy.radius + this.player.radius &&
                this.canPlayerLoseLife('YOU DIED')) {
                this.killPlayer('YOU DIED');
                return;
            }
        }
        this.sendEnemyState(performance.now());
    }

    checkEnemyPlayerCollision() {
        if (!this.canPlayerLoseLife('YOU DIED')) {
            return false;
        }
        for (const enemy of this.enemies) {
            if (distance(enemy, this.player) < enemy.radius + this.player.radius) {
                this.killPlayer('YOU DIED');
                return true;
            }
        }
        return false;
    }

    isEnemyHost() {
        if (this.mode !== 'multiplayer') {
            return true;
        }
        return this.getEnemyHostId() === this.multiplayer.playerId;
    }

    shouldSimulateEnemies() {
        if (this.mode !== 'multiplayer') {
            return true;
        }
        if (this.lives <= 0) {
            return false;
        }
        if (this.isEnemyHost()) {
            return true;
        }
        const stateIsStale = performance.now() - this.lastEnemyStateReceived > ENEMY_SYNC_STALE_MS;
        if (!stateIsStale) {
            return false;
        }
        const fallbackId = this.getEnemyHostId(1);
        return fallbackId === this.multiplayer.playerId || !document.hidden;
    }

    getEnemyHostId(offset = 0) {
        const players = this.getAliveMultiplayerPlayers();
        return players[offset]?.id ?? '';
    }

    getAliveMultiplayerPlayers() {
        if (this.mode !== 'multiplayer') {
            return [];
        }
        const players = this.multiplayer.players.filter((player) => this.getLivesForPlayer(player) > 0);
        return players.length > 0 ? players : this.multiplayer.players;
    }

    getLivesForPlayer(player) {
        if (player.id === this.multiplayer.playerId) {
            return this.lives;
        }
        return Number.isFinite(player.lives) ? player.lives : this.config.startingLives;
    }

    sendEnemyState(time, force = false) {
        if (this.mode !== 'multiplayer' || !this.shouldSimulateEnemies()) {
            return;
        }
        if (!force && time - this.lastEnemyStateSent < 100) {
            return;
        }
        this.lastEnemyStateSent = time;
        this.multiplayer.sendEnemyState({
            stageIndex: this.stageIndex,
            enemies: this.enemies.map((enemy) => ({
                x: enemy.x,
                y: enemy.y,
                col: enemy.col,
                row: enemy.row,
                targetCol: enemy.targetCol,
                targetRow: enemy.targetRow,
                direction: enemy.direction,
                moving: !this.enemyReachedTarget(enemy)
            }))
        });
    }

    applyEnemyState(message) {
        if (this.mode !== 'multiplayer' ||
            message.id === this.multiplayer.playerId ||
            message.stageIndex !== this.stageIndex) {
            return;
        }
        const hostHasFreshControl = this.isEnemyHost() &&
            performance.now() - this.lastEnemyStateSent < ENEMY_SYNC_STALE_MS;
        if (hostHasFreshControl) {
            return;
        }
        this.lastEnemyStateReceived = performance.now();
        this.enemies = (message.enemies ?? []).map((enemy, index) => ({
            ...this.enemies[index],
            x: enemy.x,
            y: enemy.y,
            col: enemy.col,
            row: enemy.row,
            targetCol: enemy.targetCol,
            targetRow: enemy.targetRow,
            radius: 16,
            speed: this.config.enemyBaseSpeed + this.stageIndex * 6 + index * 2,
            direction: enemy.direction,
            decisionMs: 0
        }));
        this.checkEnemyPlayerCollision();
    }

    updateBombs(dt) {
        for (const bomb of this.bombs) {
            bomb.fuseMs -= dt * 1000;
        }
        const exploding = this.bombs.filter((bomb) => bomb.fuseMs <= 0);
        for (const bomb of exploding) {
            this.explodeBomb(bomb);
        }
        this.syncBombFuseClasses();
    }

    updateExplosions(dt) {
        for (const explosion of this.explosions) {
            explosion.ttlMs -= dt * 1000;
        }
        this.explosions = this.explosions.filter((explosion) => explosion.ttlMs > 0);
    }

    placeBomb() {
        if (this.getOwnBombCount() >= this.powerState.maxBombs) {
            return;
        }
        const cell = this.pixelToCell(this.player.x, this.player.y);
        const key = this.cellKey(cell.col, cell.row);
        if (this.isHardWall(cell.col, cell.row) ||
            this.softWalls.has(key) ||
            this.bombs.some((bomb) => bomb.col === cell.col && bomb.row === cell.row)) {
            return;
        }
        if (this.mode === 'multiplayer') {
            this.multiplayer.sendBombPlace({
                stageIndex: this.stageIndex,
                col: cell.col,
                row: cell.row,
                fuseMs: this.config.bombFuseMs,
                flameLength: this.powerState.flameLength
            });
            return;
        }
        this.bombs.push({
            col: cell.col,
            row: cell.row,
            fuseMs: this.config.bombFuseMs,
            flameLength: this.powerState.flameLength,
            ownerId: '',
            ignorePlayer: true
        });
        this.syncBombFuseClasses();
        this.audio.playSound('putBomb');
    }

    getOwnBombCount() {
        if (this.mode !== 'multiplayer') {
            return this.bombs.length;
        }
        return this.bombs.filter((bomb) => bomb.ownerId === this.multiplayer.playerId).length;
    }

    isOwnBomb(bomb) {
        return this.mode !== 'multiplayer' || bomb.ownerId === this.multiplayer.playerId;
    }

    addSyncedBomb(message) {
        if (this.mode !== 'multiplayer' || message.stageIndex !== this.stageIndex) {
            return;
        }
        if (this.bombs.some((bomb) => bomb.id === message.id)) {
            return;
        }
        const key = this.cellKey(message.col, message.row);
        if (this.isHardWall(message.col, message.row) ||
            this.softWalls.has(key) ||
            this.bombs.some((bomb) => bomb.col === message.col && bomb.row === message.row)) {
            return;
        }
        const elapsed = Math.max(0, Date.now() - (message.placedAt || Date.now()));
        this.bombs.push({
            id: message.id,
            ownerId: message.ownerId,
            col: message.col,
            row: message.row,
            fuseMs: Math.max(0, (message.fuseMs ?? this.config.bombFuseMs) - elapsed),
            flameLength: this.normalizeBombFlameLength(message.flameLength),
            ignorePlayer: message.ownerId === this.multiplayer.playerId
        });
        this.syncBombFuseClasses();
    }

    explodeBomb(bomb) {
        if (!this.bombs.includes(bomb)) {
            return;
        }
        this.audio.playSound('explosion');
        this.bombs = this.bombs.filter((item) => item !== bomb);
        const cells = this.getExplosionCells(bomb.col, bomb.row, bomb.flameLength);
        this.explosions.push({ cells, ttlMs: this.config.explosionMs });
        const destroyedWalls = [];
        const droppedPowerUps = [];
        let doorVisible = false;
        const ownsBomb = this.isOwnBomb(bomb);
        for (const cell of cells) {
            const key = this.cellKey(cell.col, cell.row);
            if (!this.softWalls.has(key) || this.isSoftWallDestroying(key)) {
                continue;
            }

            const destroysDoor = cell.col === this.door.col && cell.row === this.door.row;
            const powerUp = !destroysDoor && ownsBomb ? this.maybeDropPowerUp(cell) : null;
            const destroyedWall = this.markSoftWallDestroyed(cell, {
                doorVisible: destroysDoor,
                powerUp
            });

            if (destroyedWall) {
                destroyedWalls.push(key);
                if (destroysDoor) {
                    doorVisible = true;
                }
                if (powerUp) {
                    droppedPowerUps.push(powerUp);
                }
            }
        }
        if (ownsBomb) {
            this.sendMultiplayerMapUpdate(destroyedWalls, doorVisible, droppedPowerUps);
        }
        const killedEnemyCount = this.enemies.filter((enemy) => (
            cells.some((cell) => this.entityTouchesCell(enemy, cell))
        )).length;
        if (this.mode === 'multiplayer') {
            if (this.shouldSimulateEnemies()) {
                this.enemies = this.enemies.filter((enemy) => (
                    !cells.some((cell) => this.entityTouchesCell(enemy, cell))
                ));
                this.sendEnemyState(performance.now(), true);
            }
            if (killedEnemyCount > 0 && ownsBomb) {
                this.score += killedEnemyCount * 100;
            }
        } else {
            const prevCount = this.enemies.length;
            this.enemies = this.enemies.filter((enemy) => {
                if (cells.some((cell) => this.entityTouchesCell(enemy, cell))) {
                    this.score += 100;
                    return false;
                }
                return true;
            });
            if (this.enemies.length < prevCount) {
                if (this.enemies.length === 0) {
                    this.audio.playSound('lastEnemy');
                    this.scheduleRafAction(800, () => {
                        if (this.state === 'playing' || this.state === 'transition') {
                            this.audio.playMusic('findDoor');
                        }
                    });
                }
            }
        }
        for (const other of [...this.bombs]) {
            if (cells.some((cell) => cell.col === other.col && cell.row === other.row)) {
                other.fuseMs = 0;
            }
        }
        this.syncBombFuseClasses();
        if (cells.some((cell) => this.entityTouchesCell(this.player, cell)) &&
            this.canPlayerLoseLife('YOU DIED')) {
            this.killPlayer('YOU DIED');
        }
    }

    normalizeBombFlameLength(flameLength = this.powerState.flameLength) {
        return Math.max(1, Math.trunc(Number(flameLength)) || 1);
    }

    getExplosionCells(col, row, flameLength = this.powerState.flameLength) {
        const range = this.normalizeBombFlameLength(flameLength);
        const cells = [{ col, row }];
        for (const dir of Object.values(DIRECTIONS)) {
            for (let i = 1; i <= range; i++) {
                const next = { col: col + dir.x * i, row: row + dir.y * i };
                if (this.isHardWall(next.col, next.row)) {
                    break;
                }
                cells.push(next);
                if (this.softWalls.has(this.cellKey(next.col, next.row))) {
                    break;
                }
            }
        }
        return cells;
    }

    killPlayer(message) {
        if (!this.canPlayerLoseLife(message)) {
            return;
        }
        const now = performance.now();
        this.lives = Math.max(0, this.lives - 1);
        this.startPlayerDeath(now);
        this.sendMultiplayerPlayerState(now, true);
        if (this.lives > 0) {
            this.audio.playSound('died');
            this.showMessage(`${message} - ${this.lives} LEFT`, 1200);
            this.state = 'transition';
            this.transitionUntil = now + PLAYER_DEATH_ANIMATION_MS;
            this.transitionAction = () => this.startStage(true);
            return;
        }
        if (this.mode === 'multiplayer') {
            this.state = 'transition';
            this.transitionUntil = now + PLAYER_DEATH_ANIMATION_MS;
            this.transitionAction = () => {
                this.sendMultiplayerPlayerState(performance.now(), true);
                this.multiplayer.sendPlayerOut();
                this.state = 'spectating';
                this.input.clearPressed();
            };
            return;
        }
        localStorage.removeItem(SAVE_KEY);
        this.audio.playSound('lose');
        this.scheduleRafAction(1200, () => {
            if (this.state === 'transition' || this.state === 'gameover') {
                this.audio.playMusic('gameOver');
            }
        });
        this.state = 'transition';
        this.transitionUntil = now + PLAYER_DEATH_ANIMATION_MS;
        this.transitionAction = () => {
            this.state = 'gameover';
        };
    }

    startPlayerDeath(time) {
        if (!this.player) {
            return;
        }
        this.player.dead = true;
        this.player.deathStartedAt = time;
        this.player.deathDurationMs = PLAYER_DEATH_ANIMATION_MS;
        this.player.moving = false;
        this.player.invincibleMs = 0;
    }

    canPlayerLoseLife(message) {
        if (this.lives <= 0) {
            return false;
        }
        const multiplayerPauseIsActive = this.mode === 'multiplayer' && this.state === 'paused';
        if (this.state !== 'playing' && !multiplayerPauseIsActive) {
            return false;
        }
        if (this.player?.invincibleMs > 0 && message !== 'TIME OUT') {
            return false;
        }
        return true;
    }

    checkPickups() {
        const pickupIndex = this.powerUps.findIndex((powerUp) => (
            !this.softWalls.has(this.cellKey(powerUp.col, powerUp.row)) &&
            this.entityTouchesCell(this.player, powerUp)
        ));
        if (pickupIndex < 0) {
            return;
        }
        const [powerUp] = this.powerUps.splice(pickupIndex, 1);
        this.invalidateMapDynamicLayer();
        this.applyPowerUp(powerUp.type);
        this.sendMultiplayerPowerUpPickup(powerUp);
    }

    maybeDropPowerUp(cell) {
        if (Math.random() > this.config.powerUpDropChance) {
            return null;
        }
        if (this.powerUps.some((powerUp) => powerUp.col === cell.col && powerUp.row === cell.row)) {
            return null;
        }
        const type = POWER_UP_TYPES[Math.floor(Math.random() * POWER_UP_TYPES.length)];
        return { col: cell.col, row: cell.row, type };
    }

    applyPowerUp(type) {
        const powerUp = POWER_UP_REGISTRY[type];
        if (!powerUp) {
            console.warn(`Unknown power-up type: ${type}`);
            return false;
        }
        this.audio.playSound('powerUp');
        powerUp.apply(this);
        this.score += 200;
        return true;
    }

    checkDoor() {
        if (!this.door.visible || this.enemies.length > 0 || this.stageAdvancePending) {
            return;
        }
        if (!this.entityTouchesCell(this.player, this.door)) {
            return;
        }
        this.score += Math.max(0, Math.floor(this.timeLeft)) * 10;
        const nextStageIndex = this.stageIndex + 1;
        if (this.mode === 'multiplayer') {
            this.stageAdvancePending = true;
            this.showMessage(`YOU WON STAGE ${this.stageIndex + 1}`, 1200);
            this.multiplayer.sendStageAdvance({
                stageIndex: nextStageIndex,
                clearedStage: this.stageIndex + 1,
                maxStages: STAGES.length
            });
            return;
        }
        this.stageIndex = nextStageIndex;
        this.audio.stopMusic();
        this.audio.playSound('levelComplete');
        if (this.stageIndex >= STAGES.length) {
            localStorage.removeItem(SAVE_KEY);
            this.audio.stopMusic();
            this.audio.playSound('levelComplete');
            this.scheduleRafAction(2000, () => {
                if (this.state === 'complete') {
                    this.audio.playMusic('bonusTheme');
                }
            });
            this.state = 'complete';
            return;
        }
        this.startStage(false);
    }

    saveGame() {
        localStorage.setItem(SAVE_KEY, JSON.stringify({
            stageIndex: this.stageIndex,
            score: this.score,
            lives: this.lives,
            powerState: this.powerState,
            mapLayout: this.mapLayout,
            timeLeft: this.timeLeft,
        }));
        this.showMessage('GAME SAVED', 900);
    }



    moveCircle(entity, dx, dy, ignoreSoftWalls) {
        if (dx === 0 && dy === 0) {
            return;
        }
        const nextX = entity.x + dx;
        const nextY = entity.y + dy;
        if (!this.circleCollides(nextX, nextY, entity.radius, ignoreSoftWalls)) {
            entity.x = nextX;
            entity.y = nextY;
        }
    }

    circleCollides(x, y, radius, ignoreSoftWalls) {
        const minCell = this.pixelToCell(x - radius, y - radius);
        const maxCell = this.pixelToCell(x + radius, y + radius);
        for (let row = minCell.row; row <= maxCell.row; row++) {
            for (let col = minCell.col; col <= maxCell.col; col++) {
                if (this.isHardWall(col, row)) {
                    return true;
                }
                if (!ignoreSoftWalls && this.softWalls.has(this.cellKey(col, row))) {
                    return true;
                }
            }
        }
        if (!ignoreSoftWalls) {
            for (const bomb of this.bombs) {
                if (!bomb.ignorePlayer && this.entityTouchesCell({ x, y, radius }, bomb)) {
                    return true;
                }
            }
        }
        return false;
    }

    pickEnemyDirection(enemy) {
        const dirs = Object.keys(DIRECTIONS);
        shuffle(dirs);
        for (const direction of dirs) {
            const dir = DIRECTIONS[direction];
            if (!this.isCellBlocked(enemy.col + dir.x, enemy.row + dir.y, true)) {
                return direction;
            }
        }
        return enemy.direction;
    }

    setEnemyTarget(enemy, direction) {
        const dir = DIRECTIONS[direction];
        const targetCol = enemy.col + dir.x;
        const targetRow = enemy.row + dir.y;
        if (this.isCellBlocked(targetCol, targetRow, true)) {
            enemy.targetCol = enemy.col;
            enemy.targetRow = enemy.row;
            return;
        }
        enemy.targetCol = targetCol;
        enemy.targetRow = targetRow;
    }

    enemyReachedTarget(enemy) {
        const target = this.cellCenter(enemy.targetCol, enemy.targetRow);
        return Math.abs(enemy.x - target.x) < 0.5 && Math.abs(enemy.y - target.y) < 0.5;
    }

    moveEnemyTowardTarget(enemy, dt) {
        const target = this.cellCenter(enemy.targetCol, enemy.targetRow);
        const dx = target.x - enemy.x;
        const dy = target.y - enemy.y;
        const distanceToTarget = Math.hypot(dx, dy);
        if (distanceToTarget < 0.5) {
            enemy.x = target.x;
            enemy.y = target.y;
            return false;
        }
        const moveDistance = Math.min(enemy.speed * dt, distanceToTarget);
        enemy.x += (dx / distanceToTarget) * moveDistance;
        enemy.y += (dy / distanceToTarget) * moveDistance;
        return true;
    }

    render(time) {
        this.beginRender(this.config.backgroundColor);
        try {
            if (this.state === 'loading') {
                this.drawCenteredText('LOADING GAME ...', 24, this.config.height / 2);
                return;
            }
            if (this.state === 'menu') {
                if (!this.mainMenuUI) {
                    this.mainMenuUI = this._createMainMenu();
                }
                return;
            }
            if (this.mainMenuUI) {
                this.mainMenuUI.destroy();
                this.mainMenuUI = null;
            }
            if (this.state === 'settings') {
                if (!this.settingsUI) {
                    this.settingsUI = this._createSettingsUI();
                }
                return;
            }
            if (this.settingsUI) {
                this.settingsUI.destroy();
                this.settingsUI = null;
            }
            if (this.state === 'coop') {
                this.renderCoopMenu();
                return;
            }
            if (this.state === 'nickname') {
                this.renderMultiplayerBackdrop(this.getNetworkModeTitle());
                return;
            }
            if (this.state === 'lobby') {
                this.renderMultiplayerBackdrop('WAITING ROOM');
                return;
            }
            this.renderGame(time);
            if (this.state === 'paused') {
                if (!this.pauseMenuUI) {
                    this.pauseMenuUI = this._createPauseMenu();
                }
            } else if (this.pauseMenuUI) {
                this.pauseMenuUI.destroy();
                this.pauseMenuUI = null;
            }
            if (this.state === 'gameover') {
                if (!this.gameOverUI) {
                    this.gameOverUI = this._createGameOverUI();
                }
            } else if (this.gameOverUI) {
                this.gameOverUI.destroy();
                this.gameOverUI = null;
            }
            if (this.state === 'spectating') {
                this.drawOverlay('YOU ARE OUT', 'WATCHING PLAYERS');
            }
            if (this.state === 'matchover') {
                this.drawMatchOverPopup();
            }
            if (this.state === 'complete') {
                this.drawOverlay('YOU WIN', 'Press Enter');
            }
        }
        finally {
            this.commitRender();
        }
    }

    beginRender(backgroundColor, options = {}) {
        this.surface.dataset.state = this.state;
        this.surface.style.backgroundColor = backgroundColor;
        this.renderUsesStaticLayer = Boolean(options.useStaticLayer);
        this.renderNodes = [];
    }

    commitRender() {
        this.committedRenderNodes = this.renderNodes;
        this.renderNodes = [];
        this.renderStore.update({ version: ++this.renderVersion });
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

    renderMenu() {
        this.beginRender('#000000');
        this.drawTitle(120, 165);
        this.drawMenuButtons();
        if (this.message && performance.now() < this.messageUntil) {
            this.drawCenteredText(this.message, 14, 422);
        }
    }

    renderCoopMenu() {
        this.beginRender('#000000');
        this.drawTitle(92, 137);
        this.drawCenteredText('CO-OP MODE', 26, 245);
        this.drawCoopButtons();
        if (this.message && performance.now() < this.messageUntil) {
            this.drawCenteredText(this.message, 14, 464);
        }
    }

    renderMultiplayerBackdrop(titleText) {
        this.beginRender('#000000');
        this.drawTitle(72, 116);
        this.drawCenteredText(titleText, 26, 205);
    }

    drawTitle(y, fallbackY) {
        const title = this.assets.title;
        if (title?.complete) {
            this.addImage(title, this.config.width / 2 - 230, y, 460, 92, 'game-title');
            return;
        }
        this.drawCenteredText('BOMBERMAN', 46, fallbackY);
    }

    getNetworkModeTitle() {
        if (this.multiplayer.gameMode === 'team') {
            return 'CO-OP TEAM';
        }
        if (this.multiplayer.gameMode === '2v2') {
            return '2 VS 2';
        }
        return 'MULTIPLAYER';
    }

    drawMenuButtons() {
        this.drawButtonList(this.getMainMenuButtons(), this.menuSelection, 20);
    }

    drawCoopButtons() {
        this.drawButtonList(this.getCoopMenuButtons(), this.coopSelection, 20);
    }

    drawButtonList(buttons, selectedIndex, fontSize) {
        for (let index = 0; index < buttons.length; index++) {
            this.drawDomButton(buttons[index], index === selectedIndex, fontSize);
        }
    }

    getMainMenuButtons() {
        const x = this.config.width / 2 - 145;
        return [
            { label: 'SOLO', x, y: 288, width: 290, height: 46 },
            { label: 'MULTIPLAYER', x, y: 350, width: 290, height: 46 },
            { label: 'CO-OP', x, y: 412, width: 290, height: 46 }
        ];
    }

    getCoopMenuButtons() {
        const x = this.config.width / 2 - 145;
        return [
            { id: 'team', label: 'TEAM', x, y: 306, width: 290, height: 46 },
            { id: '2v2', label: '2 VS 2', x, y: 368, width: 290, height: 46 }
        ];
    }

    renderGame(time) {
        this.beginRender('#1f8b00', { useStaticLayer: true });
        this.ensureStaticLayer();
        this.ensureMapDynamicLayer();
        this.drawHud();
        for (const bomb of this.bombs) {
            this.drawBomb(bomb);
        }
        for (const explosion of this.explosions) {
            for (const cell of explosion.cells) {
                this.drawExplosion(cell.col, cell.row);
            }
        }
        for (const enemy of this.enemies) {
            this.drawEnemy(enemy, time);
        }
        this.drawRemotePlayers(time);
        if (this.shouldDrawLocalPlayer()) {
            this.drawPlayer(time);
        }
        if (this.message && performance.now() < this.messageUntil) {
            this.drawCenteredText(this.message, 18, this.config.boardOffsetY + 24);
        }
    }

    invalidateStaticLayer() {
        this.staticLayerDirty = true;
    }

    invalidateMapDynamicLayer() {
        this.mapDynamicLayerDirty = true;
    }

    ensureStaticLayer() {
        if (!this.staticLayerDirty) {
            return;
        }

        const dynamicNodes = this.renderNodes;
        const staticNodes = [];
        this.renderNodes = staticNodes;

        for (let row = 0; row < this.config.rows; row++) {
            for (let col = 0; col < this.config.columns; col++) {
                this.drawCellBase(col, row);
            }
        }

        this.renderNodes = dynamicNodes;
        this.staticLayerNode = h('div', {
            className: 'game-static-layer',
            'aria-hidden': 'true'
        }, staticNodes);
        this.staticLayerDirty = false;
    }

    ensureMapDynamicLayer() {
        if (!this.mapDynamicLayerDirty) {
            return;
        }

        const frameNodes = this.renderNodes;
        const mapNodes = [];
        this.renderNodes = mapNodes;

        this.drawSoftWalls();
        this.drawHiddenItems();

        this.renderNodes = frameNodes;
        this.mapDynamicLayerNode = h('div', {
            className: 'game-map-dynamic-layer',
            'aria-hidden': 'true'
        }, mapNodes);
        this.mapDynamicLayerDirty = false;
    }

    draw_power() {
        const speedLevel = this.getSpeedLevel();

        this.addNode('game-power', {
            left: 0,
            top: 0,
            width: this.config.width,
            height: POWER_BAR_HEIGHT,
            backgroundColor: '#f10f0f'
        });

        this.addText(`BOMBS ${this.powerState.maxBombs}X`, 13, POWER_BAR_HEIGHT / 2, {
            x: 40,
            align: 'left'
        });
        this.addText(`FLAMES ${this.powerState.flameLength}X`, 13, POWER_BAR_HEIGHT / 2, {
            x: 140,
            align: 'left'
        });
        this.addText(`SPEED ${speedLevel}X`, 13, POWER_BAR_HEIGHT / 2, {
            x: 240,
            align: 'left'
        });
    }

    drawHud() {
        this.addNode('game-hud', {
            left: 0,
            top: 0,
            width: this.config.width,
            height: this.config.boardOffsetY,
            backgroundColor: '#000000'
        });
        const speedLevel = this.getSpeedLevel();
        if (this.mode === 'multiplayer') {
            this.addText(`TIME ${Math.max(0, Math.ceil(this.timeLeft))}`, 14, 34, { x: 26, align: 'left' });
            this.addText(`ME ${this.getHudNickname()}`, 14, 34, { x: 150, align: 'left' });
            this.addText(`LIVES ${this.lives}`, 14, 34, { x: 350, align: 'left' });
            this.addText(`SCORE ${this.score}`, 14, 34, { x: 500, align: 'left' });
            this.addText(`STAGE ${this.stageIndex + 1}`, 14, 34, { x: 660, align: 'left' });
            this.addText(`PLAYERS ${this.multiplayer.getPlayerCount()}/${this.multiplayer.getMaxPlayers()}`, 14, 34, { x: 800, align: 'left' });
            this.drawPowerUpBox(speedLevel);
            return;
        }
        this.addText(`TIME ${Math.max(0, Math.ceil(this.timeLeft))}`, 16, 34, { x: 26, align: 'left' });
        this.addText(`SCORE ${this.score}`, 16, 34, { x: 240, align: 'left' });
        this.addText(`LIVES ${this.lives}`, 16, 34, { x: 500, align: 'left' });
        this.addText(`STAGE ${this.stageIndex + 1}`, 16, 34, { x: 720, align: 'left' });
        this.drawPowerUpBox(speedLevel);
    }

    getHudNickname() {
        const nickname = this.multiplayer.getOwnNickname() || 'PLAYER';
        return nickname.length > 10 ? `${nickname.slice(0, 10)}` : nickname;
    }

    drawPowerUpBox(speedLevel) {
        const bar = document.getElementById('powerup-bar');
        if (!bar) return;
        const next = `BOMBS ${this.powerState.maxBombs}x|FLAMES ${this.powerState.flameLength}x|SPEED ${speedLevel}x`;
        if (bar.dataset.last === next) return;
        const wasActive = bar.classList.contains('active');
        bar.dataset.last = next;
        bar.innerHTML = next.split('|').map(s => `<span>${s}</span>`).join('');
        bar.classList.add('active');
        if (!wasActive) {
            this.requestViewportFit();
        }
    }

    getSpeedLevel() {
        const speedIncrement = this.config.speedIncrement || 1;
        return Math.floor((this.powerState.speed - this.config.playerSpeed) / speedIncrement) + 1;
    }

    shouldDrawLocalPlayer() {
        if (this.state === 'spectating' || this.state === 'matchover') {
            return false;
        }
        return !(this.state === 'paused' && this.pauseReturnState === 'spectating');
    }

    drawPauseMenu() {
        const panel = {
            x: this.config.width / 2 - 170,
            y: this.config.height / 2 - 115,
            width: 340,
            height: 230
        };
        this.drawDimmer(0.78);
        this.drawPanel(panel);
        this.drawCenteredText('PAUSED', 28, panel.y + 54);
        this.drawButtonList(this.getPauseButtons(), this.pauseSelection, 18);
    }

    getPauseButtons() {
        const x = this.config.width / 2 - 105;
        const exitLabel = this.mode === 'multiplayer' ? 'QUIT' : 'RESTART';
        return [
            { label: 'CONTINUE', x, y: this.config.height / 2 - 26, width: 210, height: 42 },
            { label: exitLabel, x, y: this.config.height / 2 + 32, width: 210, height: 42 }
        ];
    }

    drawMatchOverPopup() {
        const seconds = Math.max(0, Math.ceil((this.matchRestartAt - Date.now()) / 1000));
        const panel = {
            x: this.config.width / 2 - 190,
            y: this.config.height / 2 - 130,
            width: 380,
            height: 260
        };
        this.drawDimmer(0.78);
        this.drawPanel(panel);
        this.drawCenteredText('ALL PLAYERS OUT', 22, panel.y + 56);
        this.drawCenteredText(`RESTART IN ${seconds}`, 16, panel.y + 92);
        this.drawButtonList(this.getMatchOverButtons(), this.matchOverSelection, 18);
    }

    getMatchOverButtons() {
        const x = this.config.width / 2 - 105;
        return [
            { label: 'WAIT', x, y: this.config.height / 2 - 6, width: 210, height: 42 },
            { label: 'QUIT', x, y: this.config.height / 2 + 52, width: 210, height: 42 }
        ];
    }

    drawCellBase(col, row) {
        const x = this.config.boardOffsetX + col * this.tileSize;
        const y = this.config.boardOffsetY + row * this.tileSize;
        this.addNode('tile floor', {
            left: x,
            top: y,
            width: this.tileSize,
            height: this.tileSize,
            backgroundColor: (col + row) % 2 === 0 ? '#1f8b00' : '#1d8400'
        });
        if (this.isHardWall(col, row)) {
            const wall = this.assets.hardWall;
            if (wall?.complete) {
                this.addImage(wall, x, y, this.tileSize, this.tileSize, 'tile hard-wall');
            }
            else {
                this.addNode('tile hard-wall fallback', {
                    left: x + 2,
                    top: y + 2,
                    width: this.tileSize - 4,
                    height: this.tileSize - 4,
                    backgroundColor: '#b9b9b9'
                });
            }
        }
    }

    drawSoftWalls() {
        const destroyedWalls = this.getDestroyedSoftWalls();
        for (const key of this.softWalls) {
            const cell = this.parseCellKey(key);
            const destroyed = destroyedWalls[key]?.destroyed;
            this.drawSprite(
                'softWall',
                cell.col,
                cell.row,
                `sprite softWall${destroyed ? ' destroyed' : ''}`
            );
        }
    }

    drawHiddenItems() {
        if (this.door.visible && !this.softWalls.has(this.cellKey(this.door.col, this.door.row))) {
            this.drawImageInCell(this.assets.door, this.door.col, this.door.row, 30);
        }
        for (const powerUp of this.powerUps) {
            if (this.softWalls.has(this.cellKey(powerUp.col, powerUp.row))) {
                continue;
            }
            this.drawImageInCell(this.getPowerUpImage(powerUp.type), powerUp.col, powerUp.row, 30);
        }
    }

    getPowerUpImage(type) {
        const powerUp = POWER_UP_REGISTRY[type];
        return powerUp ? this.assets[getPowerUpAssetKey(powerUp.type)] : null;
    }

    drawBomb(bomb) {
        const fuseClass = this.getBombFuseClasses()[this.getBombKey(bomb)] ?? this.getBombFuseClass(bomb);
        this.drawSprite('bomb', bomb.col, bomb.row, `sprite bomb ${fuseClass}`);
    }

    drawSprite(type, col, row, className = `sprite ${type}`) {
        const image = this.assets[type];
        const frameData = FRAME_DATA[type];
        const x = this.config.boardOffsetX + col * this.tileSize + 4;
        const y = this.config.boardOffsetY + row * this.tileSize + 4;
        if (image?.complete && frameData) {
            this.drawSpriteFrame(image, frameData, 0, x, y, 32, 32, className);
            return;
        }
        this.addNode(`${className} fallback`, {
            left: x,
            top: y,
            width: 32,
            height: 32,
            backgroundColor: type === 'bomb' ? '#111111' : '#a66b32'
        });
    }

    drawExplosion(col, row) {
        const x = this.config.boardOffsetX + col * this.tileSize;
        const y = this.config.boardOffsetY + row * this.tileSize;
        this.addNode('explosion horizontal', {
            left: x + 4,
            top: y + 12
        });
        this.addNode('explosion vertical', {
            left: x + 12,
            top: y + 4
        });
        this.addNode('explosion core', {
            left: x + 14,
            top: y + 14
        });
    }

    drawEnemy(enemy, time) {
        const frame = Math.floor(time / 180) % 3;
        const x = enemy.x - 16;
        const y = enemy.y - 16;
        const image = this.assets.enemy;
        if (image?.complete) {
            this.drawSpriteFrame(image, FRAME_DATA.enemy, frame, x, y, 32, 32, 'entity enemy');
            return;
        }
        this.addNode('entity enemy fallback', {
            left: enemy.x - 14,
            top: enemy.y - 14,
            width: 28,
            height: 28,
            backgroundColor: '#df4d70',
            borderRadius: '50%'
        });
    }

    drawRemotePlayers(time) {
        if (this.mode !== 'multiplayer') {
            return;
        }
        for (const remotePlayer of this.remotePlayers.values()) {
            if (!Number.isFinite(remotePlayer.x) || !Number.isFinite(remotePlayer.y)) {
                continue;
            }
            if (remotePlayer.dead) {
                const deathElapsed = time - (remotePlayer.deathStartedAt || time);
                if (remotePlayer.out && deathElapsed >= (remotePlayer.deathDurationMs || PLAYER_DEATH_ANIMATION_MS)) {
                    continue;
                }
                this.drawPlayerDeath(remotePlayer, time);
                this.drawNameTag(remotePlayer.nickname, remotePlayer.lives, remotePlayer.x, remotePlayer.y - 25);
                continue;
            }
            if (remotePlayer.out) {
                continue;
            }
            this.drawPlayerEntity(remotePlayer, time, true);
            this.drawNameTag(remotePlayer.nickname, remotePlayer.lives, remotePlayer.x, remotePlayer.y - 25);
        }
    }

    drawPlayerEntity(player, time, isRemote) {
        const dir = player.direction ?? 'down';
        const imageKey = `player${dir.charAt(0).toUpperCase()}${dir.slice(1)}`;
        const image = this.assets[imageKey];
        if (image?.complete) {
            const frameCount = this.getSpriteFrameCount(image, FRAME_DATA.player);
            const idleFrame = Math.min(PLAYER_IDLE_FRAME, frameCount - 1);
            const frame = player.moving
                ? Math.floor(time / PLAYER_WALK_FRAME_MS) % frameCount
                : idleFrame;
            const size = isRemote ? 32 : 34;
            const wrapper = this.addNode(`entity player${isRemote ? ' remote' : ''}`, {
                left: player.x - size / 2,
                top: player.y - 18,
                width: size,
                height: size,
                opacity: isRemote ? 0.82 : 1
            }, null, [
                this.createSpriteFrameNode(image, FRAME_DATA.player, frame, size, size)
            ]);
            const color = player.suitColor ||
                (this.mode === 'multiplayer'
                    ? this.getPlayerSuitColor(player.spawnIndex ?? this.multiplayer.getOwnSpawnIndex())
                    : '');
            if (color) {
                wrapper.children.push(h('div', {
                    className: 'player-tint',
                    style: { backgroundColor: color }
                }));
            }
            return;
        }
        this.addNode(`entity player fallback${isRemote ? ' remote' : ''}`, {
            left: player.x - 12,
            top: player.y - 16,
            width: 24,
            height: 32,
            backgroundColor: player.suitColor || (isRemote ? '#78d6ff' : '#ffffff'),
            opacity: isRemote ? 0.82 : 1
        });
    }

    drawPlayer(time) {
        const nickname = this.mode === 'multiplayer' ? this.multiplayer.getOwnNickname() : 'PLAYER';

        if (this.player.dead) {
            this.drawPlayerDeath(this.player, time);
            this.drawNameTag(nickname, this.lives, this.player.x, this.player.y - 25);
            return;
        }

        const flickerHidden = this.player.invincibleMs > 0 && Math.floor(time / 90) % 2 === 0;
        if (!flickerHidden) {
            this.drawPlayerEntity(this.player, time, false);
        }

        this.drawNameTag(nickname, this.lives, this.player.x, this.player.y - 25);
    }

    drawPlayerDeath(player, time) {
        const image = this.assets.playerDeath;
        const frameData = FRAME_DATA.playerDeath;
        const elapsed = Math.max(0, time - (player.deathStartedAt || time));
        const frameCount = image?.complete && frameData
            ? Math.max(1, Math.floor(image.naturalWidth / frameData.width))
            : 1;
        const frame = Math.min(frameCount - 1, Math.floor(elapsed / PLAYER_DEATH_FRAME_MS));
        const width = 34;
        const height = Math.round(width * frameData.height / frameData.width);

        if (image?.complete && frameData) {
            this.drawSpriteFrame(
                image,
                frameData,
                frame,
                player.x - width / 2,
                player.y - height + 18,
                width,
                height,
                'entity player death'
            );
            return;
        }

        const progress = Math.min(1, elapsed / (player.deathDurationMs || PLAYER_DEATH_ANIMATION_MS));
        this.addNode('entity player death fallback', {
            left: player.x - 17,
            top: player.y - 17,
            width: 34,
            height: 34,
            border: '3px solid #ffec4a',
            borderRadius: '50%',
            opacity: 1 - progress * 0.55,
            transform: `rotate(${progress * 120}deg) scale(${1 + progress * 0.2})`
        });
    }

    drawNameTag(name, lives, x, y) {
        const nickname = String(name || 'PLAYER').slice(0, 10).toUpperCase();
        const livesCount = Number.isFinite(lives) ? lives : this.config.startingLives;
        const label = `${nickname} ${livesCount}L`;
        const width = label.length * 7 + 10;
        this.addNode('name-tag', {
            left: x - width / 2,
            top: y - 8,
            width,
            height: 16
        }, label);
    }

    drawImageInCell(image, col, row, size) {
        const center = this.cellCenter(col, row);
        if (image?.complete) {
            this.addImage(image, center.x - size / 2, center.y - size / 2, size, size, 'cell-image');
        }
    }

    drawCenteredText(text, size, y) {
        this.addText(text, size, y);
    }

    drawOverlay(title, subtitle) {
        this.drawDimmer(0.72);
        this.drawCenteredText(title, 34, this.config.height / 2 - 24);
        this.drawCenteredText(subtitle, 16, this.config.height / 2 + 28);
    }

    addNode(className, style = {}, text = null, children = []) {
        const nodeChildren = text !== null ? [text, ...children] : children;
        const node = h(
            'div',
            {
                className,
                style: this.normalizeStyle(style)
            },
            nodeChildren
        );
        this.renderNodes.push(node);
        return node;
    }

    addImage(image, x, y, width, height, className) {
        const node = h('img', {
            className: className || 'game-image',
            src: image.src,
            alt: '',
            style: this.normalizeStyle({
                left: x,
                top: y,
                width,
                height
            })
        });
        this.renderNodes.push(node);
        return node;
    }

    addText(text, size, y, options = {}) {
        const align = options.align ?? 'center';
        const x = options.x ?? this.config.width / 2;
        const node = this.addNode('game-text', {
            left: x,
            top: y,
            fontSize: size,
            color: options.color ?? '#ffffff',
            textAlign: align,
            transform: align === 'center' ? 'translate(-50%, -50%)' : 'translateY(-50%)'
        }, text);
        if (align === 'left') {
            node.props.style.transformOrigin = 'left center';
        }
        return node;
    }

    drawDomButton(button, selected, fontSize) {
        this.addNode(`game-menu-button${selected ? ' selected' : ''}`, {
            left: button.x,
            top: button.y,
            width: button.width,
            height: button.height,
            fontSize
        }, button.label);
    }

    drawPanel(panel) {
        this.addNode('game-panel', {
            left: panel.x,
            top: panel.y,
            width: panel.width,
            height: panel.height
        });
    }

    drawDimmer(opacity) {
        this.addNode('game-dimmer', {
            left: 0,
            top: 0,
            width: this.config.width,
            height: this.config.height,
            backgroundColor: `rgba(0, 0, 0, ${opacity})`
        });
    }

    drawSpriteFrame(image, frameData, frame, x, y, width, height, className) {
        return this.addNode(className, {
            left: x,
            top: y,
            width,
            height
        }, null, [
            this.createSpriteFrameNode(image, frameData, frame, width, height)
        ]);
    }

    getSpriteFrameCount(image, frameData) {
        if (!image?.complete || !frameData?.width) {
            return 1;
        }
        return Math.max(1, Math.floor(image.naturalWidth / frameData.width));
    }

    createSpriteFrameNode(image, frameData, frame, width, height) {
        const scaleX = width / frameData.width;
        const scaleY = height / frameData.height;
        return h('div', {
            className: 'sprite-frame',
            style: {
                backgroundImage: `url("${image.src}")`,
                backgroundPosition: `${-frame * frameData.width * scaleX}px 0px`,
                backgroundRepeat: 'no-repeat',
                backgroundSize: `${image.naturalWidth * scaleX}px ${image.naturalHeight * scaleY}px`
            }
        });
    }

    normalizeStyle(style) {
        const unitless = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex']);
        return Object.fromEntries(Object.entries(style).map(([key, value]) => [
            key,
            typeof value === 'number' && !unitless.has(key) ? `${value}px` : String(value)
        ]));
    }

    getFreeCells() {
        const cells = [];
        for (let row = 1; row < this.config.rows - 1; row++) {
            for (let col = 1; col < this.config.columns - 1; col++) {
                if (!this.isHardWall(col, row)) {
                    cells.push({ col, row });
                }
            }
        }
        return cells;
    }

    isHardWall(col, row) {
        return col < 0 ||
            row < 0 ||
            col >= this.config.columns ||
            row >= this.config.rows ||
            col === 0 ||
            row === 0 ||
            col === this.config.columns - 1 ||
            row === this.config.rows - 1 ||
            (col % 2 === 0 && row % 2 === 0);
    }

    isCellBlocked(col, row, includeBombs) {
        if (this.isHardWall(col, row)) {
            return true;
        }
        if (this.softWalls.has(this.cellKey(col, row))) {
            return true;
        }
        return includeBombs &&
            this.bombs.some((bomb) => bomb.col === col && bomb.row === row);
    }

    isSafeStartCell(col, row) {
        return this.getActiveStartCells().some((start) => (
            Math.abs(col - start.col) + Math.abs(row - start.row) <= 2
        ));
    }

    entityTouchesCell(entity, cell) {
        const left = this.config.boardOffsetX + cell.col * this.tileSize;
        const top = this.config.boardOffsetY + cell.row * this.tileSize;
        const right = left + this.tileSize;
        const bottom = top + this.tileSize;
        return entity.x + entity.radius > left &&
            entity.x - entity.radius < right &&
            entity.y + entity.radius > top &&
            entity.y - entity.radius < bottom;
    }

    pixelToCell(x, y) {
        return {
            col: Math.floor((x - this.config.boardOffsetX) / this.tileSize),
            row: Math.floor((y - this.config.boardOffsetY) / this.tileSize)
        };
    }

    cellCenter(col, row) {
        return {
            x: this.config.boardOffsetX + col * this.tileSize + this.tileSize / 2,
            y: this.config.boardOffsetY + row * this.tileSize + this.tileSize / 2
        };
    }

    cellKey(col, row) {
        return `${col},${row}`;
    }

    parseCellKey(key) {
        const [col, row] = key.split(',').map(Number);
        return { col, row };
    }

    isValidCellKey(key) {
        return /^\d+,\d+$/.test(String(key));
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

async function loadImages(sources) {
    const entries = await Promise.all(Object.entries(sources).map(async ([key, src]) => {
        const image = new Image();
        await new Promise((resolve) => {
            image.onload = resolve;
            image.onerror = resolve;
            image.src = src;
        });
        return [key, image.naturalWidth > 0 ? image : null];
    }));
    return Object.fromEntries(entries);
}

function shuffle(items, random = Math.random) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

function randomDirection(random = Math.random) {
    const keys = Object.keys(DIRECTIONS);
    return keys[Math.floor(random() * keys.length)];
}

function createSeededRandom(seed) {
    let value = 2166136261;
    for (let index = 0; index < seed.length; index++) {
        value ^= seed.charCodeAt(index);
        value = Math.imul(value, 16777619);
    }
    return () => {
        value += 0x6D2B79F5;
        let next = value;
        next = Math.imul(next ^ (next >>> 15), next | 1);
        next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
        return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
}

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

export async function startBombermanGame(
    gameConfig = GAME_RUNTIME_CONFIG,
    monitorConfig = PERFORMANCE_MONITOR_CONFIG
) {
    const performanceMonitor = new PerformanceMonitor(monitorConfig);
    const game = new VanillaBombermanGame(gameConfig);
    await game.start();
    return { game, performanceMonitor };
}
