import * as Phaser from '/js/vendor/phaser.esm.js';
import { Animations, Physics } from '/js/vendor/phaser.esm.js';
// Helpers
import { EnemyMotionFactory } from '../../managers/enemy-motion/EnemyMotionFactory.js';
import { ENEMY_DIRECTION_ENUM } from '../../common/enums/EnemyDirectionEnum.js';
/**
 * This class represents one enemy
 */
export class Enemy extends Physics.Arcade.Sprite {
    constructor({ scene, x, y, enemyData, hasTemporalShield, player }) {
        super(scene, x, y, enemyData.textureKey);
        Object.defineProperty(this, "_enemyData", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_player", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_animLeftKey", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_animRightKey", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_animDeadKey", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        // This shield is used when are generated enemies from the door
        Object.defineProperty(this, "_hasTemporalShield", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        // Offset of distance to reach
        Object.defineProperty(this, "_mapCrossroadOffset", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_lastCrossroadTouched", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_motionManager", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        scene.physics.add.existing(this);
        this._enemyData = enemyData;
        this._player = player;
        this._animLeftKey = `${this._enemyData.type}-left`;
        this._animRightKey = `${this._enemyData.type}-right`;
        this._animDeadKey = `${this._enemyData.type}-dead`;
        this._hasTemporalShield = hasTemporalShield;
        this._mapCrossroadOffset = 50;
        this._lastCrossroadTouched = { x, y };
        this.setScale(2.0);
        this._setUpTemporalShield();
    }
    /**
     * This method gives a blink to the sprite and avoid any explosion affects the sprite for a short time
     */
    _setUpTemporalShield() {
        if (this._hasTemporalShield) {
            const _temporalShieldTimer = new Phaser.Time.TimerEvent({
                delay: 100,
                repeat: 40,
                callback: () => {
                    const { repeatCount } = _temporalShieldTimer;
                    this.setVisible(!this.visible);
                    if (repeatCount <= 0) {
                        this.setVisible(true);
                        this._hasTemporalShield = false;
                    }
                },
                callbackScope: this
            });
            this.scene.time.addEvent(_temporalShieldTimer);
        }
    }
    _updateSpriteMotion(fromPosition) {
        if (this.body?.enable) {
            switch (this._motionManager?.direction) {
                case ENEMY_DIRECTION_ENUM.LEFT:
                    this.play(this._animLeftKey);
                    // It performs movement to a point X,Y
                    this.scene.physics.moveTo(this, fromPosition.x - this._mapCrossroadOffset, fromPosition.y, this._enemyData.velocity);
                    break;
                case ENEMY_DIRECTION_ENUM.RIGHT:
                    this.play(this._animRightKey);
                    this.scene.physics.moveTo(this, fromPosition.x + this._mapCrossroadOffset, fromPosition.y, this._enemyData.velocity);
                    break;
                case ENEMY_DIRECTION_ENUM.DOWN:
                    this.play(this._animLeftKey);
                    this.scene.physics.moveTo(this, fromPosition.x, fromPosition.y + this._mapCrossroadOffset, this._enemyData.velocity);
                    break;
                case ENEMY_DIRECTION_ENUM.UP:
                    this.play(this._animRightKey);
                    this.scene.physics.moveTo(this, fromPosition.x, fromPosition.y - this._mapCrossroadOffset, this._enemyData.velocity);
                    break;
                default:
                    break;
            }
        }
    }
    /**
     * This method is used to change the type of motion engine to move the enemy
     * @param type
     */
    setMotionManager(type) {
        this._motionManager = EnemyMotionFactory.getInstance({
            type,
            player: this._player,
            enemyBody: this.body
        });
    }
    dispatchMotion() {
        // Stop the motion ...
        this.setVelocity(0);
        if (this._lastCrossroadTouched) {
            // So important: Reset the enemy position according to the crossroad it's on
            // Otherwise it'll be a huge offset to detect the next crossroad
            // and the enemys will never execute a new movement
            this.setPosition(this._lastCrossroadTouched.x, this._lastCrossroadTouched.y);
            this._motionManager?.computeNewDirection();
            this._updateSpriteMotion({
                x: this._lastCrossroadTouched.x,
                y: this._lastCrossroadTouched.y
            });
        }
    }
    /**
     * This method is used when enemy collides with the map layer, soft wall or a bomb (to avoid stay quiet forever)
     */
    retraceMotion() {
        // Stop the motion ...
        this.setVelocity(0);
        if (this.body) {
            this._motionManager?.retraceMotion();
            this._updateSpriteMotion({
                x: this.body?.center.x,
                y: this.body?.center.y
            });
        }
    }
    /**
     * This method validates if the enemy is aligned with the center of a tile
     * @param tilePosition position X, Y of tile
     * @returns true if is aligned
     */
    validateCrossroadOverlap(tilePosition) {
        if (this._motionManager && this._lastCrossroadTouched)
            return this._motionManager.validateCrossroadOverlap({
                x: this._lastCrossroadTouched?.x,
                y: this._lastCrossroadTouched?.y
            }, tilePosition);
        return false;
    }
    kill() {
        this.disableBody(false);
        this.setImmovable(true);
        this.play(this._animDeadKey).once(Animations.Events.ANIMATION_COMPLETE, () => {
            this.play('destroy-enemy').once(Animations.Events.ANIMATION_COMPLETE, () => {
                if (this.body) {
                    // Show for a short time the points earned by the player ...
                    const rewardPoints = this.scene.add
                        .text(this.body?.center.x, this.body?.center.y, this.enemyData.rewardPoints.toString())
                        .setFontFamily('"BitBold", "Tahoma"')
                        .setFontSize(10)
                        .setColor('white')
                        .setStroke('black', 2.5);
                    this.scene.time.addEvent({
                        delay: 2000,
                        callback: () => rewardPoints.destroy(true),
                        callbackScope: this
                    });
                }
                this.destroy(true);
            });
        });
    }
    get enemyData() {
        return this._enemyData;
    }
    get lastCrossroadTouched() {
        return this._lastCrossroadTouched;
    }
    set lastCrossroadTouched(v) {
        this._lastCrossroadTouched = v;
    }
    get hasTemporalShield() {
        return this._hasTemporalShield;
    }
}
