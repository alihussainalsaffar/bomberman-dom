
export class MessageState {
    showMessage(message, durationMs) {
        this.message = message;
        this.messageUntil = performance.now() + durationMs;
    }

    _getDefaultPowerState() {
        return {
            maxBombs: 1,
            flameLength: 1,
            speed: this.config.playerSpeed,
            bombPass: false,
            blockPass: false,
            bombPush: false,
            detonator: false
        };
    }

}
