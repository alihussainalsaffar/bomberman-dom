import { createApp, createStore, createElement } from '../framework/index.js';

function formatChatTime(date = new Date()) {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
}

export class MultiplayerClient {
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
        this.intentionalClose = false;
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
        return createElement(
            'div',
            { className: 'multiplayer-ui-frame' },
            this.renderNicknamePanel(),
            this.renderLobbyPanel(),
            this.renderPlayingChat()
        );
    }

    renderNicknamePanel() {
        return createElement(
            'div',
            { className: 'multiplayer-card', 'data-panel': 'nickname' },
            createElement('h2', {}, 'ENTER NICKNAME'),
            createElement(
                'form',
                {
                    'data-role': 'nickname-form',
                    className: 'multiplayer-form',
                    onSubmit: (event) => this.handleNicknameSubmit(event)
                },
                createElement('input', {
                    'data-role': 'nickname-input',
                    maxlength: '16',
                    autocomplete: 'off',
                    placeholder: 'NICKNAME'
                }),
                createElement('button', { type: 'submit' }, 'JOIN')
            ),
            createElement('p', { 'data-role': 'status' }, this.statusMessage)
        );
    }

    renderLobbyPanel() {
        return createElement(
            'div',
            { className: 'multiplayer-card', 'data-panel': 'lobby' },
            createElement(
                'div',
                { className: 'multiplayer-row' },
                createElement('strong', { 'data-role': 'counter' }, `${this.players.length} / ${this.maxPlayers}`)
            ),
            createElement('p', { 'data-role': 'lobby-status' }, this.lobbyStatusMessage || this.statusMessage),
            createElement(
                'ul',
                { 'data-role': 'player-list' },
                this.players.map((player) => {
                    const teamLabel = this.gameMode === '2v2' && Number.isFinite(player.teamIndex)
                        ? `T${player.teamIndex + 1} - `
                        : '';
                    return createElement(
                        'li',
                        { 'data-self': player.id === this.playerId ? 'true' : null },
                        `${teamLabel}${player.nickname} - ${player.lives} LIVES`
                    );
                })
            ),
            createElement(
                'div',
                { className: 'multiplayer-chat' },
                this.renderMessageList(),
                this.renderChatForm('TYPE MESSAGE')
            )
        );
    }

    renderPlayingChat() {
        return createElement(
            'div',
            { className: 'multiplayer-play-chat', 'data-panel': 'playing' },
            createElement(
                'div',
                { className: 'multiplayer-row' },
                createElement('strong', {}, 'CHAT'),
                createElement('span', { 'data-role': 'playing-counter' }, `${this.players.length} / ${this.maxPlayers}`)
            ),
            this.renderMessageList(),
            this.renderChatForm('MESSAGE')
        );
    }

    renderMessageList() {
        return createElement(
            'div',
            { 'data-role': 'messages', className: 'multiplayer-messages' },
            this.messages.map((message) => {
                const isOwnMessage = !message.system &&
                    (message.id === this.playerId || message.nickname === this.nickname);
                const className = message.system
                    ? 'multiplayer-message system'
                    : (isOwnMessage ? 'multiplayer-message own' : 'multiplayer-message');
                return createElement(
                    'div',
                    { className },
                    createElement('strong', {}, `${isOwnMessage ? 'ME' : message.nickname}: `),
                    createElement('span', {}, message.text),
                    message.time ? createElement('span', { className: 'msg-time' }, message.time) : null
                );
            })
        );
    }

    renderChatForm(placeholder) {
        return createElement(
            'form',
            {
                'data-role': 'chat-form',
                className: 'multiplayer-form',
                onSubmit: (event) => this.handleChatSubmit(event)
            },
            createElement('input', {
                'data-role': 'chat-input',
                maxlength: '180',
                autocomplete: 'off',
                placeholder
            }),
            createElement('button', { type: 'submit' }, 'SEND')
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
        this.intentionalClose = false;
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
            if (this.intentionalClose) {
                return;
            }
            if (this.screen === 'lobby' || this.screen === 'nickname') {
                this.handleUnexpectedDisconnect();
            }
        });
        this.socket.addEventListener('error', () => {
            this.setStatus('WEBSOCKET ERROR');
        });
    }

    disconnect() {
        if (this.socket && this.socket.readyState <= WebSocket.OPEN) {
            this.intentionalClose = true;
            this.socket.close();
        }
        this.socket = null;
    }

    handleUnexpectedDisconnect() {
        this.setStatus('CONNECTION LOST - RETURNING TO MENU');
        setTimeout(() => {
            this.disconnect();
            this.hide();
            this.game.mode = 'solo';
            this.game.state = 'menu';
            this.game.audio.playMusic('title');
        }, 2000);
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

        if (message.type === 'bombDetonate') {
            this.game.detonateSyncedBomb(message);
            return;
        }

        if (message.type === 'bombMove') {
            this.game.applyMultiplayerBombMove(message);
            return;
        }

        if (message.type === 'playerHit') {
            this.game.applyMultiplayerPlayerHit(message);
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
            if (!Array.isArray(this.players) || this.players.length === 0) {
                this.setStatus('CANNOT START - NO PLAYERS');
                return;
            }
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
            const waitElapsed = snapshot.waitElapsed;
            const statusText = `WAITING FOR PLAYER ${maxPlayers} - ${waitElapsed}`;
            console.log('Lobby wait timer', {
                waitElapsed,
                waitRemaining: snapshot.waitRemaining,
                countdownRemaining: snapshot.countdownRemaining,
                statusText
            });
            this.lobbyStatusMessage = statusText;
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

    sendBombDetonate(detonation) {
        this.send({ type: 'bombDetonate', ...detonation });
    }

    sendBombMove(move) {
        this.send({ type: 'bombMove', ...move });
    }

    sendPlayerHit(hit) {
        this.send({ type: 'playerHit', ...hit });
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
            system: Boolean(message.system),
            time: formatChatTime()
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
