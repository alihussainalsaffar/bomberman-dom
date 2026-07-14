import { SAVE_KEY, STAGES } from '../config/constants.js';

export class GameLifecycle {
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
        this.matchResults = null;
        this.matchOverWaiting = false;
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
        const isFinalStage = this.stageIndex === STAGES.length - 1;
        this.showMessage(
            isFinalStage
                ? (this.mode === 'multiplayer' ? 'FINAL STAGE - RACE TO THE DOOR' : 'FINAL STAGE')
                : `STAGE ${this.stageIndex + 1}`,
            1400
        );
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
        this.matchOverWaiting = false;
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
            this.matchResults = message.results ?? null;
            this.winnerName = winner;
            this.showMessage(`${winner} WINS`, 1800);
            this.state = 'complete';
            return;
        }

        if (message.stageIndex < this.stageIndex) {
            return;
        }

        this.stageIndex = message.stageIndex;
        this.multiplayerStageStartedAt = message.stageStartedAt || Date.now();
        this.mapLayout = null;
        this.createRemotePlayersFromLobby();
        this.powerState = this._getDefaultPowerState();
        // every stage is an independent round: everyone respawns with full
        // lives, including players who were out or spectating
        this.lives = this.config.startingLives;
        this.multiplayer.outSent = false;
        this.startStage(false);
        this.syncMultiplayerClock();
        this.showMessage(`${winner} WON STAGE ${clearedStage}`, 1600);
    }

    getStageWinnerText(message) {
        const resultWinners = message.results?.winners;
        if (message.complete && Array.isArray(resultWinners) && resultWinners.length > 0) {
            return resultWinners.filter(Boolean).join(' AND ');
        }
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

}
