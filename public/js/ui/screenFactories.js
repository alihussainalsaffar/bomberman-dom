import { SAVE_KEY } from '../config/constants.js';
import { createMainMenuUI } from './MainMenuUI.js';
import { createSettingsUI } from './SettingsUI.js';
import { createPauseMenuUI } from './PauseMenuUI.js';
import { createGameOverUI } from './GameOverUI.js';
import { createGameWinUI } from './GameWinUI.js';
import { createLeaderboardUI } from './LeaderboardUI.js';

export class ScreenFactories {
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
            onLeaderboard: () => {
                this.mainMenuUI?.destroy();
                this.mainMenuUI = null;
                this.state = 'leaderboard';
            },
        });
    }

    _createSettingsUI() {
        return createSettingsUI({
            surface: this.surface,
            audio:   this.audio,
            monitor: this.performanceMonitor,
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

    _createGameWinUI() {
        const winnerName = this.winnerName || this.multiplayer.getOwnNickname() || 'PLAYER';
        return createGameWinUI({
            surface:     this.surface,
            winnerName,
            score:       this.score,
            results:     this.mode === 'multiplayer' ? this.matchResults : null,
            mode:        this.multiplayer.gameMode,
            onPlayAgain: () => {
                this.gameWinUI?.destroy();
                this.gameWinUI = null;
                this.audio.playMusic('title');
                this.state = 'menu';
                if (this.mode === 'multiplayer') {
                    this.multiplayer.hide();
                    this.multiplayer.disconnect();
                    this.mode = 'solo';
                }
            },
        });
    }

    _createLeaderboardUI() {
        return createLeaderboardUI({
            surface: this.surface,
            onBack:  () => {
                this.leaderboardUI?.destroy();
                this.leaderboardUI = null;
                this.state = 'menu';
            },
        });
    }

}
