import { DIRECTIONS } from '../config/constants.js';

export async function loadImages(sources) {
    const entries = await Promise.all(Object.entries(sources).map(async ([key, src]) => {
        const image = new Image();
        await new Promise((resolve) => {
            image.onload = resolve;
            image.onerror = resolve;
            image.src = src;
        });
        return [key, image.naturalWidth > 0 ? image : null];
    }));
    return Object.fromEntries(entries);
}

export function shuffle(items, random = Math.random) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

export function randomDirection(random = Math.random) {
    const keys = Object.keys(DIRECTIONS);
    return keys[Math.floor(random() * keys.length)];
}

export function createSeededRandom(seed) {
    let value = 2166136261;
    for (let index = 0; index < seed.length; index++) {
        value ^= seed.charCodeAt(index);
        value = Math.imul(value, 16777619);
    }
    return () => {
        value += 0x6D2B79F5;
        let next = value;
        next = Math.imul(next ^ (next >>> 15), next | 1);
        next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
        return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
}

export function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

// HUD countdowns always show whole seconds remaining (20s, 19s, ...)
export function formatSecondsLeft(ms) {
    return `${Math.max(0, Math.ceil((Number(ms) || 0) / 1000))}s`;
}

// long timers render as a clock (3:20) so they can never be mistaken
// for a short ability countdown
export function formatClock(totalSeconds) {
    const seconds = Math.max(0, Math.ceil(Number(totalSeconds) || 0));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
