import { POWER_UP_REGISTRY } from './GameRuntimeConfig.js';

export const SAVE_KEY = '_bombermanJS_vanilla_save';
export const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
};
export const POWER_BAR_HEIGHT = 40;
export const STAGES = [
    { enemies: 4 },
    { enemies: 5 },
    { enemies: 6 },
    { enemies: 7 },
    { enemies: 8 }
];
export const PLAYER_SUIT_COLORS = ['#4bd7ff', '#ff4f78', '#f3d536', '#66e56e'];
export const PLAYER_DEATH_ANIMATION_MS = 700;
export const PLAYER_DEATH_FRAME_MS = 100;
export const PLAYER_WALK_FRAME_MS = 150;
export const PLAYER_IDLE_FRAME = 1;
export const REMOTE_PLAYER_SMOOTHING = 18;
export const REMOTE_PLAYER_SNAP_DISTANCE_TILES = 2;
export const SOFT_WALL_DESTROY_ANIMATION_MS = 360;
export const BOMB_FUSE_WARNING_RATIO = 0.55;
export const BOMB_FUSE_CRITICAL_RATIO = 0.25;

export function getPowerUpAssetKey(type) {
    return `powerUp_${type}`;
}

export const IMAGE_SOURCES = {
    title: '/game/images/menu-title.png',
    hardWall: '/game/map/hard-wall.png',
    softWall: '/game/sprites/wall/wall.png',
    playerLeft:  '/game/sprites/player/walking_left.png',
    playerRight: '/game/sprites/player/walking_right.png',
    playerDown:  '/game/sprites/player/walking_down.png',
    playerUp:    '/game/sprites/player/walking_up.png',
    playerDeath: '/game/sprites/player/killing.png',
    ghost: '/game/sprites/player/ghost.svg',
    bomb: '/game/sprites/bomb/bomb.png',
    door: '/game/images/door.png',
    ...Object.fromEntries(Object.values(POWER_UP_REGISTRY).map((powerUp) => [
        getPowerUpAssetKey(powerUp.type),
        powerUp.image
    ])),
    enemy: '/game/sprites/enemies/ballom.png'
};
export const FRAME_DATA = {
    player: { width: 16, height: 16 },
    playerDeath: { width: 16, height: 21 },
    bomb: { width: 17, height: 18 },
    enemy: { width: 16, height: 16 },
    softWall: { width: 16, height: 16 }
};
export const ENEMY_SYNC_STALE_MS = 1500;
