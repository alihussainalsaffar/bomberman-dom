const AUDIO_SOURCES = {
    title:         '/game/music/stage/title-screen.mp3',
    stageTheme:    '/game/music/stage/stage-theme.mp3',
    findDoor:      '/game/music/character/find_the_door.mp3',
    levelStart:    '/game/music/stage/level-start.mp3',
    levelComplete: '/game/music/stage/level-complete.mp3',
    bonusTheme:    '/game/music/stage/bonus-theme.mp3',
    gameOver:      '/game/music/stage/game-over.mp3',
    putBomb:       '/game/music/bomb/put-bomb.wav',
    explosion:     '/game/music/bomb/explosion.mp3',
    powerUp:       '/game/music/character/power-up.wav',
    died:          '/game/music/character/just-died.mp3',
    lose:          '/game/music/character/lose.wav',
    lastEnemy:     '/game/music/enemy/last-enemy.wav',
    walk1:         '/game/music/character/walk.mp3',
    walk2:         '/game/music/character/walk-2.mp3',
};

export class AudioManager {
    constructor() {
        this._music = null;
        this._musicKey = null;
        this._walkToggle = false;
        this._walkCooldown = 0;
        this._musicVolume = 0.45;
        this._sfxVolume = 0.7;
        this._muted = false;
        this._unlockArmed = false;
    }

    setMusicVolume(v) {
        this._musicVolume = v;
        if (this._music) {
            this._music.volume = this._muted ? 0 : v;
        }
    }

    setSfxVolume(v) {
        this._sfxVolume = v;
    }

    setMuted(bool) {
        this._muted = bool;
        if (this._music) {
            this._music.volume = bool ? 0 : this._musicVolume;
        }
    }

    playMusic(key) {
        if (this._musicKey === key && this._music && !this._music.paused) {
            return;
        }
        this._stopMusic();
        const audio = new Audio(AUDIO_SOURCES[key]);
        audio.loop = true;
        audio.volume = this._muted ? 0 : this._musicVolume;
        this._music = audio;
        this._musicKey = key;
        // Browsers block audio until the first user gesture. If this play is
        // rejected (e.g. the main menu music on launch), resume it on the next
        // interaction instead of silently giving up.
        audio.play().catch(() => this._armAutoplayUnlock());
    }

    _armAutoplayUnlock() {
        if (this._unlockArmed) return;
        this._unlockArmed = true;
        const resume = () => {
            window.removeEventListener('pointerdown', resume);
            window.removeEventListener('keydown', resume);
            window.removeEventListener('touchstart', resume);
            this._unlockArmed = false;
            if (this._music && this._music.paused) {
                this._music.play().catch(() => {});
            }
        };
        window.addEventListener('pointerdown', resume);
        window.addEventListener('keydown', resume);
        window.addEventListener('touchstart', resume);
    }

    stopMusic() {
        this._stopMusic();
        this._musicKey = null;
    }

    _stopMusic() {
        if (this._music) {
            this._music.pause();
            this._music.currentTime = 0;
            this._music = null;
        }
    }

    playSound(key) {
        const src = AUDIO_SOURCES[key];
        if (!src) return;
        const audio = new Audio(src);
        audio.volume = this._muted ? 0 : this._sfxVolume;
        audio.play().catch(() => {});
    }

    playWalk(dt) {
        this._walkCooldown -= dt;
        if (this._walkCooldown > 0) return;
        this._walkCooldown = 0.32;
        this._walkToggle = !this._walkToggle;
        this.playSound(this._walkToggle ? 'walk1' : 'walk2');
    }

    resetWalk() {
        this._walkCooldown = 0;
    }
}
