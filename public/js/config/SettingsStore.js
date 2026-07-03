// Persistent player settings. Add new settings here and they get
// saved/loaded with the rest.

export const SETTINGS_KEY = 'bombermanSettings';

export const DEFAULT_SETTINGS = {
    musicVolume: 80,
    sfxVolume:   70,
    muted:       false,
    perfOverlay: true,
};

// Returns null when the player never changed anything.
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

export function loadSettings() {
    const stored = readStoredSettings() ?? {};
    return {
        musicVolume: stored.musicVolume ?? DEFAULT_SETTINGS.musicVolume,
        sfxVolume:   stored.sfxVolume   ?? DEFAULT_SETTINGS.sfxVolume,
        muted:       stored.muted       ?? DEFAULT_SETTINGS.muted,
        perfOverlay: stored.perfOverlay ?? DEFAULT_SETTINGS.perfOverlay,
    };
}

export function saveSettings(settings) {
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({
            musicVolume: settings.musicVolume,
            sfxVolume:   settings.sfxVolume,
            muted:       settings.muted,
            perfOverlay: settings.perfOverlay,
        }));
    } catch {}
}

// Volumes are stored as 0-100, AudioManager wants 0-1.
export function applyAudioSettings(audio, settings) {
    audio.setMusicVolume(settings.musicVolume / 100);
    audio.setSfxVolume(settings.sfxVolume / 100);
    audio.setMuted(settings.muted);
}

// Startup only: leave the defaults alone unless the player saved something.
export function applyStoredAudioSettings(audio) {
    if (readStoredSettings()) {
        applyAudioSettings(audio, loadSettings());
    }
}
