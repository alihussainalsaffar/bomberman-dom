import { Input } from '/js/vendor/phaser.esm.js';
class PlayerControlsManager {
    constructor(scene) {
        Object.defineProperty(this, "_cursorKeys", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_putBombControl", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_exploitBombControl", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this._setUpControls(scene);
    }
    _setUpControls(scene) {
        if (scene.input.keyboard) {
            this._cursorKeys = scene.input.keyboard.createCursorKeys();
            this._putBombControl = scene.input.keyboard.addKey(Input.Keyboard.KeyCodes.X);
            this._exploitBombControl = scene.input.keyboard.addKey(Input.Keyboard.KeyCodes.SPACE);
        }
    }
    get cursorKeys() {
        return this._cursorKeys;
    }
    get putBombControl() {
        return this._putBombControl;
    }
    get exploitBombControl() {
        return this._exploitBombControl;
    }
}
export default PlayerControlsManager;
