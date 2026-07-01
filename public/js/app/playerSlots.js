import { PLAYER_SUIT_COLORS } from '../config/constants.js';

export class PlayerSlots {
    getLocalStartCell() {
        if (this.mode !== 'multiplayer') {
            return this.config.startCell;
        }
        return this.getStartCellForIndex(this.multiplayer.getOwnSpawnIndex());
    }

    getStartCellForIndex(index) {
        const cells = this.config.multiplayerStartCells ?? [this.config.startCell];
        return cells[index % cells.length] ?? this.config.startCell;
    }

    getLocalPlayerSuitColor() {
        if (this.mode !== 'multiplayer') {
            return '';
        }
        return this.getPlayerSuitColor(this.multiplayer.getOwnSpawnIndex());
    }

    getPlayerSuitColorForId(id) {
        return this.getPlayerSuitColor(this.getSpawnIndexForPlayerId(id));
    }

    getSpawnIndexForPlayerId(id) {
        const player = this.multiplayer.players.find((item) => item.id === id) ??
            this.multiplayerPlayers.find((item) => item.id === id);
        return player?.spawnIndex ?? 0;
    }

    getTeamIndexForPlayerId(id) {
        const player = this.multiplayer.players.find((item) => item.id === id) ??
            this.multiplayerPlayers.find((item) => item.id === id);
        return Number.isFinite(player?.teamIndex) ? player.teamIndex : null;
    }

    getPlayerSuitColor(spawnIndex) {
        return PLAYER_SUIT_COLORS[Math.abs(spawnIndex) % PLAYER_SUIT_COLORS.length];
    }

    getActiveStartCells() {
        if (this.mode === 'multiplayer' && this.multiplayerPlayers.length > 0) {
            return this.config.multiplayerStartCells ?? [this.config.startCell];
        }
        return [this.config.startCell];
    }

}
