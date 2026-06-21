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
    speedIncrement: 20,
    enemyBaseSpeed: 44,
    bombFuseMs: 2000,
    explosionMs: 480,
    powerUpDropChance: 0.35,
    startCell: { col: 1, row: 1, direction: 'down' },
    multiplayerStartCells: [
        { col: 1, row: 1, direction: 'down' },
        { col: 23, row: 11, direction: 'up' },
        { col: 23, row: 1, direction: 'down' },
        { col: 1, row: 11, direction: 'up' }
    ]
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

export const POWER_UP_REGISTRY = {
  bomb: {
    type: 'bomb',
    label: 'Bomb Up',
    image: '/game/images/power-up/bomb-up.png',
    apply: (game) => {
      game.powerState.maxBombs++;
    }
  },
  flame: {
    type: 'flame',
    label: 'Fire Up',
    image: '/game/images/power-up/fire-up.png',
    apply: (game) => {
      game.powerState.flameLength++;
    }
  },
  speed: {
    type: 'speed',
    label: 'Speed Up',
    image: '/game/images/power-up/speed-up.png',
    apply: (game) => {
      game.powerState.speed += game.config.speedIncrement ?? GAME_RUNTIME_CONFIG.speedIncrement;
      if (game.player) {
        game.player.speed = game.powerState.speed;
      }
    }
  }
};

export const POWER_UP_TYPES = Object.keys(POWER_UP_REGISTRY);
