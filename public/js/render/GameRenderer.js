import {
  FRAME_DATA,
  PLAYER_DEATH_ANIMATION_MS,
  PLAYER_DEATH_FRAME_MS,
  PLAYER_IDLE_FRAME,
  PLAYER_WALK_FRAME_MS,
  getPowerUpAssetKey
} from '../config/constants.js';
import { POWER_UP_REGISTRY } from '../config/GameRuntimeConfig.js';
import { createElement } from '../framework/index.js';
import { formatClock, formatSecondsLeft } from '../utils/helpers.js';
import { createPowerUpBar } from '../ui/PowerUpBar.js';

export class GameRenderer {
    render(time) {
        this.beginRender(this.config.backgroundColor);
        try {
            if (!this.isMatchActive() && this.state !== 'gameover' && this.state !== 'complete') {
                this.hidePowerUpBox();
            }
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
            if (this.state === 'leaderboard') {
                if (!this.leaderboardUI) {
                    this.leaderboardUI = this._createLeaderboardUI();
                }
                return;
            }
            if (this.leaderboardUI) {
                this.leaderboardUI.destroy();
                this.leaderboardUI = null;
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
                // the lobby card fills the screen, so skip the backdrop art
                this.beginRender('#000000');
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
                if (!this.gameWinUI) {
                    this.gameWinUI = this._createGameWinUI();
                }
            } else if (this.gameWinUI) {
                this.gameWinUI.destroy();
                this.gameWinUI = null;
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
        // high enough that the centered nickname card never covers it
        this.drawTitle(40, 84);
        this.drawCenteredText(titleText, 26, 160);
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
        this.staticLayerNode = createElement('div', {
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
        this.mapDynamicLayerNode = createElement('div', {
            className: 'game-map-dynamic-layer',
            'aria-hidden': 'true'
        }, mapNodes);
        this.mapDynamicLayerDirty = false;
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
            this.addText(`TIME ${formatClock(this.timeLeft)}`, 14, 34, { x: 26, align: 'left' });
            this.addText(`ME ${this.getHudNickname()}`, 14, 34, { x: 150, align: 'left' });
            this.addText(`LIVES ${this.lives}`, 14, 34, { x: 350, align: 'left' });
            this.addText(`SCORE ${this.score}`, 14, 34, { x: 500, align: 'left' });
            this.addText(`STAGE ${this.stageIndex + 1}`, 14, 34, { x: 660, align: 'left' });
            this.addText(`PLAYERS ${this.multiplayer.getPlayerCount()}/${this.multiplayer.getMaxPlayers()}`, 14, 34, { x: 800, align: 'left' });
            this.drawPowerUpBox(speedLevel);
            return;
        }
        this.addText(`TIME ${formatClock(this.timeLeft)}`, 16, 34, { x: 26, align: 'left' });
        this.addText(`SCORE ${this.score}`, 16, 34, { x: 240, align: 'left' });
        this.addText(`LIVES ${this.lives}`, 16, 34, { x: 500, align: 'left' });
        this.addText(`STAGE ${this.stageIndex + 1}`, 16, 34, { x: 720, align: 'left' });
        this.drawPowerUpBox(speedLevel);
    }

    getHudNickname() {
        const nickname = this.multiplayer.getOwnNickname() || 'PLAYER';
        return nickname.length > 10 ? `${nickname.slice(0, 10)}` : nickname;
    }

    _getPowerUpBar() {
        if (!this.powerUpBar) {
            const root = document.getElementById('powerup-bar');
            if (!root) return null;
            this.powerUpBar = createPowerUpBar({
                root,
                onToggle: () => this.requestViewportFit(),
            });
        }
        return this.powerUpBar;
    }

    hidePowerUpBox() {
        this._getPowerUpBar()?.hide();
    }

    drawPowerUpBox(speedLevel) {
        const items = [
            `BOMBS ${this.powerState.maxBombs}x`,
            `FLAMES ${this.powerState.flameLength}x`,
            `SPEED ${speedLevel}x`,
        ];
        if (this.player?.ghost) {
            items.unshift(`GHOST ${formatSecondsLeft(this.player.ghostMs)}`);
        }
        const abilitySecs = (key) => formatSecondsLeft(this.powerState[key]);
        if (this.powerState.bombPass) items.push(`BOMB PASS ${abilitySecs('bombPassMs')}`);
        if (this.powerState.blockPass) items.push(`BLOCK PASS ${abilitySecs('blockPassMs')}`);
        if (this.powerState.bombPush) items.push(`PUSH ${abilitySecs('bombPushMs')}`);
        if (this.powerState.detonator) items.push(`DETONATOR ${abilitySecs('detonatorMs')}`);
        this._getPowerUpBar()?.show(items);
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
        const restartIn = formatSecondsLeft(this.matchRestartAt - Date.now());
        const panel = {
            x: this.config.width / 2 - 190,
            y: this.config.height / 2 - 130,
            width: 380,
            height: 260
        };
        this.drawDimmer(0.78);
        this.drawPanel(panel);
        this.drawCenteredText('ALL PLAYERS OUT', 22, panel.y + 56);
        const statusText = this.matchOverWaiting
            ? `WAITING FOR RESTART IN ${restartIn}`
            : `RESTART IN ${restartIn}`;
        this.drawCenteredText(statusText, 16, panel.y + 92);
        this.drawButtonList(this.getMatchOverButtons(), this.matchOverSelection, 18);
    }

    getMatchOverButtons() {
        const x = this.config.width / 2 - 105;
        if (this.matchOverWaiting) {
            return [
                { id: 'quit', label: 'QUIT', x, y: this.config.height / 2 + 22, width: 210, height: 42 }
            ];
        }
        return [
            { id: 'wait', label: 'WAIT', x, y: this.config.height / 2 - 6, width: 210, height: 42 },
            { id: 'quit', label: 'QUIT', x, y: this.config.height / 2 + 52, width: 210, height: 42 }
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
        const pushed = bomb.pushedUntil && performance.now() < bomb.pushedUntil ? ' pushed' : '';
        this.drawSprite('bomb', bomb.col, bomb.row, `sprite bomb ${fuseClass}${pushed}`);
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
            if (remotePlayer.ghost) {
                this.drawGhost(remotePlayer);
                this.drawNameTag(remotePlayer.nickname, remotePlayer.lives, remotePlayer.x, remotePlayer.y - 25);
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
                wrapper.children.push(createElement('div', {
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

    drawGhost(entity) {
        const image = this.assets.ghost;
        const size = 32;
        const ghostMs = Math.max(0, entity.ghostMs ?? 0);
        const expiring = ghostMs > 0 && ghostMs <= 5000;
        const spriteClass = `entity ghost-sprite${expiring ? ' expiring' : ''}`;
        if (ghostMs > 0) {
            this.drawGhostTimer(entity, ghostMs, expiring);
        }
        if (image?.complete) {
            this.addImage(image, entity.x - size / 2, entity.y - 20, size, size, spriteClass);
            return;
        }
        this.addNode(`${spriteClass} fallback`, {
            left: entity.x - 12,
            top: entity.y - 16,
            width: 24,
            height: 28,
            backgroundColor: 'rgba(244, 244, 255, 0.6)',
            borderRadius: '12px 12px 0 0'
        });
    }

    drawGhostTimer(entity, ghostMs, expiring) {
        this.addNode(`ghost-timer${expiring ? ' expiring' : ''}`, {
            left: entity.x - 16,
            top: entity.y - 44,
            width: 32,
            height: 12
        }, formatSecondsLeft(ghostMs));
    }

    drawPlayer(time) {
        const nickname = this.mode === 'multiplayer' ? this.multiplayer.getOwnNickname() : 'PLAYER';

        if (this.player.ghost) {
            this.drawGhost(this.player);
            this.drawNameTag(nickname, this.lives, this.player.x, this.player.y - 25);
            return;
        }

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
        const node = createElement(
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
        const node = createElement('img', {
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
        return createElement('div', {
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
}
