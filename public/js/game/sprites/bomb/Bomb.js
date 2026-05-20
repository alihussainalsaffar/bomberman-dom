import { Physics } from '/js/vendor/phaser.esm.js';
export class Bomb extends Physics.Arcade.Sprite {
    constructor({ scene, x, y }) {
        super(scene, x, y, 'bomb');
        this.setScale(1.8);
        this._setUpAnimations();
        this.play('wait');
    }
    _setUpAnimations() {
        this.anims.create({
            key: 'wait',
            frames: this.anims.generateFrameNumbers('bomb'),
            frameRate: 3,
            repeat: -1
        });
    }
}
