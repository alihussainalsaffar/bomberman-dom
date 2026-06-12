import { h, text } from '../framework/dom.js';
import { createApp } from '../framework/renderer.js';
import { createStore } from '../framework/store.js';
import { GAME_CONTROLS_CONFIG } from '../config/GameRuntimeConfig.js';

const SETTINGS_KEY = 'bombermanSettings';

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

function loadSettings() {
    try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) {
            const s = JSON.parse(raw);
            return {
                musicVolume: s.musicVolume ?? 80,
                sfxVolume:   s.sfxVolume   ?? 70,
                muted:       s.muted       ?? false,
            };
        }
    } catch {}
    return { musicVolume: 80, sfxVolume: 70, muted: false };
}

function saveSettings(state) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        musicVolume: state.musicVolume,
        sfxVolume:   state.sfxVolume,
        muted:       state.muted,
    }));
}

export function createSettingsUI({ surface, audio, onBack }) {
    const overlay = document.createElement('div');
    overlay.id = 'settings-overlay';
    surface.appendChild(overlay);

    const initial = loadSettings();
    const store = createStore(initial);

    audio.setMusicVolume(initial.musicVolume / 100);
    audio.setSfxVolume(initial.sfxVolume / 100);
    audio.setMuted(initial.muted);

    function commit(patch) {
        store.update(patch);
        const s = store.getState();
        saveSettings(s);
        audio.setMusicVolume(s.musicVolume / 100);
        audio.setSfxVolume(s.sfxVolume / 100);
        audio.setMuted(s.muted);
    }

    const view = ({ state }) => {
        const { musicVolume, sfxVolume, muted } = state;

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
