import {
    GAME_CONTROLS_CONFIG,
    GAME_RUNTIME_CONFIG,
    PERFORMANCE_MONITOR_CONFIG
} from './config/GameRuntimeConfig.js';
import { PerformanceMonitor } from './performance/PerformanceMonitor.js';

const SAVE_KEY = '_bombermanJS_vanilla_save';
const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
};
const STAGES = [
    { enemies: 4 },
    { enemies: 5 },
    { enemies: 6 },
    { enemies: 7 },
    { enemies: 8 }
];
const POWER_UP_TYPES = ['bomb', 'flame', 'speed'];
const IMAGE_SOURCES = {
    title: '/game/images/menu-title.png',
    hardWall: '/game/map/hard-wall.png',
    softWall: '/game/sprites/wall/wall.png',
    player: '/game/sprites/player/walking.png',
    bomb: '/game/sprites/bomb/bomb.png',
    door: '/game/images/door.png',
    bombUp: '/game/images/power-up/bomb-up.png',
    fireUp: '/game/images/power-up/fire-up.png',
    speedUp: '/game/images/power-up/speed-up.png',
    enemy: '/game/sprites/enemies/ballom.png'
};
const FRAME_DATA = {
    player: { width: 16, height: 16 },
    bomb: { width: 17, height: 18 },
    enemy: { width: 16, height: 16 },
    softWall: { width: 16, height: 16 }
};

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
        this.players = [];
        this.messages = [];
        this.screen = 'hidden';
        this.outSent = false;
        this.root = document.createElement('section');
        this.root.id = 'multiplayer-ui';
        this.root.hidden = true;
        this.root.innerHTML = `
            <div class="multiplayer-card" data-panel="nickname">
                <h2>ENTER NICKNAME</h2>
                <form data-role="nickname-form" class="multiplayer-form">
                    <input data-role="nickname-input" maxlength="16" autocomplete="off" placeholder="NICKNAME" />
                    <button type="submit">JOIN</button>
                </form>
                <p data-role="status"></p>
            </div>

            <div class="multiplayer-card" data-panel="lobby">
                <div class="multiplayer-row">
                    <h2>WAITING ROOM</h2>
                    <strong data-role="counter">0 / 4</strong>
                </div>
                <p data-role="lobby-status">CONNECTING</p>
                <ul data-role="player-list"></ul>
                <div class="multiplayer-chat">
                    <div data-role="messages" class="multiplayer-messages"></div>
                    <form data-role="chat-form" class="multiplayer-form">
                        <input data-role="chat-input" maxlength="180" autocomplete="off" placeholder="TYPE MESSAGE" />
                        <button type="submit">SEND</button>
                    </form>
                </div>
            </div>

            <div class="multiplayer-play-chat" data-panel="playing">
                <div class="multiplayer-row">
                    <strong>CHAT</strong>
                    <span data-role="playing-counter">0 / 4</span>
                </div>
                <div data-role="messages" class="multiplayer-messages"></div>
                <form data-role="chat-form" class="multiplayer-form">
                    <input data-role="chat-input" maxlength="180" autocomplete="off" placeholder="MESSAGE" />
                    <button type="submit">SEND</button>
                </form>
            </div>
        `;
        this.game.container.appendChild(this.root);

        this.nicknameForm = this.root.querySelector('[data-role="nickname-form"]');
        this.nicknameInput = this.root.querySelector('[data-role="nickname-input"]');
        this.statusText = this.root.querySelector('[data-role="status"]');
        this.lobbyStatus = this.root.querySelector('[data-role="lobby-status"]');
        this.counter = this.root.querySelector('[data-role="counter"]');
        this.playingCounter = this.root.querySelector('[data-role="playing-counter"]');
        this.playerList = this.root.querySelector('[data-role="player-list"]');
        this.messageLists = [...this.root.querySelectorAll('[data-role="messages"]')];
        this.chatForms = [...this.root.querySelectorAll('[data-role="chat-form"]')];
        this.chatInputs = [...this.root.querySelectorAll('[data-role="chat-input"]')];

        this.nicknameForm.addEventListener('submit', (event) => {
            event.preventDefault();
            const nickname = this.nicknameInput.value.trim();
            if (!nickname) {
                this.setStatus('NICKNAME REQUIRED');
                this.nicknameInput.focus();
                return;
            }
            this.connect(nickname);
        });

        for (const form of this.chatForms) {
            form.addEventListener('submit', (event) => {
                event.preventDefault();
                const input = form.querySelector('[data-role="chat-input"]');
                this.sendChat(input.value);
            });
        }
    }

    showNickname() {
        this.disconnect();
        this.nickname = '';
        this.playerId = '';
        this.players = [];
        this.messages = [];
        this.outSent = false;
        this.renderMessages();
        this.setScreen('nickname');
        this.setStatus('');
        this.nicknameInput.value = '';
        requestAnimationFrame(() => this.nicknameInput.focus());
    }

    hide() {
        this.root.hidden = true;
        this.screen = 'hidden';
        delete this.game.container.dataset.multiplayer;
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
            this.send({ type: 'join', nickname });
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
            return;
        }

        if (message.type === 'lobby') {
            this.players = message.players ?? [];
            this.renderLobby(message);
            if (this.game.state !== 'playing') {
                this.game.state = 'lobby';
            }
            return;
        }

        if (message.type === 'chat') {
            this.addMessage(message);
            return;
        }

        if (message.type === 'start') {
            this.players = message.players ?? [];
            this.addMessage({ nickname: 'SYSTEM', text: 'GAME STARTED', system: true });
            this.game.startMultiplayerGame(this.players);
            return;
        }

        if (message.type === 'error') {
            this.setStatus(message.message ?? 'SERVER ERROR');
        }
    }

    renderLobby(snapshot) {
        const count = this.players.length;
        const maxPlayers = snapshot.maxPlayers ?? 4;
        const minPlayers = snapshot.minPlayers ?? 2;
        this.counter.textContent = `${count} / ${maxPlayers}`;
        this.playingCounter.textContent = `${count} / ${maxPlayers}`;

        if (snapshot.countdownRemaining !== null && snapshot.countdownRemaining !== undefined) {
            this.lobbyStatus.textContent = `GAME STARTS IN ${snapshot.countdownRemaining}`;
        }
        else if (count < minPlayers) {
            this.lobbyStatus.textContent = `WAITING FOR ${minPlayers - count} MORE PLAYER`;
        }
        else {
            this.lobbyStatus.textContent = `WAITING FOR PLAYER 4 - ${snapshot.waitRemaining}s`;
        }

        const items = this.players.map((player) => {
            const item = document.createElement('li');
            item.textContent = `${player.nickname} - ${player.lives} LIVES`;
            if (player.id === this.playerId) {
                item.dataset.self = 'true';
            }
            return item;
        });
        this.playerList.replaceChildren(...items);
    }

    showPlayingChat() {
        this.setScreen('playing');
        this.playingCounter.textContent = `${this.players.length} / 4`;
    }

    getPlayerCount() {
        return this.players.length;
    }

    sendChat(value) {
        const text = value.trim();
        if (!text) {
            return;
        }
        this.send({ type: 'chat', text });
        for (const input of this.chatInputs) {
            input.value = '';
        }
    }

    sendPlayerOut() {
        if (this.outSent) {
            return;
        }
        this.outSent = true;
        this.send({ type: 'playerOut' });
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
        for (const list of this.messageLists) {
            const rows = this.messages.map((message) => {
                const row = document.createElement('div');
                row.className = message.system ? 'multiplayer-message system' : 'multiplayer-message';
                const name = document.createElement('strong');
                const isOwnMessage = !message.system &&
                    (message.id === this.playerId || message.nickname === this.nickname);
                name.textContent = `${isOwnMessage ? 'ME' : message.nickname}: `;
                const text = document.createElement('span');
                text.textContent = message.text;
                row.append(name, text);
                return row;
            });
            list.replaceChildren(...rows);
            list.scrollTop = list.scrollHeight;
        }
    }

    setScreen(screen) {
        this.screen = screen;
        this.root.dataset.state = screen;
        this.game.container.dataset.multiplayer = screen;
        this.root.hidden = false;
    }

    setStatus(message) {
        this.statusText.textContent = message;
        this.lobbyStatus.textContent = message;
    }
}

class VanillaBombermanGame {
    constructor(config) {
        this.config = config;
        this.tileSize = config.tileSize;
        this.assets = {};
        this.input = new InputController(GAME_CONTROLS_CONFIG);
        this.canvas = document.createElement('canvas');
        this.canvas.width = config.width;
        this.canvas.height = config.height;
        this.canvas.tabIndex = 0;
        this.canvas.setAttribute('aria-label', 'Bomberman canvas game');
        this.ctx = this.canvas.getContext('2d');
        this.ctx.imageSmoothingEnabled = false;
        this.container = document.getElementById(config.parent);
        this.container.textContent = '';
        this.container.appendChild(this.canvas);
        this.canvas.addEventListener('pointerdown', (event) => {
            this.canvas.focus();
            if (this.state === 'paused') {
                this.handlePausePointer(event);
                return;
            }
            if (this.state === 'menu') {
                this.handleMenuPointer(event);
            }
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
        this.mode = 'solo';
        this.multiplayerPlayers = [];
        this.lastTime = 0;
        this.accumulator = 0;
        this.timeLeft = config.stageTimeSeconds;
        this.player = null;
        this.powerUps = [];
        this.door = null;
        this.powerState = this._getDefaultPowerState();
        this.multiplayer = new MultiplayerClient(this);
    }

    async start() {
        this.assets = await loadImages(IMAGE_SOURCES);
        this.state = 'menu';
        requestAnimationFrame((time) => this.loop(time));
    }

    loop(time) {
        const deltaMs = Math.min(time - (this.lastTime || time), 100);
        this.lastTime = time;
        this.update(deltaMs / 1000, time);
        this.render(time);
        requestAnimationFrame((nextTime) => this.loop(nextTime));
    }

    update(dt, time) {
        if (this.state === 'paused') {
            this.handlePauseInput();
            return;
        }

        if (this.state === 'menu') {
            this.handleMenuInput();
            return;
        }

        if (this.state === 'nickname' || this.state === 'lobby') {
            return;
        }

        if (this.state === 'gameover' || this.state === 'complete') {
            if (this.input.wasPressed(GAME_CONTROLS_CONFIG.start)) {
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

        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
            this.killPlayer('TIME OUT');
            return;
        }

        this.updatePlayer(dt);
        this.updateBombs(dt);
        this.updateExplosions(dt);
        this.updateEnemies(dt);
        this.checkPickups();
        this.checkDoor();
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
        this.multiplayerPlayers = [];
        this.multiplayer.hide();
        this.multiplayer.disconnect();
        this.startNewGame();
    }

    openMultiplayerNickname() {
        this.mode = 'multiplayer';
        this.state = 'nickname';
        this.input.clearPressed();
        this.multiplayer.showNickname();
    }

    startMultiplayerGame(players) {
        this.mode = 'multiplayer';
        this.multiplayerPlayers = players;
        this.lives = this.config.startingLives;
        this.multiplayer.showPlayingChat();
        this.startNewGame();
        this.showMessage('MULTIPLAYER READY', 1200);
    }

    startStage(keepMap) {
        this.timeLeft = this.config.stageTimeSeconds;
        if (!keepMap || !this.mapLayout) {
            this.mapLayout = this.createMapLayout();
        }
        this.resetAttempt();
        this.state = 'playing';
        this.showMessage(`STAGE ${this.stageIndex + 1}`, 1400);
        this.input.clearPressed();
    }

    handleMenuInput() {
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.up) ||
            this.input.wasPressed(GAME_CONTROLS_CONFIG.down)) {
            this.menuSelection = this.menuSelection === 0 ? 1 : 0;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.menuSelect) ||
            this.input.wasPressed(GAME_CONTROLS_CONFIG.start)) {
            this.activateMenuSelection();
        }
    }

    handleMenuPointer(event) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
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
        this.openMultiplayerNickname();
    }

    pauseGame() {
        this.state = 'paused';
        this.pauseSelection = 0;
        this.input.clearPressed();
    }

    resumeGame() {
        this.state = 'playing';
        this.input.clearPressed();
    }

    restartFromPause() {
        this.input.clearPressed();
        this.startNewGame();
    }

    handlePauseInput() {
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
            this.resumeGame();
            return;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.up) ||
            this.input.wasPressed(GAME_CONTROLS_CONFIG.down)) {
            this.pauseSelection = this.pauseSelection === 0 ? 1 : 0;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.start)) {
            if (this.pauseSelection === 0) {
                this.resumeGame();
                return;
            }
            this.restartFromPause();
        }
    }

    handlePausePointer(event) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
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

    resetAttempt() {
        const start = this.cellCenter(this.config.startCell.col, this.config.startCell.row);
        this.player = {
            x: start.x,
            y: start.y,
            radius: 13,
            speed: this.powerState.speed,
            direction: 'down',
            moving: false,
            invincibleMs: 1200
        };
        this.softWalls = new Set(this.mapLayout.softWalls);
        this.door = { ...this.mapLayout.door, visible: false };
        this.powerUps = [];
        this.bombs = [];
        this.explosions = [];
        this.enemies = this.createEnemies();
    }

    createMapLayout() {
        const free = this.getFreeCells().filter((cell) => !this.isSafeStartCell(cell.col, cell.row));
        shuffle(free);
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
        shuffle(free);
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
                direction: randomDirection(),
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
        this.moveCircle(this.player, dx * this.player.speed * dt, 0, false);
        this.moveCircle(this.player, 0, dy * this.player.speed * dt, false);
        for (const bomb of this.bombs) {
            if (bomb.ignorePlayer && !this.entityTouchesCell(this.player, bomb)) {
                bomb.ignorePlayer = false;
            }
        }
    }

    updateEnemies(dt) {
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
            if (distance(enemy, this.player) < enemy.radius + this.player.radius) {
                this.killPlayer('YOU DIED');
                return;
            }
        }
    }

    updateBombs(dt) {
        for (const bomb of this.bombs) {
            bomb.fuseMs -= dt * 1000;
        }
        const exploding = this.bombs.filter((bomb) => bomb.fuseMs <= 0);
        for (const bomb of exploding) {
            this.explodeBomb(bomb);
        }
    }

    updateExplosions(dt) {
        for (const explosion of this.explosions) {
            explosion.ttlMs -= dt * 1000;
        }
        this.explosions = this.explosions.filter((explosion) => explosion.ttlMs > 0);
    }

    placeBomb() {
        if (this.bombs.length >= this.powerState.maxBombs) {
            return;
        }
        const cell = this.pixelToCell(this.player.x, this.player.y);
        const key = this.cellKey(cell.col, cell.row);
        if (this.isHardWall(cell.col, cell.row) ||
            this.softWalls.has(key) ||
            this.bombs.some((bomb) => bomb.col === cell.col && bomb.row === cell.row)) {
            return;
        }
        this.bombs.push({
            col: cell.col,
            row: cell.row,
            fuseMs: this.config.bombFuseMs,
            ignorePlayer: true
        });
    }

    explodeBomb(bomb) {
        if (!this.bombs.includes(bomb)) {
            return;
        }
        this.bombs = this.bombs.filter((item) => item !== bomb);
        const cells = this.getExplosionCells(bomb.col, bomb.row);
        this.explosions.push({ cells, ttlMs: this.config.explosionMs });
        for (const cell of cells) {
            const key = this.cellKey(cell.col, cell.row);
            if (this.softWalls.delete(key)) {
                if (cell.col === this.door.col && cell.row === this.door.row) {
                    this.door.visible = true;
                } else {
                    this.maybeDropPowerUp(cell);
                }
            }
        }
        this.enemies = this.enemies.filter((enemy) => {
            if (cells.some((cell) => this.entityTouchesCell(enemy, cell))) {
                this.score += 100;
                return false;
            }
            return true;
        });
        for (const other of [...this.bombs]) {
            if (cells.some((cell) => cell.col === other.col && cell.row === other.row)) {
                other.fuseMs = 0;
            }
        }
        if (cells.some((cell) => this.entityTouchesCell(this.player, cell))) {
            this.killPlayer('YOU DIED');
        }
    }

    getExplosionCells(col, row) {
        const cells = [{ col, row }];
        for (const dir of Object.values(DIRECTIONS)) {
            for (let i = 1; i <= this.powerState.flameLength; i++) {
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
        if (this.state !== 'playing') {
            return;
        }
        if (this.player.invincibleMs > 0 && message !== 'TIME OUT') {
            return;
        }
        this.lives--;
        if (this.lives > 0) {
            this.showMessage(`${message} - ${this.lives} LEFT`, 1200);
            this.state = 'transition';
            this.transitionUntil = performance.now() + 900;
            this.transitionAction = () => this.startStage(true);
            return;
        }
        localStorage.removeItem(SAVE_KEY);
        if (this.mode === 'multiplayer') {
            this.multiplayer.sendPlayerOut();
        }
        this.state = 'gameover';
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
        this.applyPowerUp(powerUp.type);
        this.score += 250;
    }

    maybeDropPowerUp(cell) {
        if (Math.random() > this.config.powerUpDropChance) {
            return;
        }
        if (this.powerUps.some((powerUp) => powerUp.col === cell.col && powerUp.row === cell.row)) {
            return;
        }
        const type = POWER_UP_TYPES[Math.floor(Math.random() * POWER_UP_TYPES.length)];
        this.powerUps.push({ col: cell.col, row: cell.row, type });
    }

    applyPowerUp(type) {
        if (type === 'bomb') {
            this.powerState.maxBombs++;
        }
        if (type === 'flame') {
            this.powerState.flameLength++;
        }
        if (type === 'speed') {
            this.powerState.speed += 20;
            this.player.speed = this.powerState.speed;
        }
    }

    checkDoor() {
        if (!this.door.visible || this.enemies.length > 0) {
            return;
        }
        if (!this.entityTouchesCell(this.player, this.door)) {
            return;
        }
        this.score += Math.max(0, Math.floor(this.timeLeft)) * 10;
        this.stageIndex++;
        if (this.stageIndex >= STAGES.length) {
            localStorage.removeItem(SAVE_KEY);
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
            mapLayout: this.mapLayout
        }));
        this.showMessage('GAME SAVED', 900);
    }

    loadGame() {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) {
            this.showMessage('NO SAVED GAME', 900);
            return;
        }
        try {
            const save = JSON.parse(raw);
            this.stageIndex = save.stageIndex ?? 0;
            this.score = save.score ?? 0;
            this.lives = Math.min(save.lives ?? this.config.startingLives, this.config.startingLives);
            this.powerState = save.powerState ?? this._getDefaultPowerState();
            this.mapLayout = save.mapLayout ?? null;
            this.startStage(Boolean(this.mapLayout));
        }
        catch {
            localStorage.removeItem(SAVE_KEY);
            this.showMessage('SAVE BROKEN', 900);
        }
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
        this.ctx.fillStyle = this.config.backgroundColor;
        this.ctx.fillRect(0, 0, this.config.width, this.config.height);
        if (this.state === 'loading') {
            this.drawCenteredText('LOADING GAME ...', 24, this.config.height / 2);
            return;
        }
        if (this.state === 'menu') {
            this.renderMenu();
            return;
        }
        if (this.state === 'nickname') {
            this.renderMultiplayerBackdrop('MULTIPLAYER');
            return;
        }
        if (this.state === 'lobby') {
            this.renderMultiplayerBackdrop('WAITING ROOM');
            return;
        }
        this.renderGame(time);
        if (this.state === 'paused') {
            this.drawPauseMenu();
        }
        if (this.state === 'gameover') {
            this.drawOverlay('GAME OVER', 'Press Enter');
        }
        if (this.state === 'complete') {
            this.drawOverlay('YOU WIN', 'Press Enter');
        }
    }

    renderMenu() {
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(0, 0, this.config.width, this.config.height);
        const title = this.assets.title;
        if (title?.complete) {
            this.ctx.drawImage(title, this.config.width / 2 - 230, 120, 460, 92);
        }
        else {
            this.drawCenteredText('BOMBERMAN', 46, 165);
        }
        this.drawMenuButtons();
        if (this.message && performance.now() < this.messageUntil) {
            this.drawCenteredText(this.message, 14, 422);
        }
    }

    renderMultiplayerBackdrop(titleText) {
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(0, 0, this.config.width, this.config.height);
        const title = this.assets.title;
        if (title?.complete) {
            this.ctx.drawImage(title, this.config.width / 2 - 230, 72, 460, 92);
        }
        else {
            this.drawCenteredText('BOMBERMAN', 46, 116);
        }
        this.drawCenteredText(titleText, 26, 205);
    }

    drawMenuButtons() {
        const buttons = this.getMainMenuButtons();
        for (let index = 0; index < buttons.length; index++) {
            const button = buttons[index];
            const selected = index === this.menuSelection;
            this.ctx.fillStyle = selected ? '#bdbd16' : '#111111';
            this.ctx.fillRect(button.x, button.y, button.width, button.height);
            this.ctx.strokeStyle = selected ? '#ffffff' : '#777777';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(button.x, button.y, button.width, button.height);
            this.ctx.fillStyle = selected ? '#000000' : '#ffffff';
            this.ctx.font = '20px BitBold, monospace';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(button.label, button.x + button.width / 2, button.y + button.height / 2 + 1);
        }
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'alphabetic';
    }

    getMainMenuButtons() {
        const x = this.config.width / 2 - 145;
        return [
            { label: 'SOLO', x, y: 288, width: 290, height: 46 },
            { label: 'MULTIPLAYER', x, y: 350, width: 290, height: 46 }
        ];
    }

    renderGame(time) {
        this.ctx.fillStyle = '#1f8b00';
        this.ctx.fillRect(0, 0, this.config.width, this.config.height);
        this.drawHud();
        for (let row = 0; row < this.config.rows; row++) {
            for (let col = 0; col < this.config.columns; col++) {
                this.drawCellBase(col, row);
            }
        }
        this.drawHiddenItems();
        for (const key of this.softWalls) {
            const cell = this.parseCellKey(key);
            this.drawSprite('softWall', cell.col, cell.row, time);
        }
        for (const bomb of this.bombs) {
            this.drawSprite('bomb', bomb.col, bomb.row, time);
        }
        for (const explosion of this.explosions) {
            for (const cell of explosion.cells) {
                this.drawExplosion(cell.col, cell.row);
            }
        }
        for (const enemy of this.enemies) {
            this.drawEnemy(enemy, time);
        }
        this.drawPlayer(time);
        if (this.message && performance.now() < this.messageUntil) {
            this.drawCenteredText(this.message, 18, this.config.boardOffsetY + 24);
        }
    }

    drawHud() {
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(0, 0, this.config.width, this.config.boardOffsetY);
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = '16px BitBold, monospace';
        this.ctx.textAlign = 'left';
        this.ctx.fillText(`TIME ${Math.max(0, Math.ceil(this.timeLeft))}`, 26, 34);
        this.ctx.fillText(`SCORE ${this.score}`, 240, 34);
        this.ctx.fillText(`LIVES ${this.lives}`, 500, 34);
        this.ctx.fillText(`STAGE ${this.stageIndex + 1}`, 720, 34);
        if (this.mode === 'multiplayer') {
            this.ctx.fillText(`PLAYERS ${this.multiplayer.getPlayerCount()}/4`, 850, 34);
        }
    }

    drawPauseMenu() {
        const panel = {
            x: this.config.width / 2 - 170,
            y: this.config.height / 2 - 115,
            width: 340,
            height: 230
        };
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        this.ctx.fillRect(0, 0, this.config.width, this.config.height);
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(panel.x, panel.y, panel.width, panel.height);
        this.ctx.strokeStyle = '#bdbd16';
        this.ctx.lineWidth = 4;
        this.ctx.strokeRect(panel.x + 4, panel.y + 4, panel.width - 8, panel.height - 8);
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(panel.x + 12, panel.y + 12, panel.width - 24, panel.height - 24);
        this.drawCenteredText('PAUSED', 28, panel.y + 54);

        const buttons = this.getPauseButtons();
        for (let index = 0; index < buttons.length; index++) {
            const button = buttons[index];
            const selected = index === this.pauseSelection;
            this.ctx.fillStyle = selected ? '#bdbd16' : '#111111';
            this.ctx.fillRect(button.x, button.y, button.width, button.height);
            this.ctx.strokeStyle = selected ? '#ffffff' : '#777777';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(button.x, button.y, button.width, button.height);
            this.ctx.fillStyle = selected ? '#000000' : '#ffffff';
            this.ctx.font = '18px BitBold, monospace';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(button.label, button.x + button.width / 2, button.y + button.height / 2 + 1);
        }
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'alphabetic';
    }

    getPauseButtons() {
        const x = this.config.width / 2 - 105;
        return [
            { label: 'CONTINUE', x, y: this.config.height / 2 - 26, width: 210, height: 42 },
            { label: 'RESTART', x, y: this.config.height / 2 + 32, width: 210, height: 42 }
        ];
    }

    drawCellBase(col, row) {
        const x = this.config.boardOffsetX + col * this.tileSize;
        const y = this.config.boardOffsetY + row * this.tileSize;
        this.ctx.fillStyle = '#238c1f';
        this.ctx.fillRect(x, y, this.tileSize, this.tileSize);
        if (this.isHardWall(col, row)) {
            const wall = this.assets.hardWall;
            if (wall?.complete) {
                this.ctx.drawImage(wall, x, y, this.tileSize, this.tileSize);
            }
            else {
                this.ctx.fillStyle = '#b9b9b9';
                this.ctx.fillRect(x + 2, y + 2, this.tileSize - 4, this.tileSize - 4);
            }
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
        if (type === 'flame') {
            return this.assets.fireUp;
        }
        if (type === 'speed') {
            return this.assets.speedUp;
        }
        return this.assets.bombUp;
    }

    drawSprite(type, col, row, time) {
        const image = this.assets[type];
        const frameData = FRAME_DATA[type];
        const x = this.config.boardOffsetX + col * this.tileSize + 4;
        const y = this.config.boardOffsetY + row * this.tileSize + 4;
        if (image?.complete && frameData) {
            const frameCount = Math.max(1, Math.floor(image.naturalWidth / frameData.width));
            const frame = type === 'bomb'
                ? Math.floor(time / 150) % frameCount
                : 0;
            this.ctx.drawImage(image, frame * frameData.width, 0, frameData.width, frameData.height, x, y, 32, 32);
            return;
        }
        this.ctx.fillStyle = type === 'bomb' ? '#111111' : '#a66b32';
        this.ctx.fillRect(x, y, 32, 32);
    }

    drawExplosion(col, row) {
        const x = this.config.boardOffsetX + col * this.tileSize;
        const y = this.config.boardOffsetY + row * this.tileSize;
        this.ctx.fillStyle = 'rgba(255, 210, 65, 0.86)';
        this.ctx.fillRect(x + 4, y + 12, this.tileSize - 8, 16);
        this.ctx.fillRect(x + 12, y + 4, 16, this.tileSize - 8);
        this.ctx.fillStyle = 'rgba(255, 80, 30, 0.9)';
        this.ctx.fillRect(x + 14, y + 14, 12, 12);
    }

    drawEnemy(enemy, time) {
        const frame = Math.floor(time / 180) % 3;
        const x = enemy.x - 16;
        const y = enemy.y - 16;
        const image = this.assets.enemy;
        if (image?.complete) {
            this.ctx.drawImage(image, frame * 16, 0, 16, 16, x, y, 32, 32);
            return;
        }
        this.ctx.fillStyle = '#df4d70';
        this.ctx.beginPath();
        this.ctx.arc(enemy.x, enemy.y, 14, 0, Math.PI * 2);
        this.ctx.fill();
    }

    drawPlayer(time) {
        if (this.player.invincibleMs > 0 && Math.floor(time / 90) % 2 === 0) {
            return;
        }
        const framesByDirection = {
            left: [0, 1, 2],
            right: [3, 4, 5],
            down: [6, 7, 8],
            up: [9, 10, 11]
        };
        const frames = framesByDirection[this.player.direction] ?? framesByDirection.down;
        const frame = this.player.moving ? frames[Math.floor(time / 120) % frames.length] : frames[1];
        const image = this.assets.player;
        if (image?.complete) {
            this.ctx.drawImage(image, frame * 16, 0, 16, 16, this.player.x - 17, this.player.y - 18, 34, 34);
            return;
        }
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(this.player.x - 12, this.player.y - 16, 24, 32);
    }

    drawImageInCell(image, col, row, size) {
        const center = this.cellCenter(col, row);
        if (image?.complete) {
            this.ctx.drawImage(image, center.x - size / 2, center.y - size / 2, size, size);
        }
    }

    drawCenteredText(text, size, y) {
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = `${size}px BitBold, monospace`;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(text, this.config.width / 2, y);
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'alphabetic';
    }

    drawOverlay(title, subtitle) {
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        this.ctx.fillRect(0, 0, this.config.width, this.config.height);
        this.drawCenteredText(title, 34, this.config.height / 2 - 24);
        this.drawCenteredText(subtitle, 16, this.config.height / 2 + 28);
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
        const start = this.config.startCell;
        return Math.abs(col - start.col) + Math.abs(row - start.row) <= 2;
    }

    isNearCellCenter(x, y) {
        const cell = this.pixelToCell(x, y);
        const center = this.cellCenter(cell.col, cell.row);
        return Math.abs(x - center.x) < 3 && Math.abs(y - center.y) < 3;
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

    playerCellKey() {
        const cell = this.pixelToCell(this.player.x, this.player.y);
        return this.cellKey(cell.col, cell.row);
    }

    cellKey(col, row) {
        return `${col},${row}`;
    }

    parseCellKey(key) {
        const [col, row] = key.split(',').map(Number);
        return { col, row };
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

function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

function randomDirection() {
    const keys = Object.keys(DIRECTIONS);
    return keys[Math.floor(Math.random() * keys.length)];
}

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

new PerformanceMonitor(PERFORMANCE_MONITOR_CONFIG);
new VanillaBombermanGame(GAME_RUNTIME_CONFIG).start();
