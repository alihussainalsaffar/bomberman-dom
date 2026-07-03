import { h, text } from '../framework/dom.js';
import { createApp } from '../framework/renderer.js';
import { createStore } from '../framework/store.js';
import { GAME_CONTROLS_CONFIG } from '../config/GameRuntimeConfig.js';
import { loadSettings, saveSettings, applyAudioSettings } from '../config/SettingsStore.js';

const CONTROL_LABELS = {
    up:          'MOVE UP',
    down:        'MOVE DOWN',
    left:        'MOVE LEFT',
    right:       'MOVE RIGHT',
    putBomb:     'PLACE BOMB',
    explodeBomb: 'DETONATE',
    saveGame:    'SAVE GAME',
    pause:       'PAUSE',
    start:       'START / OK',
    continueGame:'CONTINUE',
    menuSelect:  'MENU SELECT',
};

export function createSettingsUI({ surface, audio, monitor, onBack }) {
    const overlay = document.createElement('div');
    overlay.id = 'settings-overlay';
    surface.appendChild(overlay);

    const initial = loadSettings();
    const store = createStore(initial);

    applyAudioSettings(audio, initial);

    function commit(patch) {
        store.update(patch);
        const s = store.getState();
        saveSettings(s);
        applyAudioSettings(audio, s);
        monitor?.setVisible(s.perfOverlay);
    }

    const view = ({ state }) => {
        const { musicVolume, sfxVolume, muted, perfOverlay } = state;

        return h('div', { className: 'st-wrap' }, [
            h('h1', { className: 'st-title' }, text('SETTINGS')),

            h('div', { className: 'st-section' }, [
                h('div', { className: 'st-row' }, [
                    h('label', { className: 'st-label' }, text('MUSIC VOLUME')),
                    h('input', {
                        type: 'range',
                        className: 'st-slider',
                        min: '0',
                        max: '100',
                        value: musicVolume,
                        disabled: muted ? true : false,
                        oninput: (e) => commit({ musicVolume: Number(e.target.value) }),
                    }),
                    h('span', { className: 'st-val' }, text(String(musicVolume))),
                ]),
                h('div', { className: 'st-row' }, [
                    h('label', { className: 'st-label' }, text('SFX VOLUME')),
                    h('input', {
                        type: 'range',
                        className: 'st-slider',
                        min: '0',
                        max: '100',
                        value: sfxVolume,
                        disabled: muted ? true : false,
                        oninput: (e) => commit({ sfxVolume: Number(e.target.value) }),
                    }),
                    h('span', { className: 'st-val' }, text(String(sfxVolume))),
                ]),
                h('button', {
                    className: `st-btn${muted ? ' st-muted' : ''}`,
                    onclick: () => commit({ muted: !muted }),
                }, text(muted ? '🔇 UNMUTE' : '🔊 MUTE')),
                h('button', {
                    className: `st-btn${perfOverlay ? '' : ' st-muted'}`,
                    onclick: () => commit({ perfOverlay: !perfOverlay }),
                }, text(`PERFORMANCE OVERLAY: ${perfOverlay ? 'ON' : 'OFF'}`)),
            ]),

            h('div', { className: 'st-section' }, [
                h('h2', { className: 'st-section-title' }, text('KEY BINDINGS')),
                h('div', { className: 'st-bindings' },
                    Object.entries(GAME_CONTROLS_CONFIG).map(([key, val]) =>
                        h('div', { className: 'st-binding-row' }, [
                            h('span', { className: 'st-binding-label' }, text(CONTROL_LABELS[key] ?? key.toUpperCase())),
                            h('span', { className: 'st-binding-key' }, text(val)),
                        ])
                    )
                ),
            ]),

            h('button', { className: 'st-btn st-back', onclick: onBack }, text('← BACK')),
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
