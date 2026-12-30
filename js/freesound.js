// Freesound API v2 client with LRU search cache & AbortController

import { STORAGE_KEYS, readStorage, writeStorage, removeStorage } from './state.js';

const FREESOUND_SEARCH_URL = 'https://freesound.org/apiv2/search/text/';
const MAX_CACHE_ENTRIES = 25;
const searchCache = new Map();

let previewAudio = null;
let activePreviewUrl = '';
let activeController = null;

export function getFreesoundToken() {
    return (readStorage(STORAGE_KEYS.FREESOUND_KEY) || '').trim();
}

export function saveFreesoundToken(token) {
    const clean = (token || '').trim();
    searchCache.clear();
    if (!clean) {
        removeStorage(STORAGE_KEYS.FREESOUND_KEY);
        return '';
    }
    writeStorage(STORAGE_KEYS.FREESOUND_KEY, clean);
    return clean;
}

export async function searchFreesound(query, pageSize = 8) {
    const token = getFreesoundToken();
    if (!token) {
        return { ok: false, error: 'NO_TOKEN', results: [] };
    }

    const q = (query || '').trim() || 'vinyl crackle';
    const cacheKey = `${q.toLowerCase()}::${pageSize}`;
    if (searchCache.has(cacheKey)) {
        return { ok: true, error: null, results: searchCache.get(cacheKey), cached: true };
    }

    if (activeController) {
        activeController.abort();
    }
    activeController = new AbortController();

    const params = new URLSearchParams({
        query: q,
        fields: 'id,name,duration,username,previews,tags',
        page_size: String(pageSize),
        token
    });

    try {
        const res = await fetch(`${FREESOUND_SEARCH_URL}?${params.toString()}`, {
            signal: activeController.signal
        });
        if (res.status === 401 || res.status === 403) {
            return { ok: false, error: 'INVALID_TOKEN', results: [] };
        }
        if (!res.ok) {
            return { ok: false, error: `HTTP_${res.status}`, results: [] };
        }
        const data = await res.json();
        const results = (data.results || [])
            .map(item => ({
                id: item.id,
                name: item.name || `Sample #${item.id}`,
                duration: Number(item.duration || 0).toFixed(1),
                username: item.username || 'freesound',
                previewUrl: item.previews?.['preview-hq-mp3'] || item.previews?.['preview-lq-mp3'] || '',
                tags: Array.isArray(item.tags) ? item.tags.slice(0, 3) : []
            }))
            .filter(item => Boolean(item.previewUrl));

        if (searchCache.size >= MAX_CACHE_ENTRIES) {
            const firstKey = searchCache.keys().next().value;
            searchCache.delete(firstKey);
        }
        searchCache.set(cacheKey, results);

        return { ok: true, error: null, results };
    } catch (err) {
        if (err && err.name === 'AbortError') {
            return { ok: false, error: 'ABORTED', results: [] };
        }
        return { ok: false, error: 'NETWORK', results: [] };
    }
}

export function stopSamplePreview() {
    if (previewAudio) {
        try {
            previewAudio.pause();
            previewAudio.currentTime = 0;
        } catch {}
    }
    activePreviewUrl = '';
}

export async function toggleSamplePreview(url, onStateChange) {
    if (!url) return false;

    if (activePreviewUrl === url && previewAudio && !previewAudio.paused) {
        stopSamplePreview();
        if (onStateChange) onStateChange(null);
        return false;
    }

    stopSamplePreview();
    if (!previewAudio) {
        previewAudio = new Audio();
        previewAudio.volume = 0.78;
    }

    activePreviewUrl = url;
    previewAudio.src = url;
    previewAudio.onended = () => {
        activePreviewUrl = '';
        if (onStateChange) onStateChange(null);
    };

    try {
        await previewAudio.play();
        if (onStateChange) onStateChange(url);
        return true;
    } catch {
        activePreviewUrl = '';
        if (onStateChange) onStateChange(null);
        return false;
    }
}

export async function downloadSampleFile(sample) {
    if (!sample || !sample.previewUrl) return false;
    const safeName = (sample.name || `freesound_${sample.id}`)
        .replace(/[^a-zA-Z0-9_\-. ]+/g, '_')
        .replace(/\s+/g, '_')
        .slice(0, 50);
    const filename = safeName.endsWith('.mp3') ? safeName : `${safeName}.mp3`;

    try {
        const res = await fetch(sample.previewUrl);
        if (!res.ok) throw new Error('Fetch failed');
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        return true;
    } catch {
        const a = document.createElement('a');
        a.href = sample.previewUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.download = filename;
        a.click();
        return true;
    }
}
