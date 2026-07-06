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
    abilityDurationMs: 20000,
    ghostDurationMs: 20000,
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
    weight: 4,
    apply: (game) => {
      game.powerState.maxBombs++;
    }
  },
  flame: {
    type: 'flame',
    label: 'Fire Up',
    image: '/game/images/power-up/fire-up.png',
    weight: 4,
    apply: (game) => {
      game.powerState.flameLength++;
    }
  },
  speed: {
    type: 'speed',
    label: 'Speed Up',
    image: '/game/images/power-up/speed-up.png',
    weight: 3,
    apply: (game) => {
      game.powerState.speed += game.config.speedIncrement ?? GAME_RUNTIME_CONFIG.speedIncrement;
      if (game.player) {
        game.player.speed = game.powerState.speed;
      }
    }
  },
  oneUp: {
    type: 'oneUp',
    label: '1 Up',
    image: '/game/images/power-up/one-up.svg',
    weight: 1,
    apply: (game) => {
      game.lives = Math.min(9, game.lives + 1);
    }
  },
  bombPass: {
    type: 'bombPass',
    label: 'Bomb Pass',
    image: '/game/images/power-up/bomb-pass.svg',
    weight: 2,
    apply: (game) => {
      game.grantTimedAbility('bombPass');
    }
  },
  blockPass: {
    type: 'blockPass',
    label: 'Block Pass',
    image: '/game/images/power-up/block-pass.svg',
    weight: 2,
    apply: (game) => {
      game.grantTimedAbility('blockPass');
    }
  },
  bombPush: {
    type: 'bombPush',
    label: 'Bomb Push',
    image: '/game/images/power-up/bomb-push.svg',
    weight: 2,
    apply: (game) => {
      game.grantTimedAbility('bombPush');
    }
  },
  detonator: {
    type: 'detonator',
    label: 'Detonator',
    image: '/game/images/power-up/detonator.svg',
    weight: 2,
    apply: (game) => {
      game.grantTimedAbility('detonator');
    }
  }
};

// weighted pick so rare drops like 1 Up stay rare
export function pickRandomPowerUpType(random = Math.random) {
  const entries = Object.values(POWER_UP_REGISTRY);
  const total = entries.reduce((sum, powerUp) => sum + (powerUp.weight ?? 1), 0);
  let roll = random() * total;
  for (const powerUp of entries) {
    roll -= powerUp.weight ?? 1;
    if (roll < 0) {
      return powerUp.type;
    }
  }
  return entries[entries.length - 1].type;
}

export const POWER_UP_TYPES = Object.keys(POWER_UP_REGISTRY);
