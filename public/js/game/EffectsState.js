import {
  BOMB_FUSE_CRITICAL_RATIO,
  BOMB_FUSE_WARNING_RATIO,
  SOFT_WALL_DESTROY_ANIMATION_MS
} from '../config/constants.js';

export class EffectsState {
    getDestroyedSoftWalls() {
        return this.softWallStore.getState().destroyedWalls ?? {};
    }

    isSoftWallDestroying(key) {
        return Boolean(this.getDestroyedSoftWalls()[key]);
    }

    markSoftWallDestroyed(cell, options = {}) {
        const key = this.cellKey(cell.col, cell.row);
        if (!this.softWalls.has(key) || this.isSoftWallDestroying(key)) {
            return null;
        }

        const now = performance.now();
        const destroyedWalls = this.getDestroyedSoftWalls();
        const record = {
            col: cell.col,
            row: cell.row,
            destroyed: true,
            destroyedAt: now,
            finishAt: now + SOFT_WALL_DESTROY_ANIMATION_MS,
            doorVisible: Boolean(options.doorVisible),
            powerUp: options.powerUp ?? null
        };

        this.softWallStore.update({
            destroyedWalls: {
                ...destroyedWalls,
                [key]: record
            }
        });

        return record;
    }

    mergeSoftWallDestruction(key, options = {}) {
        const destroyedWalls = this.getDestroyedSoftWalls();
        const record = destroyedWalls[key];
        if (!record) {
            return false;
        }

        const nextRecord = {
            ...record,
            doorVisible: record.doorVisible || Boolean(options.doorVisible),
            powerUp: record.powerUp ?? options.powerUp ?? null
        };

        if (nextRecord.doorVisible === record.doorVisible &&
            nextRecord.powerUp === record.powerUp) {
            return false;
        }

        this.softWallStore.update({
            destroyedWalls: {
                ...destroyedWalls,
                [key]: nextRecord
            }
        });

        return true;
    }

    processSoftWallDestructions(time) {
        const destroyedWalls = this.getDestroyedSoftWalls();
        for (const [key, record] of Object.entries(destroyedWalls)) {
            if (time >= record.finishAt) {
                this.finishSoftWallDestruction(key);
            }
        }
    }

    finishSoftWallDestruction(key) {
        const destroyedWalls = this.getDestroyedSoftWalls();
        const record = destroyedWalls[key];
        if (!record) {
            return;
        }

        this.softWalls.delete(key);

        if (record.doorVisible) {
            this.door.visible = true;
        }

        if (record.powerUp && !this.powerUps.some((powerUp) => (
            powerUp.col === record.powerUp.col && powerUp.row === record.powerUp.row
        ))) {
            this.powerUps.push({ ...record.powerUp });
        }

        const nextDestroyedWalls = { ...destroyedWalls };
        delete nextDestroyedWalls[key];
        this.softWallStore.update({ destroyedWalls: nextDestroyedWalls });
    }

    clearSoftWallDestructionState() {
        if (Object.keys(this.getDestroyedSoftWalls()).length > 0) {
            this.softWallStore.update({ destroyedWalls: {} });
        }
    }

    getBombFuseClasses() {
        return this.bombStore.getState().fuseClasses ?? {};
    }

    getBombKey(bomb) {
        return bomb.id ?? `${bomb.ownerId || 'solo'}:${bomb.col}:${bomb.row}`;
    }

    getBombFuseClass(bomb) {
        const fuseRatio = this.config.bombFuseMs > 0
            ? Math.max(0, bomb.fuseMs) / this.config.bombFuseMs
            : 0;
        if (fuseRatio <= BOMB_FUSE_CRITICAL_RATIO) {
            return 'fuse-critical';
        }
        if (fuseRatio <= BOMB_FUSE_WARNING_RATIO) {
            return 'fuse-warning';
        }
        return 'fuse-fresh';
    }

    syncBombFuseClasses() {
        const currentClasses = this.getBombFuseClasses();
        const nextClasses = {};
        let changed = false;

        for (const bomb of this.bombs) {
            const key = this.getBombKey(bomb);
            const fuseClass = this.getBombFuseClass(bomb);
            nextClasses[key] = fuseClass;
            if (currentClasses[key] !== fuseClass) {
                changed = true;
            }
        }

        for (const key of Object.keys(currentClasses)) {
            if (!(key in nextClasses)) {
                changed = true;
                break;
            }
        }

        if (changed) {
            this.bombStore.update({ fuseClasses: nextClasses });
        }
    }

    clearBombFuseState() {
        if (Object.keys(this.getBombFuseClasses()).length > 0) {
            this.bombStore.update({ fuseClasses: {} });
        }
    }

    scheduleRafAction(delayMs, action) {
        this.scheduledActions.push({
            runAt: performance.now() + delayMs,
            action
        });
    }

    runScheduledActions(time) {
        if (this.scheduledActions.length === 0) {
            return;
        }

        const pending = [];
        const ready = [];
        for (const item of this.scheduledActions) {
            if (time >= item.runAt) {
                ready.push(item);
            } else {
                pending.push(item);
            }
        }
        this.scheduledActions = pending;

        for (const item of ready) {
            item.action();
        }
    }
}
