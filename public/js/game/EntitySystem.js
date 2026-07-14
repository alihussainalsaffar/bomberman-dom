import { DIRECTIONS, ENEMY_SYNC_STALE_MS, STAGES } from '../config/constants.js';
import { GAME_CONTROLS_CONFIG } from '../config/GameRuntimeConfig.js';
import { distance, randomDirection, shuffle } from '../utils/helpers.js';

export class EntitySystem {
    enemiesEnabled() {
        // PvP modes (free-for-all and 2v2) are player-versus-player only;
        // AI enemies exist in solo and in the co-op TEAM mode
        return this.mode !== 'multiplayer' || this.multiplayerMode === 'team';
    }

    createEnemies() {
        if (!this.enemiesEnabled()) {
            return [];
        }
        const free = this.getFreeCells()
            .filter((cell) => !this.softWalls.has(this.cellKey(cell.col, cell.row)))
            .filter((cell) => !this.isSafeStartCell(cell.col, cell.row));
        const random = this.getStageRandom('enemies');
        shuffle(free, random);
        const count = STAGES[this.stageIndex % STAGES.length].enemies;
        return free.slice(0, count).map((cell, index) => {
            const pos = this.cellCenter(cell.col, cell.row);
            return {
                x: pos.x,
                y: pos.y,
                col: cell.col,
                row: cell.row,
                targetCol: cell.col,
                targetRow: cell.row,
                radius: 16,
                speed: this.config.enemyBaseSpeed + this.stageIndex * 6 + index * 2,
                direction: randomDirection(random),
                decisionMs: 0
            };
        });
    }

    updatePlayer(dt) {
        this.player.invincibleMs = Math.max(0, this.player.invincibleMs - dt * 1000);
        let dx = 0;
        let dy = 0;
        const controls = GAME_CONTROLS_CONFIG;
        if (this.input.isDown(controls.left)) dx -= 1;
        if (this.input.isDown(controls.right)) dx += 1;
        if (this.input.isDown(controls.up)) dy -= 1;
        if (this.input.isDown(controls.down)) dy += 1;
        if (dx !== 0 && dy !== 0) {
            dx = 0;
        }
        this.player.moving = dx !== 0 || dy !== 0;
        if (dx < 0) this.player.direction = 'left';
        if (dx > 0) this.player.direction = 'right';
        if (dy < 0) this.player.direction = 'up';
        if (dy > 0) this.player.direction = 'down';
        if (this.player.moving) {
            this.audio.playWalk(dt);
        } else {
            this.audio.resetWalk();
        }
        const ghost = Boolean(this.player.ghost);
        const passBlocks = ghost || Boolean(this.powerState.blockPass);
        const passBombs = ghost || Boolean(this.powerState.bombPass);
        this.moveCircle(this.player, dx * this.player.speed * dt, 0, passBlocks, passBombs);
        this.moveCircle(this.player, 0, dy * this.player.speed * dt, passBlocks, passBombs);
        if (ghost) {
            this.updateGhost(dt);
            return;
        }
        if (this.powerState.bombPush && this.player.moving) {
            this.tryPushBomb();
        }
        for (const bomb of this.bombs) {
            if (bomb.ignorePlayer && !this.entityTouchesCell(this.player, bomb)) {
                bomb.ignorePlayer = false;
            }
        }
    }

    updateEnemies(dt) {
        if (!this.enemiesEnabled()) {
            return;
        }
        if (this.mode === 'multiplayer' && !this.shouldSimulateEnemies()) {
            this.checkEnemyPlayerCollision();
            return;
        }
        for (const enemy of this.enemies) {
            enemy.decisionMs -= dt * 1000;
            if (this.enemyReachedTarget(enemy)) {
                enemy.col = enemy.targetCol;
                enemy.row = enemy.targetRow;
                enemy.direction = this.pickEnemyDirection(enemy);
                this.setEnemyTarget(enemy, enemy.direction);
                enemy.decisionMs = 350 + Math.random() * 700;
            }
            const moved = this.moveEnemyTowardTarget(enemy, dt);
            if (!moved) {
                enemy.direction = randomDirection();
                this.setEnemyTarget(enemy, enemy.direction);
            }
            if (distance(enemy, this.player) < enemy.radius + this.player.radius &&
                this.canPlayerLoseLife('YOU DIED')) {
                this.killPlayer('YOU DIED');
                return;
            }
        }
        this.sendEnemyState(performance.now());
    }

    checkEnemyPlayerCollision() {
        if (!this.canPlayerLoseLife('YOU DIED')) {
            return false;
        }
        for (const enemy of this.enemies) {
            if (distance(enemy, this.player) < enemy.radius + this.player.radius) {
                this.killPlayer('YOU DIED');
                return true;
            }
        }
        return false;
    }

    isEnemyHost() {
        if (this.mode !== 'multiplayer') {
            return true;
        }
        return this.getEnemyHostId() === this.multiplayer.playerId;
    }

    shouldSimulateEnemies() {
        if (this.mode !== 'multiplayer') {
            return true;
        }
        if (this.lives <= 0) {
            return false;
        }
        if (this.isEnemyHost()) {
            return true;
        }
        const stateIsStale = performance.now() - this.lastEnemyStateReceived > ENEMY_SYNC_STALE_MS;
        if (!stateIsStale) {
            return false;
        }
        const fallbackId = this.getEnemyHostId(1);
        return fallbackId === this.multiplayer.playerId || !document.hidden;
    }

    getEnemyHostId(offset = 0) {
        const players = this.getAliveMultiplayerPlayers();
        return players[offset]?.id ?? '';
    }

    getAliveMultiplayerPlayers() {
        if (this.mode !== 'multiplayer') {
            return [];
        }
        const players = this.multiplayer.players.filter((player) => this.getLivesForPlayer(player) > 0);
        return players.length > 0 ? players : this.multiplayer.players;
    }

    getLivesForPlayer(player) {
        if (player.id === this.multiplayer.playerId) {
            return this.lives;
        }
        return Number.isFinite(player.lives) ? player.lives : this.config.startingLives;
    }

    sendEnemyState(time, force = false) {
        if (this.mode !== 'multiplayer' || !this.enemiesEnabled() || !this.shouldSimulateEnemies()) {
            return;
        }
        if (!force && time - this.lastEnemyStateSent < 100) {
            return;
        }
        this.lastEnemyStateSent = time;
        this.multiplayer.sendEnemyState({
            stageIndex: this.stageIndex,
            enemies: this.enemies.map((enemy) => ({
                x: enemy.x,
                y: enemy.y,
                col: enemy.col,
                row: enemy.row,
                targetCol: enemy.targetCol,
                targetRow: enemy.targetRow,
                direction: enemy.direction,
                moving: !this.enemyReachedTarget(enemy)
            }))
        });
    }

    applyEnemyState(message) {
        if (this.mode !== 'multiplayer' ||
            !this.enemiesEnabled() ||
            message.id === this.multiplayer.playerId ||
            message.stageIndex !== this.stageIndex) {
            return;
        }
        const hostHasFreshControl = this.isEnemyHost() &&
            performance.now() - this.lastEnemyStateSent < ENEMY_SYNC_STALE_MS;
        if (hostHasFreshControl) {
            return;
        }
        this.lastEnemyStateReceived = performance.now();
        this.enemies = (message.enemies ?? []).map((enemy, index) => ({
            ...this.enemies[index],
            x: enemy.x,
            y: enemy.y,
            col: enemy.col,
            row: enemy.row,
            targetCol: enemy.targetCol,
            targetRow: enemy.targetRow,
            radius: 16,
            speed: this.config.enemyBaseSpeed + this.stageIndex * 6 + index * 2,
            direction: enemy.direction,
            decisionMs: 0
        }));
        this.checkEnemyPlayerCollision();
    }

    moveCircle(entity, dx, dy, ignoreSoftWalls, ignoreBombs = ignoreSoftWalls) {
        if (dx === 0 && dy === 0) {
            return;
        }
        const nextX = entity.x + dx;
        const nextY = entity.y + dy;
        if (!this.circleCollides(nextX, nextY, entity.radius, ignoreSoftWalls, ignoreBombs)) {
            entity.x = nextX;
            entity.y = nextY;
        }
    }

    circleCollides(x, y, radius, ignoreSoftWalls, ignoreBombs = ignoreSoftWalls) {
        const minCell = this.pixelToCell(x - radius, y - radius);
        const maxCell = this.pixelToCell(x + radius, y + radius);
        for (let row = minCell.row; row <= maxCell.row; row++) {
            for (let col = minCell.col; col <= maxCell.col; col++) {
                if (this.isHardWall(col, row)) {
                    return true;
                }
                if (!ignoreSoftWalls && this.softWalls.has(this.cellKey(col, row))) {
                    return true;
                }
            }
        }
        if (!ignoreBombs) {
            for (const bomb of this.bombs) {
                if (!bomb.ignorePlayer && this.entityTouchesCell({ x, y, radius }, bomb)) {
                    return true;
                }
            }
        }
        return false;
    }

    pickEnemyDirection(enemy) {
        const dirs = Object.keys(DIRECTIONS);
        shuffle(dirs);
        for (const direction of dirs) {
            const dir = DIRECTIONS[direction];
            if (!this.isCellBlocked(enemy.col + dir.x, enemy.row + dir.y, true)) {
                return direction;
            }
        }
        return enemy.direction;
    }

    setEnemyTarget(enemy, direction) {
        const dir = DIRECTIONS[direction];
        const targetCol = enemy.col + dir.x;
        const targetRow = enemy.row + dir.y;
        if (this.isCellBlocked(targetCol, targetRow, true)) {
            enemy.targetCol = enemy.col;
            enemy.targetRow = enemy.row;
            return;
        }
        enemy.targetCol = targetCol;
        enemy.targetRow = targetRow;
    }

    enemyReachedTarget(enemy) {
        const target = this.cellCenter(enemy.targetCol, enemy.targetRow);
        return Math.abs(enemy.x - target.x) < 0.5 && Math.abs(enemy.y - target.y) < 0.5;
    }

    moveEnemyTowardTarget(enemy, dt) {
        const target = this.cellCenter(enemy.targetCol, enemy.targetRow);
        const dx = target.x - enemy.x;
        const dy = target.y - enemy.y;
        const distanceToTarget = Math.hypot(dx, dy);
        if (distanceToTarget < 0.5) {
            enemy.x = target.x;
            enemy.y = target.y;
            return false;
        }
        const moveDistance = Math.min(enemy.speed * dt, distanceToTarget);
        enemy.x += (dx / distanceToTarget) * moveDistance;
        enemy.y += (dy / distanceToTarget) * moveDistance;
        return true;
    }
}
