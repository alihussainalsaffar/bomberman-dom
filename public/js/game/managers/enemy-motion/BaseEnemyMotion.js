import * as Phaser from '/js/vendor/phaser.esm.js';
// Enums
import { ENEMY_DIRECTION_ENUM } from '../../common/enums/EnemyDirectionEnum.js';
export class BaseEnemyMotion {
    constructor(player, enemyBody) {
        Object.defineProperty(this, "_player", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_enemyBody", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_direction", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_directions", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_retracedMotions", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_MAX_RETRACED_MOTIONS", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this._player = player;
        this._enemyBody = enemyBody;
        this._direction = ENEMY_DIRECTION_ENUM.LEFT;
        this._directions = [
            ENEMY_DIRECTION_ENUM.LEFT,
            ENEMY_DIRECTION_ENUM.RIGHT,
            ENEMY_DIRECTION_ENUM.UP,
            ENEMY_DIRECTION_ENUM.DOWN
        ];
        this._retracedMotions = 0;
        this._MAX_RETRACED_MOTIONS = 5;
    }
    computeNewDirection() {
        throw new Error('Method not implemented.');
    }
    _getOppositeDirection(direction) {
        switch (direction) {
            case ENEMY_DIRECTION_ENUM.LEFT:
                return ENEMY_DIRECTION_ENUM.RIGHT;
            case ENEMY_DIRECTION_ENUM.RIGHT:
                return ENEMY_DIRECTION_ENUM.LEFT;
            case ENEMY_DIRECTION_ENUM.UP:
                return ENEMY_DIRECTION_ENUM.DOWN;
            case ENEMY_DIRECTION_ENUM.DOWN:
                return ENEMY_DIRECTION_ENUM.UP;
            default:
                throw new Error('Direction type is invalid');
        }
    }
    /**
     * This method is used to get a random direction, but don't take the parameter
     * @param directionExcluded direction to don't take in account
     * @returns new direction
     */
    _getRndDirectionByExclusion(directionExcluded) {
        const newDirections = this._directions.filter((item) => item !== directionExcluded);
        const index = Phaser.Math.RND.between(0, newDirections.length - 1);
        return newDirections[index];
    }
    /**
     * This method take the current direction and set the opposite one, for example, the opposite of left is right and so on ...
     */
    retraceMotion() {
        const newDirection = this._getOppositeDirection(this._direction);
        // Is possible reach a limit, so is taken a different new direction
        if (this._retracedMotions >= this._MAX_RETRACED_MOTIONS) {
            this._direction = this._getRndDirectionByExclusion(newDirection);
            this._retracedMotions = 0;
            return;
        }
        if (newDirection !== undefined) {
            this._direction = newDirection;
            this._retracedMotions++;
        }
    }
    validateCrossroadOverlap(enemyPosition, tilePosition) {
        // If we are performig or even calculating the new direction of the enemy it should be immovable
        // This is to avoid execute the rest of the logic in this scenario
        if (this._enemyBody?.velocity.x === 0 && this._enemyBody?.velocity.y === 0)
            return false;
        const enemyCrossroadPos = {
            x: enemyPosition.x ?? 0,
            y: enemyPosition.y ?? 0
        };
        // This is to avoid change the direction multiple times if the enemy is on the same crossroad
        // so that I save the last crossroad passed to verify
        if (tilePosition &&
            tilePosition.x === enemyCrossroadPos?.x &&
            tilePosition.y === enemyCrossroadPos?.y)
            return false;
        const enemyPos = {
            x: this._enemyBody?.center.x ?? 0,
            y: this._enemyBody?.center.y ?? 0
        };
        // This validation asserts the enemy reaches the approximately x, y position of the crossroad
        // If this is true so we can tell to the enemy perform a new or the same movement (direction)
        // Note: Is important to keep an offset between distances,
        // the reason is because compare enemy.body.center.x === tile.body.center.x isn't gonna be always true
        const enemyCenterX = Math.round(enemyPos.x);
        const enemyCenterY = Math.round(enemyPos.y);
        const tileCenterX = Math.floor(tilePosition.x);
        const tileCenterY = Math.floor(tilePosition.y);
        const deltaX = Math.abs(enemyCenterX - tileCenterX);
        const deltaY = Math.abs(enemyCenterY - tileCenterY);
        return deltaX <= 5 && deltaY <= 5;
    }
    get direction() {
        return this._direction;
    }
    set direction(v) {
        this._direction = v;
    }
    get directions() {
        return this._directions;
    }
    get retracedMotions() {
        return this._retracedMotions;
    }
    set retracedMotions(v) {
        this._retracedMotions = v;
    }
    get player() {
        return this._player;
    }
    get enemyBody() {
        return this._enemyBody;
    }
}
