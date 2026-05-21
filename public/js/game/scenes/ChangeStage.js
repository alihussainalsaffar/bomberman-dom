import * as Phaser from '/js/vendor/phaser.esm.js';
import { Scene } from '/js/vendor/phaser.esm.js';
// Helpers
import getInitialGameStage from '../common/helpers/getInitialGameStage.js';
// Enums
import { GAME_STATUS_ENUM } from '../common/enums/GameStatusEnum.js';
import { GAME_STAGE_ENUM } from '../common/enums/GameStageEnum.js';
/**
 * This scene is showed before the Game scene, it's the black screen ith white texts
 */
export class ChangeStage extends Scene {
    constructor() {
        super('ChangeStage');
        Object.defineProperty(this, "_gameStage", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
    }
    init(gameStage) {
        this._gameStage = gameStage;
    }
    create() {
        this.sound.stopAll();
        this.cameras.main.backgroundColor =
            Phaser.Display.Color.HexStringToColor('#000000');
        if (this._gameStage) {
            switch (this._gameStage?.status) {
                case GAME_STATUS_ENUM.START:
                    // This line is important to keep always the same data of the initial stage
                    this._gameStage = getInitialGameStage();
                    this._prepareUI({
                        text: this._getStageText(),
                        delay: 4,
                        soundKey: 'level-start',
                        sceneKey: 'Game'
                    });
                    break;
                case GAME_STATUS_ENUM.RESTART:
                    this._gameStage = {
                        ...getInitialGameStage(),
                        stage: this._gameStage.stage,
                        lives: this._gameStage.lives,
                        map: this._gameStage.map
                    };
                    this._prepareUI({
                        text: this._getStageText(),
                        delay: 4,
                        soundKey: 'level-start',
                        sceneKey: 'Game'
                    });
                    break;
                case GAME_STATUS_ENUM.LOADED_GAME:
                    this._prepareUI({
                        text: this._getStageText(),
                        delay: 4,
                        soundKey: 'level-start',
                        sceneKey: 'Game'
                    });
                    break;
                case GAME_STATUS_ENUM.GAME_OVER:
                    localStorage.clear();
                    this._prepareUI({
                        text: 'GAME OVER',
                        delay: 7,
                        soundKey: 'game-over',
                        sceneKey: 'MainMenu'
                    });
                    break;
                case GAME_STATUS_ENUM.NEXT_STAGE:
                    this._gameStage.stage++;
                    this._gameStage.map = null;
                    this._prepareUI({
                        text: this._getStageText(),
                        delay: 4,
                        soundKey: 'level-start',
                        sceneKey: 'Game'
                    });
                    break;
                case GAME_STATUS_ENUM.COMPLETED:
                    localStorage.clear();
                    this._prepareUI({
                        text: 'Amazing! \n Thanks for playing!',
                        delay: 10,
                        soundKey: 'level-complete',
                        sceneKey: 'MainMenu'
                    });
                    break;
                default:
                    break;
            }
        }
    }
    /**
     * This method prepares the text to show and the scene to execute after a delay
     * @param parameters data to prepare the scene
     */
    _prepareUI(parameters) {
        const { text, delay, soundKey } = parameters;
        this.add
            .text(this.cameras.main.centerX, this.cameras.main.centerY, text)
            .setFontFamily('"BitBold", "Tahoma"')
            .setFontSize(15)
            .setColor('white')
            .setStroke('black', 2.5)
            .setOrigin(0.5)
            .setAlign('center');
        this.sound.play(soundKey);
        const _sceneTimer = this.time.addEvent({
            delay: 1000,
            repeat: delay,
            callback: () => {
                const { repeatCount } = _sceneTimer;
                if (repeatCount <= 0) {
                    // Show new scene ...
                    this.scene.start(parameters.sceneKey, this._gameStage);
                }
            },
            callbackScope: this
        });
    }
    _getStageText() {
        if (this._gameStage?.stage === GAME_STAGE_ENUM.FINAL_BONUS) {
            return 'BONUS STAGE';
        }
        return `STAGE ${(this._gameStage?.stage ?? 0) + 1}`;
    }
}
