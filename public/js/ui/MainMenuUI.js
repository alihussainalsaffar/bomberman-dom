import { createElement, text } from '../framework/dom.js';
import { createApp } from '../framework/renderer.js';
import { createStore } from '../framework/store.js';

const MAIN_BUTTONS = [
    { id: 'journey',     label: 'NEW JOURNEY' },
    { id: 'continue',    label: 'CONTINUE' },
    { id: 'settings',    label: 'SETTINGS' },
    { id: 'leaderboard', label: 'LEADERBOARD' },
];

const MODE_BUTTONS = [
    { id: 'solo',        label: 'SOLO' },
    { id: 'multiplayer', label: 'MULTIPLAYER' },
    { id: 'coop',        label: 'CO-OP' },
    { id: 'back',        label: '← BACK' },
];

export function createMainMenuUI({ surface, hasSave, onSolo, onMultiplayer, onCoop, onContinue, onSettings, onLeaderboard }) {
    const overlay = document.createElement('div');
    overlay.id = 'main-menu-overlay';
    surface.appendChild(overlay);

    const store = createStore({ selected: 0, screen: 'main' });

    function isDisabled(btn) {
        return btn.disabled === true || (btn.id === 'continue' && !hasSave);
    }

    function activate(id) {
        if (id === 'journey')     { store.update({ screen: 'mode', selected: 0 }); return; }
        if (id === 'back')        { store.update({ screen: 'main', selected: 0 }); return; }
        if (id === 'solo')        { onSolo();        return; }
        if (id === 'multiplayer') { onMultiplayer(); return; }
        if (id === 'coop')        { onCoop();        return; }
        if (id === 'continue')    { onContinue();    return; }
        if (id === 'settings')    { onSettings?.();  return; }
        if (id === 'leaderboard') { onLeaderboard?.(); return; }
    }

    function renderBtn(btn, index, selected) {
        const dis = isDisabled(btn);
        const sel = !dis && index === selected;
        return createElement('button', {
            className: `mm-btn${sel ? ' selected' : ''}${dis ? ' disabled' : ''}`,
            onclick: dis ? null : () => activate(btn.id),
        }, text(btn.label));
    }

    const view = ({ state }) => {
        const { selected, screen } = state;
        const buttons = screen === 'main' ? MAIN_BUTTONS : MODE_BUTTONS;
        return createElement('div', { className: 'mm-wrap' }, [
            createElement('img', {
                className: 'mm-title-img',
                src: '/game/images/menu-title.png',
                alt: 'Bomberman',
            }),
            screen === 'mode' && createElement('p', { className: 'mm-subtitle' }, text('SELECT MODE')),
            createElement('div', { className: 'mm-buttons' },
                buttons.map((btn, i) => renderBtn(btn, i, selected))
            ),
            createElement('p', { className: 'mm-hint' }, text('↑ ↓  NAVIGATE   ·   ENTER  SELECT')),
        ]);
    };

    const app = createApp({ root: overlay, view, store });

    return {
        store,

        navigate(delta) {
            const { selected, screen } = store.getState();
            const buttons = screen === 'main' ? MAIN_BUTTONS : MODE_BUTTONS;
            let next = selected;
            for (let i = 0; i < buttons.length; i++) {
                next = (next + buttons.length + delta) % buttons.length;
                if (!isDisabled(buttons[next])) break;
            }
            store.update({ selected: next });
        },

        activate() {
            const { selected, screen } = store.getState();
            const buttons = screen === 'main' ? MAIN_BUTTONS : MODE_BUTTONS;
            const btn = buttons[selected];
            if (btn && !isDisabled(btn)) activate(btn.id);
        },

        triggerButton(id) {
            const { screen } = store.getState();
            const buttons = screen === 'main' ? MAIN_BUTTONS : MODE_BUTTONS;
            const btn = buttons.find((b) => b.id === id);
            if (btn && !isDisabled(btn)) activate(btn.id);
        },

        destroy() {
            app.destroy();
            overlay.remove();
        },
    };
}
