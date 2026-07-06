import { createElement, text } from '../framework/dom.js';
import { createApp } from '../framework/renderer.js';
import { createStore } from '../framework/store.js';
import { bindEvent } from '../framework/events.js';

const LEADERBOARD_KEY = 'bombermanLeaderboard';

function saveToLeaderboard(name, score) {
    let entries = [];
    try {
        const raw = localStorage.getItem(LEADERBOARD_KEY);
        if (raw) entries = JSON.parse(raw);
        if (!Array.isArray(entries)) entries = [];
    } catch {
        entries = [];
    }
    entries.push({ name, score, date: new Date().toISOString().slice(0, 10) });
    entries.sort((a, b) => b.score - a.score);
    entries = entries.slice(0, 10);
    try {
        localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(entries));
    } catch {}
    return entries;
}

// every match winner gets a leaderboard entry with their own score
function saveWinnersToLeaderboard(name, score, results) {
    const winners = new Set(results?.winners ?? []);
    if (Array.isArray(results?.players) && winners.size > 0) {
        for (const player of results.players) {
            if (winners.has(player.nickname)) {
                saveToLeaderboard(player.nickname, player.score);
            }
        }
        return;
    }
    saveToLeaderboard(name, score);
}

function renderStatLine(label, value) {
    return createElement('p', { className: 'gw-stat' }, [
        createElement('span', { className: 'gw-stat-label' }, text(label)),
        createElement('span', { className: 'gw-stat-value' }, text(String(value))),
    ]);
}

function renderWinnerBlock(title, name, stats) {
    return createElement('div', { className: 'gw-winner-block' }, [
        createElement('p', { className: 'gw-label' }, text(title)),
        createElement('p', { className: 'gw-winner' }, text(name)),
        ...stats.map(([label, value]) => renderStatLine(label, value)),
    ]);
}

function renderPlayerRow(player, isWinner) {
    return createElement('div', { className: `gw-row${isWinner ? ' win' : ''}` }, [
        createElement('span', { className: 'gw-row-name' }, text(player.nickname)),
        createElement('span', { className: 'gw-row-stat' }, text(`WINS ${player.stageWins}`)),
        createElement('span', { className: 'gw-row-stat' }, text(`SCORE ${player.score}`)),
    ]);
}

function renderPlayerResults(results) {
    const winners = new Set(results.winners ?? []);
    const players = [...results.players]
        .sort((a, b) => (b.stageWins - a.stageWins) || (b.score - a.score));
    const topWinner = players.find((player) => winners.has(player.nickname)) ?? players[0];
    const winnerNames = (results.winners ?? []).join(' AND ') || topWinner.nickname;
    return [
        renderWinnerBlock('WINNER', winnerNames, [
            ['STAGE WINS', topWinner.stageWins],
            ['SCORE', topWinner.score],
        ]),
        createElement('div', { className: 'gw-divider' }),
        createElement('p', { className: 'gw-label' }, text('ALL PLAYERS')),
        createElement('div', { className: 'gw-rows' },
            players.map((player) => renderPlayerRow(player, winners.has(player.nickname)))),
    ];
}

function renderTeamBlock(team, isWinner) {
    return createElement('div', { className: `gw-team${isWinner ? ' win' : ''}` }, [
        createElement('p', { className: 'gw-team-name' },
            text(isWinner ? `WINNING TEAM - ${team.label}` : team.label)),
        renderStatLine('STAGE WINS', team.stageWins),
        renderStatLine('TEAM SCORE', team.score),
        createElement('p', { className: 'gw-team-players' }, text(team.players.join('  ·  '))),
    ]);
}

function renderTeamResults(results) {
    const winnerTeams = new Set(results.winnerTeams ?? []);
    const teams = [...results.teams]
        .sort((a, b) => (b.stageWins - a.stageWins) || (b.score - a.score));
    return teams.map((team) => renderTeamBlock(team, winnerTeams.has(team.teamIndex)));
}

function renderSoloResult(state) {
    return [
        renderWinnerBlock('WINNER', state.winnerName, [['SCORE', state.score]]),
    ];
}

export function createGameWinUI({ surface, winnerName, score, results, mode, onPlayAgain }) {
    const overlay = document.createElement('div');
    overlay.id = 'game-win-overlay';
    overlay.tabIndex = 0;
    surface.appendChild(overlay);

    const name = (winnerName && String(winnerName).trim()) || 'PLAYER';
    saveWinnersToLeaderboard(name, score, results);

    bindEvent(overlay, 'keydown', (e) => {
        if (e.key === 'Enter') onPlayAgain();
    });
    setTimeout(() => overlay.focus(), 0);

    const store = createStore({ winnerName: name, score });
    const hasTeams = mode === '2v2' && Array.isArray(results?.teams) && results.teams.length > 0;
    const hasPlayers = Array.isArray(results?.players) && results.players.length > 0;

    const view = ({ state }) =>
        createElement('div', { className: 'gw-dimmer' }, [
            createElement('div', { className: 'gw-panel' }, [
                createElement('h1', { className: 'gw-title' }, text('MATCH RESULTS')),
                ...(hasTeams
                    ? renderTeamResults(results)
                    : hasPlayers
                        ? renderPlayerResults(results)
                        : renderSoloResult(state)),
                createElement('div', { className: 'gw-buttons' }, [
                    createElement('button', { className: 'gw-btn gw-again', onclick: onPlayAgain }, text('PLAY AGAIN')),
                ]),
                createElement('p', { className: 'gw-hint' }, text('ENTER  PLAY AGAIN')),
            ]),
        ]);

    const app = createApp({ root: overlay, view, store });

    return {
        destroy() {
            app.destroy();
            overlay.remove();
        },
    };
}
