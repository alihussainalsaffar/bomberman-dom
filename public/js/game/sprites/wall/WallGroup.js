import { Physics } from '/js/vendor/phaser.esm.js';
// Sprites
import { Wall } from './Wall.js';
export class WallGroup extends Physics.Arcade.StaticGroup {
    constructor({ world, scene }) {
        super(world, scene);
        this.classType = Wall;
        this._setUpAnimations();
    }
    _setUpAnimations() {
        if (!this.scene.anims.exists('wall-explosion'))
            this.scene.anims.create({
                key: 'wall-explosion',
                frames: this.scene.anims.generateFrameNumbers('wall-explosion'),
                frameRate: 12
            });
    }
}
