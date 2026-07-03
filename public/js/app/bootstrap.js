import { GAME_RUNTIME_CONFIG, PERFORMANCE_MONITOR_CONFIG } from '../config/GameRuntimeConfig.js';
import { PerformanceMonitor } from '../performance/PerformanceMonitor.js';
import { loadSettings } from '../config/SettingsStore.js';
import { VanillaBombermanGame } from './VanillaBombermanGame.js';

export async function startBombermanGame(
    gameConfig = GAME_RUNTIME_CONFIG,
    monitorConfig = PERFORMANCE_MONITOR_CONFIG
) {
    const performanceMonitor = new PerformanceMonitor({
        ...monitorConfig,
        visible: loadSettings().perfOverlay
    });
    const game = new VanillaBombermanGame(gameConfig);
    game.performanceMonitor = performanceMonitor;
    await game.start();
    return { game, performanceMonitor };
}
