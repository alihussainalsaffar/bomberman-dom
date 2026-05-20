import { Animations, Physics } from '/js/vendor/phaser.esm.js';
// Helpers
import PlayerControlsManager from '../../managers/controls-manager/PlayerControlsManager.js';
// Enums
import { PLAYER_DIRECTION_ENUM } from '../../common/enums/PlayerDirectionEnum.js';
import { GAME_STATUS_ENUM } from '../../common/enums/GameStatusEnum.js';
/**
 * This class represents the player with properties (powerUps, control keys, etc.)
 */
export class Player extends Physics.Arcade.Sprite {
    constructor({ scene, x, y, bombGroup, gameStage, savedGame }) {
        super(scene, x, y, 'bomberman-move');
        Object.defineProperty(this, "_direction", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_controlsManager", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_speed", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_hasWallPassPowerUp", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_hasBombPassPowerUp", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_hasFlamePassPowerUp", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_lastTilePassedPosition", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_savedGame", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_bombGroup", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this._direction = PLAYER_DIRECTION_ENUM.LEFT;
        this._speed = 150;
        this._hasWallPassPowerUp = false;
        this._hasBombPassPowerUp = false;
        this._hasFlamePassPowerUp = false;
        // Last tile passed: is a position taken from the "free positions" (MapManager)
        // With this value it makes easy where to put the bomb and control the explosion collisions ...
        this._lastTilePassedPosition = { x, y };
        this._bombGroup = bombGroup;
        this._savedGame = savedGame;
        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.setScale(2.0);
        // This line reduce the physics body, it is to reduce the friction when the player is walking
        this.setBodySize(this.width - 5, this.height);
        this._validateSavedPlayer(gameStage);
        this._setUpControls();
        this._setUpAnimations();
        // The camera follows always the player in the map
        this.scene.cameras.main.startFollow(this);
    }
    /**
     * This method set the position of the player if the stage is a saved game
     * @param gameStage instance of game stage
     */
    _validateSavedPlayer(gameStage) {
        if (gameStage.status === GAME_STATUS_ENUM.LOADED_GAME && this._savedGame) {
            const { player } = this._savedGame;
            this.setPosition(player.x, player.y);
        }
    }
    _setUpControls() {
        this._controlsManager = new PlayerControlsManager(this.scene);
    }
    _setUpAnimations() {
        this.anims.create({
            key: PLAYER_DIRECTION_ENUM.LEFT,
            frames: this.anims.generateFrameNumbers('bomberman-move', {
                frames: [0, 1, 2] // Take a look to the sprite to check what are these numbers ...
            }),
            frameRate: 10,
            repeat: -1
        });
        this.anims.create({
            key: PLAYER_DIRECTION_ENUM.RIGH,
            frames: this.anims.generateFrameNumbers('bomberman-move', {
                frames: [3, 4, 5]
            }),
            frameRate: 10,
            repeat: -1
        });
        this.anims.create({
            key: PLAYER_DIRECTION_ENUM.DOWN,
            frames: this.anims.generateFrameNumbers('bomberman-move', {
                frames: [6, 7, 8]
            }),
            frameRate: 10,
            repeat: -1
        });
        this.anims.create({
            key: PLAYER_DIRECTION_ENUM.UP,
            frames: this.anims.generateFrameNumbers('bomberman-move', {
                frames: [9, 10, 11]
            }),
            frameRate: 10,
            repeat: -1
        });
        this.anims.create({
            key: 'die',
            frames: this.anims.generateFrameNumbers('bomberman-dead'),
            frameRate: 8
        });
    }
    /**
     * This is a little workaround, it fix a problem when the "walking" audio is playing over and over
     * Using the approach of this.scene.sound.play() doesn't work well
     * @param key key of the audio to play
     */
    _playSoundByKey(key) {
        if (!this.scene.cache.audio.exists(key)) {
            return;
        }
        let sound = this.scene.sound.get(key);
        if (sound === null) {
            sound = this.scene.sound.add(key);
        }
        if (!sound.isPlaying) {
            sound.play({ volume: 0.4 });
        }
    }
    // Play animation or frame by movement (left, right, up, down)
    _playAnimationByKey(key, soundWalkingKey) {
        if (this._direction != key) {
            this.play(key);
            this._direction = key;
            return;
        }
        if (!this.anims.isPlaying)
            this.anims.nextFrame();
        this._playSoundByKey(soundWalkingKey);
    }
    addControlsListener() {
        if (this.body?.enable) {
            this.setVelocity(0);
            if (this._controlsManager?.cursorKeys?.right.isDown) {
                this.setVelocityX(this._speed);
                this._playAnimationByKey(PLAYER_DIRECTION_ENUM.RIGH, 'walking-x');
                return;
            }
            if (this._controlsManager?.cursorKeys?.left.isDown) {
                this.setVelocityX(-this._speed);
                this._playAnimationByKey(PLAYER_DIRECTION_ENUM.LEFT, 'walking-x');
                return;
            }
            if (this._controlsManager?.cursorKeys?.up.isDown) {
                this.setVelocityY(-this._speed);
                this._playAnimationByKey(PLAYER_DIRECTION_ENUM.UP, 'walking-y');
                return;
            }
            if (this._controlsManager?.cursorKeys?.down.isDown) {
                this.setVelocityY(this._speed);
                this._playAnimationByKey(PLAYER_DIRECTION_ENUM.DOWN, 'walking-y');
                return;
            }
            // Set up put bomb control
            if (this._controlsManager?.putBombControl?.isDown) {
                this._bombGroup.putBomb(this._lastTilePassedPosition.x, this._lastTilePassedPosition.y);
            }
            // Set up exploit bomb control
            if (this._controlsManager?.exploitBombControl?.isDown) {
                this._bombGroup.exploitNextBomb();
            }
            // Stop current animation to avoid infinite loop ("walking")
            if (this._direction != PLAYER_DIRECTION_ENUM.IDLE) {
                this.stop();
                this._direction = PLAYER_DIRECTION_ENUM.IDLE;
            }
        }
    }
    kill() {
        // Stop motion!
        this.setVelocity(0);
        // Disable events from colliders or overlaps
        this.disableBody(false);
        // Fix player to screen and also disable control keys
        this.setImmovable(true);
        this.scene.game.sound.stopAll();
        this.scene.sound.play('lose');
        this.play({
            key: 'die',
            hideOnComplete: true
        }).on(Animations.Events.ANIMATION_COMPLETE, () => {
            this.scene.sound.play('just-died');
        }, this);
    }
    /**
     * This method verifies if the player is on the center of tile
     * @param tile body of the tile
     * @returns if the center of the player is aligned or not
     */
    validateTileOverlap(tile) {
        if (tile.body && this.body) {
            const playerCenterX = Math.round(this.body.center.x);
            const playerCenterY = Math.round(this.body.center.y);
            const tileCenterX = Math.floor(tile.body.center.x);
            const tileCenterY = Math.floor(tile.body.center.y);
            const deltaX = Math.abs(playerCenterX - tileCenterX);
            const deltaY = Math.abs(playerCenterY - tileCenterY);
            return deltaX <= 10 && deltaY <= 10;
        }
        return false;
    }
    /**
     * This method returns the position of the player for local storage
     * @returns position in x, y
     */
    getSavedState() {
        return {
            x: this.body?.center.x ?? 0,
            y: this.body?.center.y ?? 0
        };
    }
    get speed() {
        return this._speed;
    }
    set speed(v) {
        this._speed = v;
    }
    get hasWallPassPowerUp() {
        return this._hasWallPassPowerUp;
    }
    set hasWallPassPowerUp(v) {
        this._hasWallPassPowerUp = v;
    }
    get hasBombPassPowerUp() {
        return this._hasBombPassPowerUp;
    }
    set hasBombPassPowerUp(v) {
        this._hasBombPassPowerUp = v;
    }
    get hasFlamePassPowerUp() {
        return this._hasFlamePassPowerUp;
    }
    set hasFlamePassPowerUp(v) {
        this._hasFlamePassPowerUp = v;
    }
    get lastTilePassedPosition() {
        return this._lastTilePassedPosition;
    }
    set lastTilePassedPosition(v) {
        this._lastTilePassedPosition = v;
    }
}
