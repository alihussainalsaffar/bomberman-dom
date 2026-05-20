import * as Phaser from '/js/vendor/phaser.esm.js';
// Managers
import { BaseEnemyMotion } from './BaseEnemyMotion.js';
/**
 * It's the most simple logic that uses any enemy like BALLOM, it just execute random movements
 */
export class FirstLevelEnemyMotion extends BaseEnemyMotion {
    constructor(player, enemyBody) {
        super(player, enemyBody);
    }
    computeNewDirection() {
        this.retracedMotions = 0;
        const index = Phaser.Math.RND.between(0, this.directions.length - 1);
        this.direction = this.directions[index];
    }
}
