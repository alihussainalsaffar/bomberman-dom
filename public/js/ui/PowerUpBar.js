import { createElement, text } from '../framework/dom.js';
import { createApp } from '../framework/renderer.js';
import { createStore } from '../framework/store.js';

// Store-driven HUD bar: the framework patches the spans instead of
// rebuilding them with innerHTML on every change.
export function createPowerUpBar({ root, onToggle }) {
    const store = createStore({ items: [], active: false });

    const view = ({ state }) => createElement(
        'div',
        { className: 'powerup-bar-items' },
        state.items.map((item) => createElement('span', {}, text(item)))
    );

    createApp({ root, store, view });

    store.subscribe((state) => {
        const wasActive = root.classList.contains('active');
        if (wasActive === state.active) return;
        root.classList.toggle('active', state.active);
        onToggle?.(state.active);
    });

    return {
        show(items) {
            const s = store.getState();
            if (s.active && s.items.join('|') === items.join('|')) return;
            store.update({ items, active: true });
        },

        hide() {
            if (!store.getState().active) return;
            store.update({ active: false });
        },
    };
}
