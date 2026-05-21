import { GameRulesControlManager } from './controls-manager/GameRulesControlManager.js';
import { PLAYER_STARTING_LIVES } from '../common/helpers/getInitialGameStage.js';
// Enums
import { LOCAL_STORAGE_KEYS_ENUM } from '../common/enums/LocalStorageKeysEnum.js';
import { GAME_STATUS_ENUM } from '../common/enums/GameStatusEnum.js';
export class SaveGameManager {
    constructor({ scene, gameStage, player, enemiesGroup, mapManager }) {
        Object.defineProperty(this, "_scene", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_gameStage", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_player", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_enemiesGroup", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_mapManager", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_controlsManager", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this._scene = scene;
        this._gameStage = gameStage;
        this._player = player;
        this._enemiesGroup = enemiesGroup;
        this._mapManager = mapManager;
        this._controlsManager = new GameRulesControlManager(scene);
    }
    /**
     * This method is static to allow be executed from any scene (like MainMenu) and get the last saved game instance
     * @returns instance of saved game
     */
    static getLoadedGame() {
        const state = localStorage.getItem(LOCAL_STORAGE_KEYS_ENUM.SAVED_GAME);
        if (state) {
            const savedGame = JSON.parse(state);
            if (savedGame?.gameStage) {
                const lives = Number(savedGame.gameStage.lives);
                savedGame.gameStage.lives = Number.isFinite(lives)
                    ? Math.min(lives, PLAYER_STARTING_LIVES)
                    : PLAYER_STARTING_LIVES;
            }
            return savedGame;
        }
        return null;
    }
    addControlsListener() {
        // If the player is dead this feature is disabled
        if (this._player.body?.enable &&
            this._controlsManager?.saveGameControl?.isDown) {
            // Add little label ...
            const tempText = this._scene.add
                .text(850, 22, 'SAVING GAME ...')
                .setFontFamily('"BitBold", "Tahoma"')
                .setFontSize(15)
                .setColor('white')
                .setStroke('black', 2.5)
                .setScrollFactor(0, 0);
            this._scene.time.addEvent({
                delay: 2000,
                callback: () => tempText.destroy(true),
                callbackScope: this
            });
            this._saveGame();
        }
    }
    /**
     * This method gather the necessary elements of the game to save in local storage
     */
    _saveGame() {
        const gameStage = { ...this._gameStage };
        gameStage.status = GAME_STATUS_ENUM.LOADED_GAME;
        const savedGame = {
            gameStage: gameStage,
            player: this._player.getSavedState(),
            enemies: this._enemiesGroup.getSavedState(),
            map: this._mapManager.getSavedState()
        };
        localStorage.setItem(LOCAL_STORAGE_KEYS_ENUM.SAVED_GAME, JSON.stringify(savedGame));
    }
}
