import { GAME_CONTROLS_CONFIG } from '../config/GameRuntimeConfig.js';

export class FlowControl {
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
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.continueGame)) {
            this.mainMenuUI.triggerButton('continue');
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
            // only the mode select screen has a back button, so this
            // does nothing on the main screen
            this.mainMenuUI.triggerButton('back');
        }
    }

    handleSettingsInput() {
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
            this.settingsUI?.destroy();
            this.settingsUI = null;
            this.state = this.settingsCallerState || 'menu';
            this.input.clearPressed();
        }
    }

    handleLeaderboardInput() {
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.pause)) {
            this.leaderboardUI?.destroy();
            this.leaderboardUI = null;
            this.state = 'menu';
            this.input.clearPressed();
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
        const buttons = this.getMatchOverButtons();
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.up)) {
            this.matchOverSelection = (this.matchOverSelection + buttons.length - 1) % buttons.length;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.down)) {
            this.matchOverSelection = (this.matchOverSelection + 1) % buttons.length;
        }
        if (this.input.wasPressed(GAME_CONTROLS_CONFIG.start) ||
            this.input.wasPressed(GAME_CONTROLS_CONFIG.menuSelect)) {
            this.activateMatchOverButton(buttons[this.matchOverSelection]);
        }
    }

    handleMatchOverPointer(event) {
        const rect = this.surface.getBoundingClientRect();
        const scaleX = this.config.width / rect.width;
        const scaleY = this.config.height / rect.height;
        const x = (event.clientX - rect.left) * scaleX;
        const y = (event.clientY - rect.top) * scaleY;
        const buttons = this.getMatchOverButtons();
        const selectedIndex = buttons.findIndex((button) => (
            x >= button.x &&
            x <= button.x + button.width &&
            y >= button.y &&
            y <= button.y + button.height
        ));
        if (selectedIndex < 0) {
            return;
        }
        this.matchOverSelection = selectedIndex;
        this.activateMatchOverButton(buttons[selectedIndex]);
    }

    activateMatchOverButton(button) {
        if (button?.id === 'quit') {
            this.quitMultiplayerToMenu();
            return;
        }
        // WAIT locks into the waiting state; the server restart brings everyone back
        if (button?.id === 'wait' && !this.matchOverWaiting) {
            this.matchOverWaiting = true;
            this.matchOverSelection = 0;
            this.input.clearPressed();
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
}
