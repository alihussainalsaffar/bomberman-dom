import { createElement, text } from '../framework/dom.js';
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

        return createElement('div', { className: 'st-wrap' }, [
            createElement('h1', { className: 'st-title' }, text('SETTINGS')),

            createElement('div', { className: 'st-section' }, [
                createElement('div', { className: 'st-row' }, [
                    createElement('label', { className: 'st-label' }, text('MUSIC VOLUME')),
                    createElement('input', {
                        type: 'range',
                        className: 'st-slider',
                        min: '0',
                        max: '100',
                        value: musicVolume,
                        disabled: muted ? true : false,
                        oninput: (e) => commit({ musicVolume: Number(e.target.value) }),
                    }),
                    createElement('span', { className: 'st-val' }, text(String(musicVolume))),
                ]),
                createElement('div', { className: 'st-row' }, [
                    createElement('label', { className: 'st-label' }, text('SFX VOLUME')),
                    createElement('input', {
                        type: 'range',
                        className: 'st-slider',
                        min: '0',
                        max: '100',
                        value: sfxVolume,
                        disabled: muted ? true : false,
                        oninput: (e) => commit({ sfxVolume: Number(e.target.value) }),
                    }),
                    createElement('span', { className: 'st-val' }, text(String(sfxVolume))),
                ]),
                createElement('button', {
                    className: `st-btn${muted ? ' st-muted' : ''}`,
                    onclick: () => commit({ muted: !muted }),
                }, text(muted ? '🔇 UNMUTE' : '🔊 MUTE')),
                createElement('button', {
                    className: `st-btn${perfOverlay ? '' : ' st-muted'}`,
                    onclick: () => commit({ perfOverlay: !perfOverlay }),
                }, text(`PERFORMANCE OVERLAY: ${perfOverlay ? 'ON' : 'OFF'}`)),
            ]),

            createElement('div', { className: 'st-section' }, [
                createElement('h2', { className: 'st-section-title' }, text('KEY BINDINGS')),
                createElement('div', { className: 'st-bindings' },
                    Object.entries(GAME_CONTROLS_CONFIG).map(([key, val]) =>
                        createElement('div', { className: 'st-binding-row' }, [
                            createElement('span', { className: 'st-binding-label' }, text(CONTROL_LABELS[key] ?? key.toUpperCase())),
                            createElement('span', { className: 'st-binding-key' }, text(val)),
                        ])
                    )
                ),
            ]),

            createElement('button', { className: 'st-btn st-back', onclick: onBack }, text('← BACK')),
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
