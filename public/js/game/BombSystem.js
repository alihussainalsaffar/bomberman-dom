import { DIRECTIONS } from '../config/constants.js';

export class BombSystem {
    updateBombs(dt) {
        for (const bomb of this.bombs) {
            bomb.fuseMs -= dt * 1000;
        }
        const exploding = this.bombs.filter((bomb) => bomb.fuseMs <= 0);
        for (const bomb of exploding) {
            this.explodeBomb(bomb);
        }
        this.syncBombFuseClasses();
    }

    updateExplosions(dt) {
        for (const explosion of this.explosions) {
            explosion.ttlMs -= dt * 1000;
        }
        this.explosions = this.explosions.filter((explosion) => explosion.ttlMs > 0);
    }

    placeBomb() {
        if (this.player.ghost) {
            return;
        }
        if (this.getOwnBombCount() >= this.powerState.maxBombs) {
            return;
        }
        const cell = this.pixelToCell(this.player.x, this.player.y);
        const key = this.cellKey(cell.col, cell.row);
        if (this.isHardWall(cell.col, cell.row) ||
            this.softWalls.has(key) ||
            this.bombs.some((bomb) => bomb.col === cell.col && bomb.row === cell.row)) {
            return;
        }
        if (this.mode === 'multiplayer') {
            this.multiplayer.sendBombPlace({
                stageIndex: this.stageIndex,
                col: cell.col,
                row: cell.row,
                fuseMs: this.config.bombFuseMs,
                flameLength: this.powerState.flameLength
            });
            return;
        }
        this.bombs.push({
            col: cell.col,
            row: cell.row,
            fuseMs: this.config.bombFuseMs,
            flameLength: this.powerState.flameLength,
            ownerId: '',
            ignorePlayer: true
        });
        this.syncBombFuseClasses();
        this.audio.playSound('putBomb');
    }

    getOwnBombCount() {
        if (this.mode !== 'multiplayer') {
            return this.bombs.length;
        }
        return this.bombs.filter((bomb) => bomb.ownerId === this.multiplayer.playerId).length;
    }

    isOwnBomb(bomb) {
        return this.mode !== 'multiplayer' || bomb.ownerId === this.multiplayer.playerId;
    }

    addSyncedBomb(message) {
        if (this.mode !== 'multiplayer' || message.stageIndex !== this.stageIndex) {
            return;
        }
        if (this.bombs.some((bomb) => bomb.id === message.id)) {
            return;
        }
        const key = this.cellKey(message.col, message.row);
        if (this.isHardWall(message.col, message.row) ||
            this.softWalls.has(key) ||
            this.bombs.some((bomb) => bomb.col === message.col && bomb.row === message.row)) {
            return;
        }
        const elapsed = Math.max(0, Date.now() - (message.placedAt || Date.now()));
        this.bombs.push({
            id: message.id,
            ownerId: message.ownerId,
            col: message.col,
            row: message.row,
            fuseMs: Math.max(0, (message.fuseMs ?? this.config.bombFuseMs) - elapsed),
            flameLength: this.normalizeBombFlameLength(message.flameLength),
            ignorePlayer: message.ownerId === this.multiplayer.playerId
        });
        this.syncBombFuseClasses();
    }

    tryPushBomb() {
        const dir = DIRECTIONS[this.player.direction];
        if (!dir) {
            return;
        }
        const probe = this.pixelToCell(
            this.player.x + dir.x * (this.player.radius + 6),
            this.player.y + dir.y * (this.player.radius + 6)
        );
        const bomb = this.bombs.find((item) => (
            !item.ignorePlayer && item.col === probe.col && item.row === probe.row
        ));
        if (bomb) {
            this.pushBomb(bomb, dir);
        }
    }

    pushBomb(bomb, dir) {
        let col = bomb.col;
        let row = bomb.row;
        let steps = 0;
        while (steps < 12) {
            const nextCol = col + dir.x;
            const nextRow = row + dir.y;
            if (this.isHardWall(nextCol, nextRow) ||
                this.softWalls.has(this.cellKey(nextCol, nextRow)) ||
                this.bombs.some((other) => other !== bomb && other.col === nextCol && other.row === nextRow) ||
                this.isCellOccupiedByCharacter(nextCol, nextRow)) {
                break;
            }
            col = nextCol;
            row = nextRow;
            steps++;
        }
        if (steps === 0) {
            return;
        }
        bomb.col = col;
        bomb.row = row;
        bomb.pushedUntil = performance.now() + 250;
        this.syncBombFuseClasses();
        if (this.mode === 'multiplayer' && bomb.id) {
            this.multiplayer.sendBombMove({ stageIndex: this.stageIndex, id: bomb.id, col, row });
        }
    }

    isCellOccupiedByCharacter(col, row) {
        const centerCell = (entity) => this.pixelToCell(entity.x, entity.y);
        if (this.player) {
            const cell = centerCell(this.player);
            if (cell.col === col && cell.row === row) {
                return true;
            }
        }
        for (const remote of this.remotePlayers.values()) {
            if (remote.out || remote.dead) {
                continue;
            }
            const cell = centerCell(remote);
            if (cell.col === col && cell.row === row) {
                return true;
            }
        }
        for (const enemy of this.enemies) {
            const cell = centerCell(enemy);
            if (cell.col === col && cell.row === row) {
                return true;
            }
        }
        return false;
    }

    applyMultiplayerBombMove(message) {
        if (this.mode !== 'multiplayer' || message.stageIndex !== this.stageIndex) {
            return;
        }
        const bomb = this.bombs.find((item) => item.id === message.id);
        if (!bomb) {
            return;
        }
        bomb.col = message.col;
        bomb.row = message.row;
        bomb.pushedUntil = performance.now() + 250;
        this.syncBombFuseClasses();
    }

    detonateSyncedBomb(message) {
        if (this.mode !== 'multiplayer' || message.stageIndex !== this.stageIndex) {
            return;
        }
        const bomb = this.bombs.find((item) => item.id === message.id);
        if (bomb) {
            bomb.fuseMs = 0;
        }
    }

    explodeBomb(bomb) {
        if (!this.bombs.includes(bomb)) {
            return;
        }
        this.audio.playSound('explosion');
        this.bombs = this.bombs.filter((item) => item !== bomb);
        const cells = this.getExplosionCells(bomb.col, bomb.row, bomb.flameLength);
        this.explosions.push({ cells, ttlMs: this.config.explosionMs });
        const destroyedWalls = [];
        const droppedPowerUps = [];
        let doorVisible = false;
        const ownsBomb = this.isOwnBomb(bomb);
        for (const cell of cells) {
            const key = this.cellKey(cell.col, cell.row);
            if (!this.softWalls.has(key) || this.isSoftWallDestroying(key)) {
                continue;
            }

            const destroysDoor = cell.col === this.door.col && cell.row === this.door.row;
            const powerUp = !destroysDoor && ownsBomb ? this.maybeDropPowerUp(cell) : null;
            const destroyedWall = this.markSoftWallDestroyed(cell, {
                doorVisible: destroysDoor,
                powerUp
            });

            if (destroyedWall) {
                destroyedWalls.push(key);
                if (destroysDoor) {
                    doorVisible = true;
                }
                if (powerUp) {
                    droppedPowerUps.push(powerUp);
                }
            }
        }
        if (ownsBomb) {
            this.sendMultiplayerMapUpdate(destroyedWalls, doorVisible, droppedPowerUps);
        }
        const killedEnemyCount = this.enemies.filter((enemy) => (
            cells.some((cell) => this.entityTouchesCell(enemy, cell))
        )).length;
        if (this.mode === 'multiplayer') {
            if (this.shouldSimulateEnemies()) {
                this.enemies = this.enemies.filter((enemy) => (
                    !cells.some((cell) => this.entityTouchesCell(enemy, cell))
                ));
                this.sendEnemyState(performance.now(), true);
            }
            if (killedEnemyCount > 0 && ownsBomb) {
                this.score += killedEnemyCount * 100;
            }
        } else {
            const prevCount = this.enemies.length;
            this.enemies = this.enemies.filter((enemy) => {
                if (cells.some((cell) => this.entityTouchesCell(enemy, cell))) {
                    this.score += 100;
                    return false;
                }
                return true;
            });
            if (this.enemies.length < prevCount) {
                if (this.enemies.length === 0) {
                    this.audio.playSound('lastEnemy');
                    this.scheduleRafAction(800, () => {
                        if (this.state === 'playing' || this.state === 'transition') {
                            this.audio.playMusic('findDoor');
                        }
                    });
                }
            }
        }
        for (const other of [...this.bombs]) {
            if (cells.some((cell) => cell.col === other.col && cell.row === other.row)) {
                other.fuseMs = 0;
            }
        }
        this.syncBombFuseClasses();
        this.sendMultiplayerBombHits(bomb, cells);
        if (cells.some((cell) => this.entityTouchesCell(this.player, cell))) {
            // friendly fire applies to ghosts too: only non-teammate bombs destroy them
            if (this.player.ghost && !this.isTeammateBomb(bomb)) {
                this.ghostPermanentDeath();
            } else if (!this.player.ghost && this.canPlayerLoseLife('YOU DIED') && !this.isTeammateBomb(bomb)) {
                this.killPlayer('YOU DIED');
            }
        }
    }

    isTeammateBomb(bomb) {
        if (this.mode !== 'multiplayer' || this.isOwnBomb(bomb)) {
            return false;
        }
        return this.isTeammateId(bomb.ownerId);
    }

    isTeammateId(id) {
        const mode = this.multiplayer.gameMode;
        if (mode === 'team') {
            return true;
        }
        if (mode !== '2v2') {
            return false;
        }
        const mine = this.getTeamIndexForPlayerId(this.multiplayer.playerId);
        const theirs = this.getTeamIndexForPlayerId(id);
        return Number.isFinite(mine) && mine === theirs;
    }

    sendMultiplayerBombHits(bomb, cells) {
        if (this.mode !== 'multiplayer' || !this.isOwnBomb(bomb)) {
            return;
        }
        for (const player of this.remotePlayers.values()) {
            if (player.dead || player.out || player.lives <= 0) {
                continue;
            }
            if (this.isTeammateId(player.id)) {
                continue;
            }
            if (cells.some((cell) => this.entityTouchesCell(player, cell))) {
                this.multiplayer.sendPlayerHit({
                    stageIndex: this.stageIndex,
                    targetId: player.id,
                    bombId: bomb.id ?? '',
                    ownerId: this.multiplayer.playerId
                });
            }
        }
    }

    normalizeBombFlameLength(flameLength = this.powerState.flameLength) {
        return Math.max(1, Math.trunc(Number(flameLength)) || 1);
    }

    getExplosionCells(col, row, flameLength = this.powerState.flameLength) {
        const range = this.normalizeBombFlameLength(flameLength);
        const cells = [{ col, row }];
        for (const dir of Object.values(DIRECTIONS)) {
            for (let i = 1; i <= range; i++) {
                const next = { col: col + dir.x * i, row: row + dir.y * i };
                if (this.isHardWall(next.col, next.row)) {
                    break;
                }
                cells.push(next);
                if (this.softWalls.has(this.cellKey(next.col, next.row))) {
                    break;
                }
            }
        }
        return cells;
    }
}
