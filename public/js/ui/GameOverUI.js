import { h, text } from '../framework/dom.js';
import { createApp } from '../framework/renderer.js';
import { createStore } from '../framework/store.js';
import { bindEvent } from '../framework/events.js';

export function createGameOverUI({ surface, score, onRestart, onMainMenu }) {
    const overlay = document.createElement('div');
    overlay.id = 'game-over-overlay';
    overlay.tabIndex = 0;
    surface.appendChild(overlay);

    bindEvent(overlay, 'keydown', (e) => {
        if (e.key === 'Enter') onRestart();
    });
    requestAnimationFrame(() => overlay.focus());

    const store = createStore({ score });

    const view = ({ state }) =>
        h('div', { className: 'go-dimmer' }, [
            h('div', { className: 'go-panel' }, [
                h('h1', { className: 'go-title' }, text('GAME OVER')),
                h('p', { className: 'go-score' }, text(`SCORE: ${state.score}`)),
                h('div', { className: 'go-buttons' }, [
                    h('button', { className: 'go-btn go-restart', onclick: onRestart }, text('RESTART')),
                    h('button', { className: 'go-btn go-menu', onclick: onMainMenu }, text('MAIN MENU')),
                ]),
                h('p', { className: 'go-hint' }, text('ENTER  RESTART')),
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
