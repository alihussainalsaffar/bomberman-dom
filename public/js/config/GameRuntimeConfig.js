export const GAME_RUNTIME_CONFIG = {
    width: 1024,
    height: 580,
    parent: 'bomberman-container',
    backgroundColor: '#000000',
    targetFps: 60,
    tileSize: 40,
    boardOffsetX: 12,
    boardOffsetY: 60,
    columns: 25,
    rows: 13,
    startingLives: 3,
    stageTimeSeconds: 200,
    playerSpeed: 150,
    enemyBaseSpeed: 44,
    bombFuseMs: 2000,
    explosionMs: 480,
    powerUpDropChance: 0.35,
    startCell: { col: 1, row: 1 }
};

export const PERFORMANCE_MONITOR_CONFIG = {
    targetFps: GAME_RUNTIME_CONFIG.targetFps,
    hudUpdateMs: 500,
    dropThresholdRatio: 1.2,
    toggleKey: 'F3',
    visible: true
};

export const GAME_CONTROLS_CONFIG = {
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    putBomb: 'KeyX',
    explodeBomb: 'Space',
    saveGame: 'KeyS',
    pause: 'Escape',
    start: 'Enter',
    continueGame: 'KeyC',
    menuSelect: 'Enter'
};
