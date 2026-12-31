export const MIN_MIDI = 48; // C3
export const MAX_MIDI = 76; // E5
export const TOTAL_BEATS = 16;
export const SUBSTEPS_PER_LOOP = 64;

export const STORAGE_KEYS = {
    PRESET: 'heliot_saved_preset',
    LANG: 'heliot_lang',
    KEYBINDS: 'heliot_keybinds',
    UI_PREFS: 'heliot_ui_prefs',
    SESSION: 'heliot_active_session'
};

export const DEFAULT_KEYBINDS = {
    playStop:     'Space',
    generate:     'KeyG',
    randRhythm:   'Shift+KeyR',
    chop:         'Alt+KeyU',
    arp:          'Alt+KeyA',
    flip:         'Alt+KeyY',
    halfTime:     'Alt+KeyH',
    quantizeDrag: 'Alt+KeyQ',
    undo:         'Ctrl+KeyZ',
    redo:         'Ctrl+KeyY'
};

export const DEFAULT_KNOBS = {
    tone: 62,
    humanize: 35,
    density: 60,
    space: 45
};

export const state = {
    lang: 'en',
    key: 'E',
    scale: 'minor',
    vibe: 'nostalgic',
    sound: 'guitar',
    bpm: 128,
    structure: 'A-B',
    sectionMode: 'auto',
    barCount: 4,
    rollZoom: 1,
    rhythmPreset: '',
    layers: {
        octDown: false,
        harmony3rd: false,
        bass808Drop: false
    },
    derivedHarmony: [],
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
    baseChords: [],
    baseMelody: [],
    chordsLocked: false,
    selectedNoteIds: [],
    keybinds: { ...DEFAULT_KEYBINDS },
    uiPrefs: {
        introAnim: true,
        lightMode: false
    },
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
        barCount: state.barCount,
        chords: state.chords,
        melody: state.melody,
        baseChords: state.baseChords,
        baseMelody: state.baseMelody,
        chordsLocked: Boolean(state.chordsLocked),
        customChords: state.customChords ? [...state.customChords] : null,
        selectedNoteIds: state.selectedNoteIds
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
    state.baseChords = prev.baseChords || prev.chords;
    state.baseMelody = prev.baseMelody || prev.melody;
    state.barCount = prev.barCount || (prev.chords?.length || 4);
    state.chordsLocked = Boolean(prev.chordsLocked);
    state.customChords = prev.customChords ?? null;
    state.selectedNoteIds = prev.selectedNoteIds || [];
    return true;
}

export function redo() {
    if (!redoStack.length) return false;
    undoStack.push(cloneSnapshot());
    const next = JSON.parse(redoStack.pop());
    state.chords = next.chords;
    state.melody = next.melody;
    state.baseChords = next.baseChords || next.chords;
    state.baseMelody = next.baseMelody || next.melody;
    state.barCount = next.barCount || (next.chords?.length || 4);
    state.chordsLocked = Boolean(next.chordsLocked);
    state.customChords = next.customChords ?? null;
    state.selectedNoteIds = next.selectedNoteIds || [];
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

export function saveSessionSnapshot() {
    if (!state.chords?.length && !state.melody?.length) return;
    try {
        const payload = {
            version: 1,
            key: state.key,
            scale: state.scale,
            vibe: state.vibe,
            sound: state.sound,
            structure: state.structure,
            sectionMode: state.sectionMode,
            bpm: state.bpm,
            barCount: state.barCount,
            progIndex: state.progIndex,
            tone: state.tone,
            humanize: state.humanize,
            density: state.density,
            space: state.space,
            halfTime: Boolean(state.halfTime),
            rhythmPreset: state.rhythmPreset || '',
            layers: state.layers ? { ...state.layers } : undefined,
            chordsLocked: Boolean(state.chordsLocked),
            customChords: Array.isArray(state.customChords) ? [...state.customChords] : null,
            chords: state.chords,
            melody: state.melody,
            baseChords: state.baseChords,
            baseMelody: state.baseMelody
        };
        writeStorage(STORAGE_KEYS.SESSION, JSON.stringify(payload));
    } catch {
        // Ignore serialization/storage errors
    }
}

export function loadSessionSnapshot() {
    const raw = readStorage(STORAGE_KEYS.SESSION);
    if (!raw) return false;
    try {
        const s = JSON.parse(raw);
        if (!s || !Array.isArray(s.chords) || !s.chords.length || !Array.isArray(s.melody)) {
            return false;
        }
        const keys = ['key', 'scale', 'vibe', 'sound', 'structure', 'sectionMode', 'bpm', 'barCount', 'progIndex', 'tone', 'humanize', 'density', 'space', 'rhythmPreset'];
        keys.forEach(k => {
            if (s[k] !== undefined && s[k] !== null) state[k] = s[k];
        });
        state.halfTime = Boolean(s.halfTime);
        if (s.layers && typeof s.layers === 'object') {
            state.layers = { ...state.layers, ...s.layers };
        }
        state.chordsLocked = Boolean(s.chordsLocked);
        state.customChords = Array.isArray(s.customChords) ? [...s.customChords] : null;
        state.chords = s.chords;
        state.melody = s.melody;
        state.baseChords = Array.isArray(s.baseChords) && s.baseChords.length ? s.baseChords : s.chords;
        state.baseMelody = Array.isArray(s.baseMelody) && s.baseMelody.length ? s.baseMelody : s.melody;
        state.selectedNoteIds = [];

        // Keep UID counter strictly above restored note IDs to avoid collisions
        let maxId = uidCounter;
        for (const n of state.melody) if (typeof n?.id === 'number' && n.id >= maxId) maxId = n.id + 1;
        for (const n of state.baseMelody) if (typeof n?.id === 'number' && n.id >= maxId) maxId = n.id + 1;
        uidCounter = maxId;
        return true;
    } catch {
        return false;
    }
}
