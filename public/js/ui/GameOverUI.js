import { createElement, text } from '../framework/dom.js';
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
        createElement('div', { className: 'go-dimmer' }, [
            createElement('div', { className: 'go-panel' }, [
                createElement('h1', { className: 'go-title' }, text('GAME OVER')),
                createElement('p', { className: 'go-score' }, text(`SCORE: ${state.score}`)),
                createElement('div', { className: 'go-buttons' }, [
                    createElement('button', { className: 'go-btn go-restart', onclick: onRestart }, text('RESTART')),
                    createElement('button', { className: 'go-btn go-menu', onclick: onMainMenu }, text('MAIN MENU')),
                ]),
                createElement('p', { className: 'go-hint' }, text('ENTER  RESTART')),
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
