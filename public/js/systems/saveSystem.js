import { SAVE_KEY } from '../config/constants.js';

export class SaveSystem {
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
        // clean up multiplayer without startNewGame, which would wipe the save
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
        this.stageIndex  = data.stageIndex  ?? 0;
        this.score       = data.score       ?? 0;
        this.lives       = data.lives       ?? this.config.startingLives;
        if (data.powerState) this.powerState = data.powerState;
        if (data.mapLayout)  this.mapLayout  = data.mapLayout;
        this.startStage(!!data.mapLayout);
        // startStage resets the timer, so restore it after
        if (data.timeLeft > 0) this.timeLeft = data.timeLeft;
    }

}
