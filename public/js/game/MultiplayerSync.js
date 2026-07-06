import {
  PLAYER_DEATH_ANIMATION_MS,
  REMOTE_PLAYER_SMOOTHING,
  REMOTE_PLAYER_SNAP_DISTANCE_TILES
} from '../config/constants.js';
import { POWER_UP_TYPES } from '../config/GameRuntimeConfig.js';

export class MultiplayerSync {
    createRemotePlayersFromLobby() {
        for (const player of this.multiplayerPlayers) {
            if (player.id === this.multiplayer.playerId) {
                continue;
            }
            const startCell = this.getStartCellForIndex(player.spawnIndex ?? 0);
            const start = this.cellCenter(startCell.col, startCell.row);
            this.remotePlayers.set(player.id, {
                id: player.id,
                nickname: player.nickname,
                x: start.x,
                y: start.y,
                targetX: start.x,
                targetY: start.y,
                radius: 13,
                direction: startCell.direction ?? 'down',
                moving: false,
                lives: player.lives ?? this.config.startingLives,
                dead: false,
                deathStartedAt: 0,
                deathDurationMs: 0,
                out: false,
                spawnIndex: player.spawnIndex ?? 0,
                teamIndex: Number.isFinite(player.teamIndex) ? player.teamIndex : null,
                suitColor: this.getPlayerSuitColor(player.spawnIndex ?? 0),
                lastSeen: performance.now()
            });
        }
    }

    updateRemotePlayer(message) {
        const hadExisting = this.remotePlayers.has(message.id);
        const fallbackSpawnIndex = this.getSpawnIndexForPlayerId(message.id);
        const fallbackStartCell = this.getStartCellForIndex(fallbackSpawnIndex);
        const fallbackStart = this.cellCenter(fallbackStartCell.col, fallbackStartCell.row);
        const existing = this.remotePlayers.get(message.id) ?? {
            id: message.id,
            nickname: message.nickname,
            x: Number.isFinite(message.x) ? message.x : fallbackStart.x,
            y: Number.isFinite(message.y) ? message.y : fallbackStart.y,
            targetX: Number.isFinite(message.x) ? message.x : fallbackStart.x,
            targetY: Number.isFinite(message.y) ? message.y : fallbackStart.y,
            radius: 13,
            direction: 'down',
            moving: false,
            lives: this.config.startingLives,
            dead: false,
            deathStartedAt: 0,
            deathDurationMs: 0,
            spawnIndex: fallbackSpawnIndex,
            teamIndex: this.getTeamIndexForPlayerId(message.id),
            suitColor: this.getPlayerSuitColorForId(message.id)
        };
        const now = performance.now();
        const nextLives = Number.isFinite(message.lives) ? message.lives : existing.lives;
        const fallbackX = Number.isFinite(existing.targetX) ? existing.targetX : existing.x;
        const fallbackY = Number.isFinite(existing.targetY) ? existing.targetY : existing.y;
        const packetX = Number.isFinite(message.x) ? message.x : fallbackX;
        const packetY = Number.isFinite(message.y) ? message.y : fallbackY;
        const becameDead = Boolean(message.dead) || message.out || (hadExisting && nextLives < existing.lives);
        const deathStartedAt = becameDead
            ? existing.dead ? existing.deathStartedAt : now
            : 0;

        if (message.out) {
            this.remotePlayers.set(message.id, {
                ...existing,
                nickname: message.nickname ?? existing.nickname,
                x: packetX,
                y: packetY,
                targetX: packetX,
                targetY: packetY,
                direction: message.direction ?? existing.direction,
                moving: false,
                lives: nextLives,
                dead: true,
                ghost: false,
                ghostMs: 0,
                deathStartedAt,
                deathDurationMs: PLAYER_DEATH_ANIMATION_MS,
                out: true,
                lastSeen: now
            });
            return;
        }
        const spawnIndex = existing.spawnIndex ?? this.getSpawnIndexForPlayerId(message.id);
        const renderX = !hadExisting || becameDead || existing.dead ? packetX : existing.x;
        const renderY = !hadExisting || becameDead || existing.dead ? packetY : existing.y;
        this.remotePlayers.set(message.id, {
            ...existing,
            nickname: message.nickname ?? existing.nickname,
            x: renderX,
            y: renderY,
            targetX: packetX,
            targetY: packetY,
            direction: message.direction ?? existing.direction,
            moving: becameDead ? false : Boolean(message.moving),
            lives: nextLives,
            dead: becameDead,
            ghost: Boolean(message.ghost),
            ghostMs: Number.isFinite(message.ghostMs) ? Math.max(0, message.ghostMs) : 0,
            deathStartedAt,
            deathDurationMs: becameDead ? PLAYER_DEATH_ANIMATION_MS : 0,
            out: false,
            spawnIndex,
            teamIndex: existing.teamIndex ?? this.getTeamIndexForPlayerId(message.id),
            suitColor: existing.suitColor ?? this.getPlayerSuitColor(spawnIndex),
            lastSeen: now
        });
    }

    updateRemotePlayerSmoothing(dt) {
        if (this.mode !== 'multiplayer') {
            return;
        }

        const snapDistance = this.tileSize * REMOTE_PLAYER_SNAP_DISTANCE_TILES;
        const alpha = 1 - Math.exp(-REMOTE_PLAYER_SMOOTHING * dt);

        for (const player of this.remotePlayers.values()) {
            if (player.dead || player.out) {
                continue;
            }
            if (!Number.isFinite(player.targetX) || !Number.isFinite(player.targetY)) {
                if (Number.isFinite(player.x) && Number.isFinite(player.y)) {
                    player.targetX = player.x;
                    player.targetY = player.y;
                }
                continue;
            }
            if (!Number.isFinite(player.x) || !Number.isFinite(player.y)) {
                player.x = player.targetX;
                player.y = player.targetY;
                continue;
            }

            const dx = player.targetX - player.x;
            const dy = player.targetY - player.y;
            const distanceToTarget = Math.hypot(dx, dy);
            if (distanceToTarget < 0.1 || distanceToTarget > snapDistance) {
                player.x = player.targetX;
                player.y = player.targetY;
                continue;
            }

            player.x += dx * alpha;
            player.y += dy * alpha;
        }
    }

    removeRemotePlayer(id) {
        this.remotePlayers.delete(id);
    }

    sendMultiplayerPlayerState(time, force = false) {
        if (this.mode !== 'multiplayer' || !this.player) {
            return;
        }
        if (!force && time - this.lastMultiplayerStateSent < 60) {
            return;
        }
        this.lastMultiplayerStateSent = time;
        this.multiplayer.sendPlayerState({
            x: this.player.x,
            y: this.player.y,
            direction: this.player.direction,
            moving: this.player.moving,
            lives: this.lives,
            score: this.score,
            dead: Boolean(this.player.dead),
            ghost: Boolean(this.player.ghost),
            ghostMs: this.player.ghost ? Math.max(0, Math.round(this.player.ghostMs ?? 0)) : 0,
            out: this.state === 'spectating' || (this.lives <= 0 && !this.player.ghost)
        });
    }

    sendMultiplayerMapUpdate(destroyedWalls, doorVisible, powerUps) {
        if (this.mode !== 'multiplayer' || destroyedWalls.length === 0) {
            return;
        }
        this.multiplayer.sendMapUpdate({
            stageIndex: this.stageIndex,
            destroyedWalls,
            doorVisible,
            powerUps
        });
    }

    sendMultiplayerPowerUpPickup(powerUp) {
        if (this.mode !== 'multiplayer') {
            return;
        }
        this.multiplayer.sendMapUpdate({
            stageIndex: this.stageIndex,
            destroyedWalls: [],
            doorVisible: false,
            powerUps: [],
            removedPowerUps: [{ col: powerUp.col, row: powerUp.row }]
        });
    }

    applyMultiplayerMapUpdate(message) {
        if (this.mode !== 'multiplayer' || message.stageIndex !== this.stageIndex) {
            return;
        }
        let mapChanged = false;
        const destroyedKeys = new Set((message.destroyedWalls ?? []).filter((key) => this.isValidCellKey(key)));
        const powerUpsByKey = new Map((message.powerUps ?? []).map((powerUp) => [
            this.cellKey(powerUp.col, powerUp.row),
            powerUp
        ]));
        const queuedPowerUpKeys = new Set();

        for (const key of destroyedKeys) {
            const powerUp = powerUpsByKey.get(key) ?? null;
            if (this.isSoftWallDestroying(key)) {
                const cell = this.parseCellKey(key);
                const destroysDoor = cell.col === this.door.col && cell.row === this.door.row && message.doorVisible;
                if (powerUp) {
                    queuedPowerUpKeys.add(key);
                }
                mapChanged = this.mergeSoftWallDestruction(key, {
                    doorVisible: destroysDoor,
                    powerUp
                }) || mapChanged;
                continue;
            }
            if (!this.softWalls.has(key)) {
                continue;
            }
            const cell = this.parseCellKey(key);
            const destroysDoor = cell.col === this.door.col && cell.row === this.door.row && message.doorVisible;
            const record = this.markSoftWallDestroyed(cell, {
                doorVisible: destroysDoor,
                powerUp
            });
            if (record && powerUp) {
                queuedPowerUpKeys.add(key);
            }
            mapChanged = Boolean(record) || mapChanged;
        }

        const doorKey = this.door ? this.cellKey(this.door.col, this.door.row) : '';
        if (message.doorVisible && !destroyedKeys.has(doorKey) && !this.door.visible) {
            this.door.visible = true;
            mapChanged = true;
        }

        for (const powerUp of message.powerUps ?? []) {
            if (queuedPowerUpKeys.has(this.cellKey(powerUp.col, powerUp.row))) {
                continue;
            }
            mapChanged = this.addSyncedPowerUp(powerUp) || mapChanged;
        }

        for (const powerUp of message.removedPowerUps ?? []) {
            mapChanged = this.removeSyncedPowerUp(powerUp) || mapChanged;
        }

        if (mapChanged) {
            this.invalidateMapDynamicLayer();
        }
    }

    applyMultiplayerPlayerHit(message) {
        if (this.mode !== 'multiplayer' ||
            message.stageIndex !== this.stageIndex ||
            message.targetId !== this.multiplayer.playerId) {
            return;
        }
        const hitId = message.hitId || `${message.ownerId}:${message.bombId}:${message.targetId}`;
        if (!this.multiplayerHitIds) {
            this.multiplayerHitIds = new Set();
        }
        if (this.multiplayerHitIds.has(hitId)) {
            return;
        }
        this.multiplayerHitIds.add(hitId);
        if (this.multiplayerHitIds.size > 100) {
            this.multiplayerHitIds.clear();
            this.multiplayerHitIds.add(hitId);
        }
        if (this.canPlayerLoseLife('YOU DIED')) {
            this.killPlayer('YOU DIED');
        }
    }

    addSyncedPowerUp(powerUp) {
        if (!POWER_UP_TYPES.includes(powerUp.type)) {
            return false;
        }
        if (this.softWalls.has(this.cellKey(powerUp.col, powerUp.row))) {
            return false;
        }
        if (this.powerUps.some((item) => item.col === powerUp.col && item.row === powerUp.row)) {
            return false;
        }
        this.powerUps.push({
            col: powerUp.col,
            row: powerUp.row,
            type: powerUp.type
        });
        return true;
    }

    removeSyncedPowerUp(powerUp) {
        const previousLength = this.powerUps.length;
        this.powerUps = this.powerUps.filter((item) => (
            item.col !== powerUp.col || item.row !== powerUp.row
        ));
        return this.powerUps.length !== previousLength;
    }
}
