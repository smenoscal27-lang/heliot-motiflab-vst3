export const MIN_MIDI = 48; // C3
export const MAX_MIDI = 76; // E5
export const TOTAL_BEATS = 16;
export const SUBSTEPS_PER_LOOP = 64;

export const STORAGE_KEYS = {
    PRESET: 'heliot_saved_preset',
    FREESOUND_KEY: 'heliot_freesound_token'
};

export const DEFAULT_KNOBS = {
    tone: 62,
    humanize: 35,
    density: 60,
    space: 45
};

export const state = {
    genre: 'rock',
    key: 'E',
    scale: 'minor',
    vibe: 'nostalgic',
    sound: 'guitar',
    bpm: 128,
    structure: 'A-B',
    tone: DEFAULT_KNOBS.tone,
    humanize: DEFAULT_KNOBS.humanize,
    density: DEFAULT_KNOBS.density,
    space: DEFAULT_KNOBS.space,
    progIndex: 0,
    tab: 'all',
    tool: 'select',
    snap: 1,
    halfTime: false,
    chords: [],
    melody: [],
    isPlaying: false
};

let uidCounter = 1;
export function nextUid() {
    return uidCounter++;
}

const MAX_HISTORY = 30;
const undoStack = [];
const redoStack = [];

function cloneSnapshot() {
    return JSON.stringify({
        chords: state.chords,
        melody: state.melody
    });
}

export function pushHistory() {
    undoStack.push(cloneSnapshot());
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
}

export function undo() {
    if (!undoStack.length) return false;
    redoStack.push(cloneSnapshot());
    const prev = JSON.parse(undoStack.pop());
    state.chords = prev.chords;
    state.melody = prev.melody;
    return true;
}

export function redo() {
    if (!redoStack.length) return false;
    undoStack.push(cloneSnapshot());
    const next = JSON.parse(redoStack.pop());
    state.chords = next.chords;
    state.melody = next.melody;
    return true;
}

export function readStorage(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function writeStorage(key, value) {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

export function removeStorage(key) {
    try {
        localStorage.removeItem(key);
        return true;
    } catch {
        return false;
    }
}
