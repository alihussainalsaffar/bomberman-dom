import { h, text } from '../framework/dom.js';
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

export function createGameWinUI({ surface, winnerName, score, onPlayAgain }) {
    const overlay = document.createElement('div');
    overlay.id = 'game-win-overlay';
    overlay.tabIndex = 0;
    surface.appendChild(overlay);

    const name = (winnerName && String(winnerName).trim()) || 'PLAYER';
    saveToLeaderboard(name, score);

    bindEvent(overlay, 'keydown', (e) => {
        if (e.key === 'Enter') onPlayAgain();
    });
    setTimeout(() => overlay.focus(), 0);

    const store = createStore({ winnerName: name, score });

    const view = ({ state }) =>
        h('div', { className: 'gw-dimmer' }, [
            h('div', { className: 'gw-panel' }, [
                h('h1', { className: 'gw-title' }, text('YOU WIN')),
                h('p', { className: 'gw-winner' }, text(`WINNER: ${state.winnerName}`)),
                h('p', { className: 'gw-score' }, text(`SCORE: ${state.score}`)),
                h('div', { className: 'gw-buttons' }, [
                    h('button', { className: 'gw-btn gw-again', onclick: onPlayAgain }, text('PLAY AGAIN')),
                ]),
                h('p', { className: 'gw-hint' }, text('ENTER  PLAY AGAIN')),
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
