import { Input } from '/js/vendor/phaser.esm.js';
export class GameRulesControlManager {
    constructor(scene) {
        Object.defineProperty(this, "_saveGameControl", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this._setUpControls(scene);
    }
    _setUpControls(scene) {
        if (scene.input.keyboard) {
            this._saveGameControl = scene.input.keyboard.addKey(Input.Keyboard.KeyCodes.S);
        }
    }
    get saveGameControl() {
        return this._saveGameControl;
    }
}
