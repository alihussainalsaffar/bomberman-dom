import { createSeededRandom, shuffle } from '../utils/helpers.js';

export class MapFactory {
    getStageRandom(scope) {
        if (this.mode === 'multiplayer' && this.multiplayerSeed) {
            return createSeededRandom(`${this.multiplayerSeed}:${this.stageIndex}:${scope}`);
        }
        return Math.random;
    }

    createMapLayout() {
        const free = this.getFreeCells().filter((cell) => !this.isSafeStartCell(cell.col, cell.row));
        shuffle(free, this.getStageRandom('walls'));
        const wallCount = Math.min(60, Math.max(45, 45 + this.stageIndex * 3));
        const softWalls = free.slice(0, wallCount).map((cell) => this.cellKey(cell.col, cell.row));
        const hidden = softWalls.slice(10);
        return {
            softWalls,
            door: this.parseCellKey(hidden[0] ?? softWalls[0])
        };
    }

}
