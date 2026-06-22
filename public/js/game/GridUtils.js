export class GridUtils {
    getFreeCells() {
        const cells = [];
        for (let row = 1; row < this.config.rows - 1; row++) {
            for (let col = 1; col < this.config.columns - 1; col++) {
                if (!this.isHardWall(col, row)) {
                    cells.push({ col, row });
                }
            }
        }
        return cells;
    }

    isHardWall(col, row) {
        return col < 0 ||
            row < 0 ||
            col >= this.config.columns ||
            row >= this.config.rows ||
            col === 0 ||
            row === 0 ||
            col === this.config.columns - 1 ||
            row === this.config.rows - 1 ||
            (col % 2 === 0 && row % 2 === 0);
    }

    isCellBlocked(col, row, includeBombs) {
        if (this.isHardWall(col, row)) {
            return true;
        }
        if (this.softWalls.has(this.cellKey(col, row))) {
            return true;
        }
        return includeBombs &&
            this.bombs.some((bomb) => bomb.col === col && bomb.row === row);
    }

    isSafeStartCell(col, row) {
        return this.getActiveStartCells().some((start) => (
            Math.abs(col - start.col) + Math.abs(row - start.row) <= 2
        ));
    }

    entityTouchesCell(entity, cell) {
        const left = this.config.boardOffsetX + cell.col * this.tileSize;
        const top = this.config.boardOffsetY + cell.row * this.tileSize;
        const right = left + this.tileSize;
        const bottom = top + this.tileSize;
        return entity.x + entity.radius > left &&
            entity.x - entity.radius < right &&
            entity.y + entity.radius > top &&
            entity.y - entity.radius < bottom;
    }

    pixelToCell(x, y) {
        return {
            col: Math.floor((x - this.config.boardOffsetX) / this.tileSize),
            row: Math.floor((y - this.config.boardOffsetY) / this.tileSize)
        };
    }

    cellCenter(col, row) {
        return {
            x: this.config.boardOffsetX + col * this.tileSize + this.tileSize / 2,
            y: this.config.boardOffsetY + row * this.tileSize + this.tileSize / 2
        };
    }

    cellKey(col, row) {
        return `${col},${row}`;
    }

    parseCellKey(key) {
        const [col, row] = key.split(',').map(Number);
        return { col, row };
    }

    isValidCellKey(key) {
        return /^\d+,\d+$/.test(String(key));
    }
}
