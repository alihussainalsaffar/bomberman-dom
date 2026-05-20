import { Animations, Physics } from '/js/vendor/phaser.esm.js';
export class Wall extends Physics.Arcade.Sprite {
    constructor({ scene, x, y }) {
        super(scene, x, y, 'wall', 0);
        this.setScale(2.5);
    }
    kill() {
        if (this.body?.enable) {
            this.disableBody(false);
            this.play('wall-explosion').once(Animations.Events.ANIMATION_COMPLETE, () => {
                this.destroy(true);
            });
        }
    }
}
