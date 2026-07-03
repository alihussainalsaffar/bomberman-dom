
export class ViewportManager {
    requestViewportFit() {
        if (this.viewportFitRaf) {
            return;
        }

        this.viewportFitRaf = requestAnimationFrame(() => {
            this.viewportFitRaf = 0;
            this.fitSurfaceToViewport();
        });
    }

    fitSurfaceToViewport() {
        const baseWidth = this.surface.offsetWidth || this.config.width;
        const baseHeight = this.surface.offsetHeight || this.config.height;
        const powerBar = document.getElementById('powerup-bar');
        const controls = document.getElementById('game-controls');
        const isMultiplayerPlaying = this.container.dataset.multiplayer === 'playing';
        const chatWidth = isMultiplayerPlaying && !this.multiplayer.root.hidden
            ? this.multiplayer.root.offsetWidth
            : 0;
        const chatGap = chatWidth > 0 ? 16 : 0;
        const reservedHeight = (powerBar?.offsetHeight ?? 0) + (controls?.offsetHeight ?? 0) + 16;
        const availableWidth = Math.max(1, window.innerWidth - chatWidth - chatGap - 16);
        const availableHeight = Math.max(1, window.innerHeight - reservedHeight);
        const scale = Math.min(1, availableWidth / baseWidth, availableHeight / baseHeight);

        // set on :root so the HUD bar and controls can use the same values
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--game-scale', String(scale));
        rootStyle.setProperty('--game-fit-width', `${Math.ceil(baseWidth * scale)}px`);
        rootStyle.setProperty('--game-fit-height', `${Math.ceil(baseHeight * scale)}px`);
    }

}
