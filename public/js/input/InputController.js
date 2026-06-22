export class InputController {
    constructor(bindings) {
        this.bindings = bindings;
        this.down = new Set();
        this.pressed = new Set();
        this._onKeyDown = (event) => {
            if (this._shouldCapture(event)) {
                event.preventDefault();
            }
            if (!this.down.has(event.code)) {
                this.pressed.add(event.code);
            }
            this.down.add(event.code);
        };
        this._onKeyUp = (event) => {
            this.down.delete(event.code);
        };
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    isDown(code) {
        return this.down.has(code);
    }

    wasPressed(code) {
        if (!this.pressed.has(code)) {
            return false;
        }
        this.pressed.delete(code);
        return true;
    }

    clearPressed() {
        this.pressed.clear();
    }

    _shouldCapture(event) {
        const tagName = event.target?.tagName;
        if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'BUTTON') {
            return false;
        }
        const code = event.code;
        return Object.values(this.bindings).includes(code);
    }
}
