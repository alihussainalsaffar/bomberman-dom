import { Scene } from '/js/vendor/phaser.esm.js';
/**
 * First scene to load
 */
export class Boot extends Scene {
    constructor() {
        super('Boot');
    }
    create() {
        this.scene.start('Preloader');
    }
}
