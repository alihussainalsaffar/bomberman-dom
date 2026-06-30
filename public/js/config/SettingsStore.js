// Persistent player settings (volume, mute, …).
// Single source of truth so settings survive page reloads and new modules
// can hook in by extending DEFAULT_SETTINGS + the load/save/apply helpers.

export const SETTINGS_KEY = 'bombermanSettings';

export const DEFAULT_SETTINGS = {
    musicVolume: 80,
    sfxVolume:   70,
    muted:       false,
};

// Raw persisted settings, or null when the player has never changed any.
export function readStoredSettings() {
    try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

// Full settings object with any missing fields filled from the defaults.
export function loadSettings() {
    const stored = readStoredSettings() ?? {};
    return {
        musicVolume: stored.musicVolume ?? DEFAULT_SETTINGS.musicVolume,
        sfxVolume:   stored.sfxVolume   ?? DEFAULT_SETTINGS.sfxVolume,
        muted:       stored.muted       ?? DEFAULT_SETTINGS.muted,
    };
}

// Persist the current settings so they are restored next session.
export function saveSettings(settings) {
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({
            musicVolume: settings.musicVolume,
            sfxVolume:   settings.sfxVolume,
            muted:       settings.muted,
        }));
    } catch {}
}

// Push a settings object into the AudioManager (volumes are stored 0–100).
export function applyAudioSettings(audio, settings) {
    audio.setMusicVolume(settings.musicVolume / 100);
    audio.setSfxVolume(settings.sfxVolume / 100);
    audio.setMuted(settings.muted);
}

// Run once at startup: only override the audio defaults when the player
// has previously changed (and therefore persisted) their settings.
export function applyStoredAudioSettings(audio) {
    if (readStoredSettings()) {
        applyAudioSettings(audio, loadSettings());
    }
}
