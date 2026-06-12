import { h, text } from '../framework/dom.js';
import { createApp } from '../framework/renderer.js';
import { createStore } from '../framework/store.js';

const BUTTONS = [
    { id: 'resume',       label: 'CONTINUE' },
    { id: 'restartStage', label: 'RESTART STAGE' },
    { id: 'settings',     label: 'SETTINGS' },
    { id: 'quit',         label: 'QUIT TO MENU' },
];

export function createPauseMenuUI({ surface, onResume, onRestartStage, onSettings, onQuitToMenu }) {
    const overlay = document.createElement('div');
    overlay.id = 'pause-menu-overlay';
    surface.appendChild(overlay);

    const store = createStore({ selected: 0 });

    function dispatch(id) {
        if (id === 'resume')       { onResume();       return; }
        if (id === 'restartStage') { onRestartStage(); return; }
        if (id === 'settings')     { onSettings();     return; }
        if (id === 'quit')         { onQuitToMenu();   return; }
    }

    const view = ({ state }) => {
        const { selected } = state;
        return h('div', { className: 'pm-dimmer' }, [
            h('div', { className: 'pm-panel' }, [
                h('h2', { className: 'pm-title' }, text('PAUSED')),
                h('div', { className: 'pm-buttons' },
                    BUTTONS.map((btn, i) =>
                        h('button', {
                            className: `pm-btn${i === selected ? ' selected' : ''}`,
                            onclick: () => dispatch(btn.id),
                        }, text(btn.label))
                    )
                ),
                h('p', { className: 'pm-hint' }, text('↑ ↓  NAVIGATE   ·   ENTER  SELECT')),
            ]),
        ]);
    };

    const app = createApp({ root: overlay, view, store });

    return {
        navigate(delta) {
            const { selected } = store.getState();
            store.update({ selected: (selected + BUTTONS.length + delta) % BUTTONS.length });
        },

        activate() {
            const { selected } = store.getState();
            dispatch(BUTTONS[selected].id);
        },

        destroy() {
            app.destroy();
            overlay.remove();
        },
    };
}
