import { PLAYER_DEATH_ANIMATION_MS, SAVE_KEY, STAGES } from '../config/constants.js';
import { distance, formatCountdown } from '../utils/helpers.js';
import { POWER_UP_REGISTRY, pickRandomPowerUpType } from '../config/GameRuntimeConfig.js';

export class PlayerState {
    killPlayer(message) {
        if (!this.canPlayerLoseLife(message)) {
            return;
        }
        this.dropDeathPowerUp();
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
                this.becomeGhost();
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
        if (this.player.ghost) {
            return;
        }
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
        const type = pickRandomPowerUpType();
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
        if (this.player.ghost) {
            return;
        }
        if (!this.door.visible || this.stageAdvancePending) {
            return;
        }
        // PvP modes have no AI enemies: the door is active as soon as it is
        // uncovered; solo and co-op TEAM still require clearing every enemy
        if (this.enemiesEnabled() && this.enemies.length > 0) {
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
            this.winnerName = this.multiplayer.getOwnNickname() || 'PLAYER';
            this.state = 'complete';
            return;
        }
      this.powerState = this._getDefaultPowerState();
            this.lives = this.config.startingLives;

        this.startStage(false);
    }

    grantTimedAbility(type) {
        this.powerState[type] = true;
        this.powerState[`${type}Ms`] = this.config.abilityDurationMs ?? 20000;
    }

    updateAbilityTimers(dt) {
        const elapsed = dt * 1000;
        for (const type of ['bombPass', 'blockPass', 'bombPush', 'detonator']) {
            if (!this.powerState[type]) {
                continue;
            }
            const key = `${type}Ms`;
            let left = (this.powerState[key] ?? 0) - elapsed;
            // never expire while it would trap the player inside a wall or bomb
            if (left <= 0 && this.isAbilityExpiryBlocked(type)) {
                left = 250;
            }
            if (left <= 0) {
                this.powerState[type] = false;
                this.powerState[key] = 0;
            } else {
                this.powerState[key] = left;
            }
        }
    }

    isAbilityExpiryBlocked(type) {
        if (!this.player) {
            return false;
        }
        if (type === 'blockPass') {
            return this.circleCollides(this.player.x, this.player.y, this.player.radius, false, true);
        }
        if (type === 'bombPass') {
            return this.circleCollides(this.player.x, this.player.y, this.player.radius, true, false);
        }
        return false;
    }

    becomeGhost() {
        const ghostMs = this.config.ghostDurationMs ?? 20000;
        this.player.dead = false;
        this.player.ghost = true;
        this.player.ghostMs = ghostMs;
        this.player.moving = false;
        this.player.invincibleMs = 0;
        this.state = 'playing';
        this.input.clearPressed();
        this.showMessage(`GHOST - TOUCH A PLAYER IN ${formatCountdown(ghostMs)} TO REVIVE`, 2500);
        this.sendMultiplayerPlayerState(performance.now(), true);
    }

    updateGhost(dt) {
        const ghostMs = this.player.ghostMs ?? (this.config.ghostDurationMs ?? 20000);
        this.player.ghostMs = Math.max(0, ghostMs - dt * 1000);
        if (this.player.ghostMs <= 0) {
            this.ghostPermanentDeath();
            return;
        }
        for (const remote of this.remotePlayers.values()) {
            if (remote.out || remote.dead || remote.ghost || remote.lives <= 0) {
                continue;
            }
            if (distance(remote, this.player) < remote.radius + this.player.radius) {
                this.reviveFromGhost();
                return;
            }
        }
    }

    reviveFromGhost() {
        this.player.ghost = false;
        this.player.ghostMs = 0;
        this.lives = 1;
        this.player.invincibleMs = 1500;
        this.audio.playSound('powerUp');
        this.showMessage('REVIVED!', 1500);
        this.sendMultiplayerPlayerState(performance.now(), true);
    }

    ghostPermanentDeath() {
        const now = performance.now();
        this.player.ghost = false;
        this.player.ghostMs = 0;
        this.audio.playSound('died');
        this.showMessage('GHOST DESTROYED', 1500);
        this.startPlayerDeath(now);
        this.sendMultiplayerPlayerState(now, true);
        this.state = 'transition';
        this.transitionUntil = now + PLAYER_DEATH_ANIMATION_MS;
        this.transitionAction = () => {
            this.sendMultiplayerPlayerState(performance.now(), true);
            this.multiplayer.sendPlayerOut();
            this.state = 'spectating';
            this.input.clearPressed();
        };
    }

    dropDeathPowerUp() {
        const cell = this.pixelToCell(this.player.x, this.player.y);
        const key = this.cellKey(cell.col, cell.row);
        if (this.isHardWall(cell.col, cell.row) ||
            this.softWalls.has(key) ||
            this.powerUps.some((powerUp) => powerUp.col === cell.col && powerUp.row === cell.row)) {
            return;
        }
        const type = this.takeEarnedPowerUpType() ?? pickRandomPowerUpType();
        const powerUp = { col: cell.col, row: cell.row, type };
        this.powerUps.push(powerUp);
        this.invalidateMapDynamicLayer();
        if (this.mode === 'multiplayer') {
            this.multiplayer.sendMapUpdate({
                stageIndex: this.stageIndex,
                destroyedWalls: [],
                doorVisible: false,
                powerUps: [powerUp],
                removedPowerUps: []
            });
        }
    }

    takeEarnedPowerUpType() {
        const earned = [];
        if (this.powerState.maxBombs > 1) earned.push('bomb');
        if (this.powerState.flameLength > 1) earned.push('flame');
        if (this.powerState.speed > this.config.playerSpeed) earned.push('speed');
        if (this.powerState.bombPass) earned.push('bombPass');
        if (this.powerState.blockPass) earned.push('blockPass');
        if (this.powerState.bombPush) earned.push('bombPush');
        if (this.powerState.detonator) earned.push('detonator');
        if (earned.length === 0) {
            return null;
        }
        const type = earned[Math.floor(Math.random() * earned.length)];
        if (type === 'bomb') this.powerState.maxBombs--;
        if (type === 'flame') this.powerState.flameLength--;
        if (type === 'speed') {
            this.powerState.speed -= this.config.speedIncrement;
            if (this.player) this.player.speed = this.powerState.speed;
        }
        if (type === 'bombPass' || type === 'blockPass' || type === 'bombPush' || type === 'detonator') {
            this.powerState[type] = false;
            this.powerState[`${type}Ms`] = 0;
        }
        return type;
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
}
