export class PerformanceMonitor {
    constructor(options = {}) {
        this._targetFps = options.targetFps ?? 60;
        this._frameBudgetMs = 1000 / this._targetFps;
        this._dropThresholdMs = this._frameBudgetMs * (options.dropThresholdRatio ?? 1.2);
        this._hudUpdateMs = options.hudUpdateMs ?? 500;
        this._toggleKey = options.toggleKey ?? 'F3';
        this._visible = options.visible ?? true;
        this._frames = 0;
        this._totalFrameMs = 0;
        this._worstFrameMs = 0;
        this._maxEventLoopLagMs = 0;
        this._droppedFrames = 0;
        this._longTasks = 0;
        this._maxLongTaskMs = 0;
        this._fps = 0;
        this._sampleStartedAt = 0;
        this._lastFrameAt = 0;
        this._nextHudUpdate = 0;
        this._rafId = 0;
        this._hud = this._createHud();
        this._onKeyDown = (event) => this._handleKeyDown(event);
        document.addEventListener('keydown', this._onKeyDown);
        this._observeLongTasks();
        this._startRafLoop();
    }

    _createHud() {
        const hud = document.createElement('div');
        hud.id = 'performance-monitor';
        hud.hidden = !this._visible;
        hud.textContent = 'FPS --';
        document.body.appendChild(hud);
        return hud;
    }

    _handleKeyDown(event) {
        if (event.key !== this._toggleKey) {
            return;
        }
        event.preventDefault();
        this._visible = !this._visible;
        this._hud.hidden = !this._visible;
    }

    setVisible(visible) {
        this._visible = Boolean(visible);
        this._hud.hidden = !this._visible;
    }

    _observeLongTasks() {
        if (!('PerformanceObserver' in globalThis)) {
            return;
        }
        try {
            this._longTaskObserver = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    this._longTasks++;
                    this._maxLongTaskMs = Math.max(this._maxLongTaskMs, entry.duration);
                }
            });
            this._longTaskObserver.observe({ entryTypes: ['longtask'] });
        }
        catch {
            this._longTaskObserver = null;
        }
    }

    _startRafLoop() {
        this._rafId = requestAnimationFrame((time) => this._sampleFrame(time));
    }

    _sampleFrame(time) {
        if (this._lastFrameAt === 0) {
            this._lastFrameAt = time;
            this._sampleStartedAt = time;
            this._nextHudUpdate = time + this._hudUpdateMs;
            this._startRafLoop();
            return;
        }

        const frameMs = time - this._lastFrameAt;
        this._lastFrameAt = time;
        this._recordFrame(frameMs, time);
        this._startRafLoop();
    }

    _recordFrame(frameMs, now) {
        if (!Number.isFinite(frameMs) || frameMs <= 0) {
            return;
        }

        const eventLoopLagMs = Math.max(0, frameMs - this._frameBudgetMs);
        this._frames++;
        this._totalFrameMs += frameMs;
        this._worstFrameMs = Math.max(this._worstFrameMs, frameMs);
        this._maxEventLoopLagMs = Math.max(this._maxEventLoopLagMs, eventLoopLagMs);

        if (frameMs > this._dropThresholdMs) {
            this._droppedFrames += Math.max(1, Math.round(frameMs / this._frameBudgetMs) - 1);
        }

        if (now >= this._nextHudUpdate) {
            this._renderHud(frameMs);
            this._resetSample(now);
        }
    }

    _renderHud(lastFrameMs) {
        if (!this._visible) {
            return;
        }

        const elapsedSeconds = Math.max((this._lastFrameAt - this._sampleStartedAt) / 1000, 0.001);
        this._fps = this._frames / elapsedSeconds;
        const averageFrameMs = this._frames > 0
            ? this._totalFrameMs / this._frames
            : 0;

        this._hud.dataset.status = this._getStatus(this._fps, this._worstFrameMs);
        this._hud.textContent = [
            `FPS ${this._fps.toFixed(0)}`,
            `Frame ${averageFrameMs.toFixed(1)}ms`,
            `Worst ${this._worstFrameMs.toFixed(1)}ms`,
            `Drops ${this._droppedFrames}`,
            `Lag ${this._maxEventLoopLagMs.toFixed(1)}ms`,
            `Long tasks ${this._longTasks} / ${this._maxLongTaskMs.toFixed(1)}ms`,
            `Last ${lastFrameMs.toFixed(1)}ms`
        ].join(' | ');
    }

    _getStatus(fps, worstFrameMs) {
        if (fps >= 58 && worstFrameMs <= this._dropThresholdMs) {
            return 'good';
        }
        if (fps >= 50 && worstFrameMs <= 34) {
            return 'warn';
        }
        return 'bad';
    }

    _resetSample(now) {
        this._frames = 0;
        this._totalFrameMs = 0;
        this._worstFrameMs = 0;
        this._maxEventLoopLagMs = 0;
        this._droppedFrames = 0;
        this._sampleStartedAt = now;
        this._nextHudUpdate = now + this._hudUpdateMs;
    }

    destroy() {
        cancelAnimationFrame(this._rafId);
        document.removeEventListener('keydown', this._onKeyDown);
        this._longTaskObserver?.disconnect();
        this._hud.remove();
    }
}
