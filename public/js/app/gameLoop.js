import { GAME_CONTROLS_CONFIG } from '../config/GameRuntimeConfig.js';

export class GameLoop {
    loop(time) {
        const deltaMs = Math.min(time - (this.lastTime || time), 100);
        this.lastTime = time;
        this.update(deltaMs / 1000, time);
        this.render(time);
        requestAnimationFrame((nextTime) => this.loop(nextTime));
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
            this.handleSettingsInput();
            return;
        }

        if (this.state === 'leaderboard') {
            this.handleLeaderboardInput();
            return;
        }

        if (this.state === 'coop') {
            this.handleCoopInput();
            return;
        }

        if (this.state === 'nickname' || this.state === 'lobby') {
            // Escape backs out to the main menu
            if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
                this.quitMultiplayerToMenu();
            }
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
            // the win screen handles its own input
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
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.explodeBomb) &&
            this.powerState.detonator && !this.player?.ghost) {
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

        this.updateAbilityTimers(dt);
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
        // the world keeps running behind the pause overlay, so a ghost keeps expiring
        if (this.player?.ghost) {
            this.updateGhost(dt);
        }
        this.sendMultiplayerPlayerState(time);
    }

}
