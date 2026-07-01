import { h, text } from '../framework/dom.js';
import { createApp } from '../framework/renderer.js';
import { createStore } from '../framework/store.js';
import { bindEvent } from '../framework/events.js';

const LEADERBOARD_KEY = 'bombermanLeaderboard';

function loadEntries() {
    try {
        const raw = localStorage.getItem(LEADERBOARD_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .filter((entry) => entry && typeof entry === 'object')
            .sort((a, b) => (b.score || 0) - (a.score || 0))
            .slice(0, 10);
    } catch {
        return [];
    }
}

export function createLeaderboardUI({ surface, onBack }) {
    const overlay = document.createElement('div');
    overlay.id = 'leaderboard-overlay';
    overlay.tabIndex = 0;
    surface.appendChild(overlay);

    bindEvent(overlay, 'keydown', (e) => {
        if (e.key === 'Escape') onBack();
    });
    setTimeout(() => overlay.focus(), 0);

    const store = createStore({ entries: loadEntries() });

    function clearBoard() {
        if (!window.confirm('Clear all scores?')) return;
        localStorage.removeItem(LEADERBOARD_KEY);
        store.update({ entries: [] });
    }

    const view = ({ state }) => {
        const { entries } = state;

        const body = entries.length === 0
            ? h('p', { className: 'lb-empty' }, text('NO SCORES YET'))
            : h('div', { className: 'lb-table' }, [
                h('div', { className: 'lb-row lb-head' }, [
                    h('span', { className: 'lb-rank' }, text('RANK')),
                    h('span', { className: 'lb-name' }, text('NAME')),
                    h('span', { className: 'lb-score' }, text('SCORE')),
                    h('span', { className: 'lb-date' }, text('DATE')),
                ]),
                ...entries.map((entry, index) =>
                    h('div', { className: `lb-row${index === 0 ? ' lb-first' : ''}` }, [
                        h('span', { className: 'lb-rank' }, text(String(index + 1))),
                        h('span', { className: 'lb-name' }, text(String(entry.name ?? '—'))),
                        h('span', { className: 'lb-score' }, text(String(entry.score ?? 0))),
                        h('span', { className: 'lb-date' }, text(String(entry.date ?? '—'))),
                    ])
                ),
            ]);

        return h('div', { className: 'lb-wrap' }, [
            h('h1', { className: 'lb-title' }, text('LEADERBOARD')),
            body,
            h('div', { className: 'lb-buttons' }, [
                h('button', { className: 'lb-btn lb-clear', onclick: clearBoard }, text('CLEAR')),
                h('button', { className: 'lb-btn lb-back', onclick: onBack }, text('← BACK')),
            ]),
        ]);
    };

    const app = createApp({ root: overlay, view, store });

    return {
        destroy() {
            app.destroy();
            overlay.remove();
        },
    };
}
