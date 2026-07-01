import { GAME_RUNTIME_CONFIG, PERFORMANCE_MONITOR_CONFIG } from '../config/GameRuntimeConfig.js';
import { PerformanceMonitor } from '../performance/PerformanceMonitor.js';
import { VanillaBombermanGame } from './VanillaBombermanGame.js';

export async function startBombermanGame(
    gameConfig = GAME_RUNTIME_CONFIG,
    monitorConfig = PERFORMANCE_MONITOR_CONFIG
) {
    const performanceMonitor = new PerformanceMonitor(monitorConfig);
    const game = new VanillaBombermanGame(gameConfig);
    await game.start();
    return { game, performanceMonitor };
}
