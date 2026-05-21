import * as Phaser from '/js/vendor/phaser.esm.js';
import { Physics } from '/js/vendor/phaser.esm.js';
// Sprites
import { WallGroup } from '../sprites/wall/WallGroup.js';
import { Wall } from '../sprites/wall/Wall.js';
// Helpers
import getPlayerPowerUps from '../common/helpers/getPlayerPowerUps.js';
import getStagesData from '../common/helpers/getStagesData.js';
// Managers
import { WallBuilderManager } from './WallBuilderManager.js';
// Enums
import { GAME_STAGE_ENUM } from '../common/enums/GameStageEnum.js';
import { GAME_STATUS_ENUM } from '../common/enums/GameStatusEnum.js';
/**
 * This class build the map (use the tilemap and the soft walls)
 */
export class MapManager {
    constructor({ scene, world, gameStage, savedGame }) {
        Object.defineProperty(this, "_scene", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_world", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_map", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_mapLayer", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        // This manager performs the logic to put the soft walls
        Object.defineProperty(this, "_wallBuilderManager", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_wallsGroup", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_roads", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_crossroads", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        // Constants to use in a Random function
        Object.defineProperty(this, "_DEFAULT_MIN_WALLS", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "_DEFAULT_MAX_WALLS", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        // The power up is different per stage, it is used only by the player
        Object.defineProperty(this, "_powerUp", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        // The door is used to know when to win
        Object.defineProperty(this, "_door", {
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
        Object.defineProperty(this, "_gameStage", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this._scene = scene;
        this._world = world;
        this._gameStage = gameStage;
        this._savedGame = savedGame;
        this._DEFAULT_MIN_WALLS = 45;
        this._DEFAULT_MAX_WALLS = 60;
        this._scene.cameras.main.backgroundColor =
            Phaser.Display.Color.HexStringToColor('#1F8B00');
        this._createMap();
    }
    /**
     * This method create the layer map and put elements like soft walls, the door and powerup
     */
    _createMap() {
        const mapResult = this._createMapLayer();
        if (mapResult === null) {
            throw new Error('Map Layer is null to continue');
        }
        this._map = mapResult._map;
        this._mapLayer = mapResult._mapLayer;
        this._setUpWalls();
        this._setUpCrossroads();
        this._setUpSpecialObjects();
        this._storeInitialMapIfNeeded();
        this._setUpMusic();
        this._scene.cameras.main.setBounds(0, 0, this._map.widthInPixels, this._map.heightInPixels);
    }
    _createMapLayer() {
        const _map = this._scene.add.tilemap('world');
        const tilesMap = _map.addTilesetImage('tilemap');
        if (tilesMap) {
            const _mapLayer = _map.createLayer('Map', tilesMap);
            if (_mapLayer) {
                // Important: This line allows the sprites collide with the map layer
                _mapLayer.setCollisionByExclusion([-1]);
                return { _map, _mapLayer };
            }
        }
        return null;
    }
    /**
     * This method put the soft walls
     */
    _setUpWalls() {
        // Roads: positions saved in the tilemap, those are positions that follows only two ways
        const roads = this._map.objects.find((object) => object.name === 'Roads')?.objects ??
            [];
        // Crossroads: positions saved in the tilemap, those are positions that follows up to 4 ways
        const crossroads = this._map.objects.find((object) => object.name === 'Crossroads')
            ?.objects ?? [];
        const { minWalls, maxWalls } = this._getAverageWalls();
        // Use manager ...
        this._wallBuilderManager = new WallBuilderManager({
            roads,
            crossroads,
            minWalls,
            maxWalls
        });
        this._wallsGroup = new WallGroup({
            scene: this._scene,
            world: this._world
        });
        this._validateSavedWalls((x, y) => {
            this._wallsGroup.add(new Wall({
                scene: this._scene,
                x,
                y
            }), true);
        });
    }
    /**
     * This method put the soft walls,
     * But if the stage is loaded (game saved) it will take the walls in local storage
     * Otherwise it will put the walls using a particular way ...
     * @param addWallSpriteFn it's a callback, this function perform the action of put the sprite (soft wall) on the map
     */
    _validateSavedWalls(addWallSpriteFn) {
        const mapData = this._getMapData();
        if (mapData) {
            this._wallBuilderManager.buildWallsFromArray(mapData.walls ?? [], addWallSpriteFn);
        }
        else {
            this._wallBuilderManager.buildWalls(addWallSpriteFn);
        }
    }
    /**
     * This method checks if the stage is a bonus
     * Normally, a bonus stage doesn't have soft walls so that is returned 0 walls, otherwise is returned the default value
     * @returns the min and max of walls to put in the map
     */
    _getAverageWalls() {
        if (this._gameStage.stage === GAME_STAGE_ENUM.FINAL_BONUS) {
            return { minWalls: 0, maxWalls: 0 };
        }
        return {
            minWalls: this._DEFAULT_MIN_WALLS,
            maxWalls: this._DEFAULT_MAX_WALLS
        };
    }
    _setUpCrossroads() {
        this._crossroads = this._setUpTileGroup('Crossroads');
        this._roads = this._setUpTileGroup('Roads');
    }
    /**
     * This method convert an array of elements (x, y) of the tilemap to sprites
     * This is useful to save the roads and crossroads
     * @param key is the key of the array of objects of the tilemap
     * @returns a group of sprites
     */
    _setUpTileGroup(key) {
        const group = this._scene.physics.add.group();
        const gameObjects = this._map.createFromObjects(key, {
            classType: Physics.Arcade.Image
        });
        return group.addMultiple(gameObjects).setVisible(false).scaleXY(1.2, 1.2);
    }
    /**
     * This method assign the door and power up, the bonus stage doesn't have any of these ones
     */
    _setUpSpecialObjects() {
        if (this._gameStage.stage !== GAME_STAGE_ENUM.FINAL_BONUS) {
            this._setUpDoor();
            this._setUpPowerUp();
        }
    }
    _setUpDoor() {
        const position = this._getPositionByObject('door', 'hasDoor');
        this._door = this._scene.physics.add
            .image(position.x, position.y, 'door')
            .setScale(2.5)
            .setVisible(this._getVisibilityByObject('door'));
    }
    _setUpPowerUp() {
        // Pick powerup by stage
        const powerUpType = this._getPowerUp();
        const position = this._getPositionByObject('powerUp', 'hasPowerUp');
        this._powerUp = this._scene.physics.add
            .image(position.x, position.y, powerUpType.textureKey)
            .setScale(2.5)
            .setData('powerUpId', powerUpType.id)
            .setVisible(this._getVisibilityByObject('powerUp'));
    }
    /**
     * This method is used to get a free position of the map and place the door or powerup sprite
     * @param objectKey key of the saved game object, it's used to access the property
     * @param wallDataKey key that is used to mark a wall as the allocator of the door or powerup
     * @returns free position to being used by a sprite
     */
    _getPositionByObject(objectKey, wallDataKey) {
        const mapData = this._getMapData();
        const object = mapData?.[objectKey];
        if (object) {
            // If is a saved game the position of the element is taken first (from local storage)
            // If the element isn't visible it means there is a wall over
            if (!object.isVisible) {
                // Look up the wall with the position
                const wall = this.wallsGroup.getChildren().find((item) => {
                    const _item = item;
                    return (Math.floor(_item.body?.center.x ?? 0) === object.x &&
                        Math.floor(_item.body?.center.y ?? 0) === object.y);
                });
                if (wall) {
                    // Set the flag
                    wall.setData(wallDataKey, true);
                }
            }
            return { x: object.x, y: object.y };
        }
        // Pick random position
        const wall = this._pickSafeRndWall();
        wall.setData(wallDataKey, true);
        return { x: wall.x, y: wall.y };
    }
    /**
     * This method decides if the object is visible or not
     * @param objectKey key of the saved game object, it's used to access the property
     * @returns if is visible or not
     */
    _getVisibilityByObject(objectKey) {
        const object = this._getMapData()?.[objectKey];
        if (object) {
            return object.isVisible;
        }
        return false;
    }
    /**
     * This method pick the powerup id by stage
     * @returns Power Up Id
     */
    _getPowerUp() {
        const stages = getStagesData();
        const powerUps = getPlayerPowerUps();
        let stage = stages.find((item) => item.stage === this._gameStage.stage);
        if (stage === undefined) {
            stage = stages[0];
        }
        return powerUps.find((item) => item.id === stage.powerUp) ?? powerUps[0];
    }
    /**
     * This method get a random free position of the map to place the door or powerup
     * It also validates don't take any position taken before by any of the elements
     * @returns Sprite of wall
     */
    _pickSafeRndWall() {
        const indexTmp = Phaser.Math.RND.between(0, this.wallsGroup.getLength() - 1);
        const wall = this.wallsGroup.getChildren()[indexTmp];
        if (wall.getData('hasPowerUp') ||
            wall.getData('hasDoor')) {
            return this._pickSafeRndWall();
        }
        return wall;
    }
    _setUpMusic() {
        const stageSong = this._gameStage.stage === GAME_STAGE_ENUM.FINAL_BONUS
            ? 'bonus-theme'
            : 'stage-theme';
        this._scene.sound.play(stageSong, { loop: true, volume: 0.5 });
    }
    _getMapData() {
        if (this._gameStage.status === GAME_STATUS_ENUM.LOADED_GAME &&
            this._savedGame) {
            return this._savedGame.map;
        }
        return this._gameStage.map ?? null;
    }
    _storeInitialMapIfNeeded() {
        if (this._gameStage.stage === GAME_STAGE_ENUM.FINAL_BONUS) {
            return;
        }
        const mapData = this._getMapData();
        this._gameStage.map = mapData ?? this.getSavedState();
    }
    /**
     * This method returns the walls and elements positions for local storage
     * @returns object ready to being save in local storage
     */
    getSavedState() {
        return {
            walls: this.wallsGroup.getChildren().map((wall) => {
                const _wall = wall;
                return {
                    x: Math.round(_wall.body?.center.x ?? 0),
                    y: Math.round(_wall.body?.center.y ?? 0)
                };
            }),
            door: {
                x: Math.round(this.door.body?.center.x ?? 0),
                y: Math.round(this.door.body?.center.y ?? 0),
                isVisible: this.door.visible
            },
            powerUp: {
                x: Math.round(this.powerUp.body?.center.x ?? 0),
                y: Math.round(this.powerUp.body?.center.y ?? 0),
                isVisible: this.powerUp.visible
            }
        };
    }
    get map() {
        return this._map;
    }
    get mapLayer() {
        return this._mapLayer;
    }
    get wallsGroup() {
        return this._wallsGroup;
    }
    get crossroads() {
        return this._crossroads;
    }
    get roads() {
        return this._roads;
    }
    get wallBuilderManager() {
        return this._wallBuilderManager;
    }
    get door() {
        return this._door;
    }
    get powerUp() {
        return this._powerUp;
    }
}
