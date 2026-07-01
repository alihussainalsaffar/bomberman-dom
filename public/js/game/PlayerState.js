import { PLAYER_DEATH_ANIMATION_MS, SAVE_KEY, STAGES } from '../config/constants.js';
import { POWER_UP_REGISTRY, POWER_UP_TYPES } from '../config/GameRuntimeConfig.js';

export class PlayerState {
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
            this.winnerName = this.multiplayer.getOwnNickname() || 'PLAYER';
            this.state = 'complete';
            return;
        }
      this.powerState = this._getDefaultPowerState();
            this.lives = this.config.startingLives;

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
}
