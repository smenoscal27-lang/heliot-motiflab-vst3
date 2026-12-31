import {
    MIN_MIDI,
    MAX_MIDI,
    DEFAULT_KNOBS,
    DEFAULT_KEYBINDS,
    STORAGE_KEYS,
    state,
    nextUid,
    pushHistory,
    undo,
    redo,
    readStorage,
    writeStorage,
    saveSessionSnapshot
} from './state.js';
import {
    NOTES,
    VIBE_PROFILES,
    PRESETS,
    getTotalBeats,
    scalePCs,
    parseChordString,
    generateCompositionData,
    applyCompositionKnobs,
    applyRhythmPreset,
    randomizeMelodyRhythm,
    generateIdeaFromSeed,
    buildDerivedLayers,
    quantizeNotes,
    flipNotes,
    chopNotes,
    arpeggiateChords,
    strumChords,
    randomizeNotes,
    transposeNotes,
    shiftNotesStep,
    nudgeNotesOffset,
    legatoNotes,
    duplicateNotes,
    scaleSelectedVelocity,
    deleteSelectedNotes
} from './theory.js';
import {
    ensureAudio,
    auditionChord,
    auditionNote,
    startLiveNote,
    stopLiveNote,
    updateMasterTone,
    togglePlay,
    stopPlayback,
    setAudioFrameListener,
    setMidiOutputHooks,
    resetPlayheadPosition
} from './audio.js';
import { buildMidiBytes, getMidiFilename } from './midi.js';
import {
    initWebMIDI,
    refreshWebMIDI,
    setSelectedMidiInput,
    setSelectedMidiOutput,
    sendLiveMidiNote,
    stopAllLiveMidi
} from './webmidi.js';
import {
    recordMidiSeedNote,
    getMidiSeedNotes,
    analyzeReferenceAudioFile
} from './idea_fuel.js';
import { t } from './i18n.js';

const SOUND_ICONS = {
    guitar: '<svg width="32" height="32" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M27.5 4.5l4 4-2.5 2.5-4-4 2.5-2.5z" fill="currentColor" fill-opacity="0.25"/><path d="M26 10l-9.5 9.5"/><path d="M16.5 14.5c-3-1.2-6.5.2-8.2 3.2-1.8 3.2-1.5 7.5 1 10 2.5 2.5 6.8 2.8 10 1 3-1.7 4.4-5.2 3.2-8.2l-6-6z" fill="currentColor" fill-opacity="0.28"/><circle cx="14.5" cy="21.5" r="2.2" fill="#101115"/><line x1="11" y1="25" x2="14" y2="28"/></svg>',
    keys: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="14" rx="2"/><line x1="8" y1="5" x2="8" y2="14"/><line x1="12" y1="5" x2="12" y2="14"/><line x1="16" y1="5" x2="16" y2="14"/></svg>',
    pluck: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    bell: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    pad: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/></svg>',
    strings: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="10" x2="20" y2="10"/><line x1="4" y1="14" x2="20" y2="14"/><line x1="4" y1="18" x2="20" y2="18"/></svg>'
};

const PLAY_SVG = '<path d="M6 4l15 8-15 8V4z"/>';
const PAUSE_SVG = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';

const SNAP_KEYS = {
    1: { val: 1, label: '1/4' },
    2: { val: 0.5, label: '1/8' },
    3: { val: 0.25, label: '1/16' },
    4: { val: 0.3333, label: '1/8T' },
    5: { val: 0.1667, label: '1/16T' }
};

const KEYBIND_ORDER = [
    'playStop', 'generate', 'randRhythm', 'chop', 'arp',
    'flip', 'halfTime', 'quantizeDrag', 'undo', 'redo'
];

let toastTimer = null;
let editingChordIndex = null;
let visBars = [];
let lastWebMidiStatus = null;
let currentDragMidi = null;
let listeningKeyAction = null;
let lastRefAnalysis = null;

function tr(key, vars = {}) {
    return t(state.lang, key, vars);
}

function loadKeybinds() {
    try {
        const raw = readStorage(STORAGE_KEYS.KEYBINDS);
        if (!raw) return { ...DEFAULT_KEYBINDS };
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_KEYBINDS, ...parsed };
    } catch {
        return { ...DEFAULT_KEYBINDS };
    }
}

function saveKeybinds() {
    writeStorage(STORAGE_KEYS.KEYBINDS, JSON.stringify(state.keybinds));
}

function eventToCombo(e) {
    const modKeys = ['Control', 'Alt', 'Shift', 'Meta', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'ShiftLeft', 'ShiftRight', 'MetaLeft', 'MetaRight'];
    if (modKeys.includes(e.key) || modKeys.includes(e.code)) return null;

    let base = e.code || '';
    if (!base) {
        if (e.key === ' ' || e.key === 'Spacebar') base = 'Space';
        else if (/^[a-z]$/i.test(e.key)) base = `Key${e.key.toUpperCase()}`;
        else if (/^[0-9]$/.test(e.key)) base = `Digit${e.key}`;
        else base = e.key;
    }
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');
    parts.push(base);
    return parts.join('+');
}

function formatKeyCombo(combo) {
    if (!combo) return '—';
    return combo
        .replace(/Key([A-Z])/g, '$1')
        .replace(/Digit([0-9])/g, '$1');
}

function findKeybindConflicts(kb) {
    const byCombo = new Map();
    KEYBIND_ORDER.forEach(action => {
        const combo = kb[action];
        if (!combo) return;
        if (!byCombo.has(combo)) byCombo.set(combo, []);
        byCombo.get(combo).push(action);
    });
    const conflictedActions = new Set();
    const conflictCombos = [];
    byCombo.forEach((actions, combo) => {
        if (actions.length > 1) {
            conflictCombos.push(formatKeyCombo(combo));
            actions.forEach(a => conflictedActions.add(a));
        }
    });
    return { conflictedActions, conflictCombos };
}

function renderKeybindsUI() {
    const listEl = el('keybinds-list');
    const warnEl = el('keybind-conflict-msg');
    const { conflictedActions, conflictCombos } = findKeybindConflicts(state.keybinds);

    if (warnEl) {
        warnEl.hidden = conflictCombos.length === 0;
        if (conflictCombos.length > 0) {
            warnEl.textContent = tr('keybind_conflict', { combo: conflictCombos.join(', ') });
        }
    }

    if (listEl) {
        listEl.innerHTML = '';
        const frag = document.createDocumentFragment();
        KEYBIND_ORDER.forEach(action => {
            const row = document.createElement('div');
            row.className = `keybind-row${conflictedActions.has(action) ? ' conflict' : ''}`;

            const lbl = document.createElement('span');
            lbl.className = 'keybind-name';
            lbl.textContent = tr(`kb_${action}`);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `keybind-btn${listeningKeyAction === action ? ' listening' : ''}`;
            btn.dataset.kbAction = action;
            btn.textContent = listeningKeyAction === action
                ? tr('keybind_press')
                : formatKeyCombo(state.keybinds[action]);

            row.appendChild(lbl);
            row.appendChild(btn);
            frag.appendChild(row);
        });
        listEl.appendChild(frag);
    }

    // Keep action tooltips synced with user's configured shortcuts
    const tipMap = {
        'play-btn': `Play / Pause (${formatKeyCombo(state.keybinds.playStop)})`,
        'generate-btn': `${tr('generate')} (${formatKeyCombo(state.keybinds.generate)})`,
        'rand-rhythm-btn': `${tr('tool_rand_rhythm')} (${formatKeyCombo(state.keybinds.randRhythm)})`,
        'chop-btn': `Chop / Slicer (${formatKeyCombo(state.keybinds.chop)})`,
        'arp-btn': `Arpeggiator (${formatKeyCombo(state.keybinds.arp)})`,
        'flip-btn': `Flip / Reverse (${formatKeyCombo(state.keybinds.flip)})`,
        'halftime-btn': `Half-Time 0.5x (${formatKeyCombo(state.keybinds.halfTime)})`,
        'quantize-btn': `Quantize + Drag .mid (${formatKeyCombo(state.keybinds.quantizeDrag)})`,
        'undo-btn': `Undo (${formatKeyCombo(state.keybinds.undo)})`,
        'redo-btn': `Redo (${formatKeyCombo(state.keybinds.redo)})`
    };
    Object.entries(tipMap).forEach(([id, title]) => {
        const node = el(id);
        if (node) node.title = title;
    });
}

function updateMidiSeedBadge() {
    const badge = el('midi-seed-count');
    if (badge) {
        const count = getMidiSeedNotes().length;
        badge.textContent = `${count} notes`;
    }
}

const keyElsByMidi = new Map();
const rowElsByMidi = new Map();
const melodyMap = new Map();
let rollViewportWidth = 800;
let rollCanvasWidth = 800;
let renderedGridBars = -1;
let lastUiPlaying = null;
let lastActiveBar = -1;
let lastPlayheadVisible = false;

function getBarCount() {
    return Math.max(1, state.chords?.length || state.barCount || 4);
}

function getTotalLoopBeats() {
    return Math.max(getBarCount() * 4, getTotalBeats(state.chords, state.melody));
}

const chopCfg = { step: 0.25, gate: 0.78, barIndex: null };
const arpCfg = { mode: 'up-down', step: 0.5, octaves: 1, gate: 0.80 };

function el(id) {
    return document.getElementById(id);
}

export function showToast(msg) {
    const t = el('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function clearPresetOverrides() {
    state.customChords = null;
    state.chordsLocked = false;
    state.voicing = null;
    state.contour = null;
}

function regenerateLocal(saveHist = true) {
    if (saveHist && state.melody.length) pushHistory();
    const keepUserChords = Boolean(state.chordsLocked && state.chords?.length);
    const genParams = keepUserChords
        ? {
            ...state,
            lockedChords: (state.baseChords?.length === state.chords.length ? state.baseChords : state.chords).map(c => ({
                ...c,
                midiNotes: [...(c.midiNotes || [])],
                strumOffsets: [...(c.strumOffsets || (c.midiNotes || []).map(() => 0))]
            }))
        }
        : state;
    const { chords, melody, baseChords, baseMelody } = generateCompositionData(genParams, nextUid);
    state.chords = chords;
    state.melody = melody;
    state.baseChords = baseChords;
    state.baseMelody = baseMelody;
    state.selectedNoteIds = [];
    syncDerivedLayersState();
    saveSessionSnapshot();
}

export function syncDerivedLayersState() {
    const srcChords = state.baseChords.length === state.chords.length ? state.baseChords : state.chords;
    const { harmonyNotes, effectiveChords } = buildDerivedLayers(state.melody, srcChords, state, nextUid);
    state.derivedHarmony = harmonyNotes;
    if (effectiveChords.length === state.chords.length) {
        state.chords = state.chords.map((c, idx) => ({
            ...c,
            bassHits: effectiveChords[idx].bassHits,
            bassDropStart: effectiveChords[idx].bassDropStart
        }));
    }
    el('layer-oct-btn')?.classList.toggle('active', Boolean(state.layers?.octDown));
    el('layer-3rd-btn')?.classList.toggle('active', Boolean(state.layers?.harmony3rd));
    el('layer-808-btn')?.classList.toggle('active', Boolean(state.layers?.bass808Drop));
}

function syncBaseFromActive() {
    state.baseChords = state.chords.map(c => ({
        ...c,
        midiNotes: [...(c.midiNotes || [])],
        strumOffsets: [...(c.strumOffsets || [])]
    }));
    state.baseMelody = state.melody.map(n => ({
        ...n,
        baseDur: n.baseDur ?? n.dur,
        baseVel: n.baseVel ?? n.velocity,
        jitTime: n.jitTime ?? 0,
        jitVel: n.jitVel ?? 0,
        densityTier: 0
    }));
    syncDerivedLayersState();
    saveSessionSnapshot();
}

function applyKnobExpressionToUI() {
    if (!state.baseChords.length && !state.baseMelody.length) return;
    const { chords, melody } = applyCompositionKnobs(state.baseChords, state.baseMelody, state);
    state.chords = chords;
    state.melody = melody;
    syncDerivedLayersState();
    saveSessionSnapshot();
    const validIds = new Set(melody.map(n => n.id));
    state.selectedNoteIds = (state.selectedNoteIds || []).filter(id => validIds.has(id));
    renderPianoRoll();
    renderVelocity();
}

export function syncControlsFromState() {
    el('key-select').value = state.key;
    el('scale-select').value = state.scale;
    el('vibe-select').value = state.vibe;
    el('sound-select').value = state.sound;
    el('bpm-input').value = state.bpm;
    const secSel = el('section-select');
    if (secSel) secSel.value = state.sectionMode || 'auto';
    const barsSel = el('bars-select');
    if (barsSel) {
        const lenStr = String(state.barCount || getBarCount());
        if (Array.from(barsSel.options).some(o => o.value === lenStr)) {
            barsSel.value = lenStr;
        }
    }
    el('halftime-btn')?.classList.toggle('active', state.halfTime);
    el('layer-oct-btn')?.classList.toggle('active', Boolean(state.layers?.octDown));
    el('layer-3rd-btn')?.classList.toggle('active', Boolean(state.layers?.harmony3rd));
    el('layer-808-btn')?.classList.toggle('active', Boolean(state.layers?.bass808Drop));
    document.querySelectorAll('.struct-btn').forEach(b => b.classList.toggle('active', b.dataset.struct === state.structure));
    ['tone', 'humanize', 'density', 'space'].forEach(k => drawKnob(k, state[k]));
    updateSoundIcon();
    updateMasterTone();
}

function downloadMidiFile() {
    saveSessionSnapshot();
    const data = buildMidiBytes({
        bpm: state.bpm,
        chords: state.chords,
        melody: state.melody,
        harmonyNotes: state.derivedHarmony || [],
        halfTime: state.halfTime
    });
    const filename = getMidiFilename({
        vibe: state.vibe,
        key: state.key,
        scale: state.scale,
        chordsCount: getBarCount(),
        halfTime: state.halfTime
    });

    // Inside JUCE WebView2 VST3, use native Save dialog instead of <a download> blob navigation
    if (window.heliotNative?.isVST3 && typeof window.heliotNative.saveMidiBase64 === 'function') {
        window.heliotNative.saveMidiBase64(uint8ToBase64(data), filename);
        return;
    }

    const url = URL.createObjectURL(new Blob([data], { type: 'audio/midi' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function uint8ToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
}

function buildDragMidiPayload() {
    saveSessionSnapshot();
    const bytes = buildMidiBytes({
        bpm: state.bpm,
        chords: state.chords,
        melody: state.melody,
        harmonyNotes: state.derivedHarmony || [],
        halfTime: state.halfTime
    });
    const filename = getMidiFilename({
        vibe: state.vibe,
        key: state.key,
        scale: state.scale,
        chordsCount: getBarCount(),
        halfTime: state.halfTime
    });
    const allLabels = state.chords.map(c => c.label).join(' - ');
    const chipLabels = state.chords.length > 6
        ? `${state.chords.slice(0, 4).map(c => c.label).join(' - ')} … (${state.chords.length}B)`
        : allLabels;
    const summary = `${allLabels} (${state.bpm} BPM${state.halfTime ? ' • 0.5x' : ''})`;
    currentDragMidi = {
        filename,
        base64: uint8ToBase64(bytes),
        summary
    };
    const fileEl = el('drag-midi-filename');
    const chordsEl = el('drag-midi-chords');
    if (fileEl) fileEl.textContent = filename;
    if (chordsEl) chordsEl.textContent = `${chipLabels} (${state.bpm} BPM)`;
    return currentDragMidi;
}

function prepareDragMidiChip(focusChip = true) {
    buildDragMidiPayload();
    const bar = el('drag-midi-bar');
    if (bar) bar.hidden = false;
    if (focusChip) {
        el('drag-midi-chip')?.focus({ preventScroll: true });
    }
}

function applyLanguage() {
    document.documentElement.lang = state.lang === 'es' ? 'es' : 'en';
    document.querySelectorAll('[data-i18n]').forEach(node => {
        node.textContent = tr(node.dataset.i18n);
    });
    const langSel = el('lang-select');
    if (langSel) langSel.value = state.lang;
    if (state.chords?.length) renderChords();
    renderKeybindsUI();
    updateMidiSeedBadge();
    if (editingChordIndex !== null) {
        const titleEl = el('chord-modal-title');
        if (titleEl) titleEl.textContent = tr('chord_edit_title', { n: editingChordIndex + 1 });
    }
    if (lastWebMidiStatus) {
        renderWebMidiUI(lastWebMidiStatus);
    } else {
        const pillTxt = el('webmidi-status-text');
        const modalStatus = el('midi-modal-status');
        if (pillTxt) pillTxt.textContent = tr('midi_none');
        if (modalStatus) modalStatus.textContent = tr('midi_none');
    }
}

// ================================================================
// KNOBS
// ================================================================
function polarToCartesian(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function describeArc(cx, cy, r, a1, a2) {
    const [x1, y1] = polarToCartesian(cx, cy, r, a1);
    const [x2, y2] = polarToCartesian(cx, cy, r, a2);
    const large = (a2 - a1) > 180 ? 1 : 0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export function drawKnob(id, valPct) {
    const svg = el(`knob-svg-${id}`);
    if (!svg) return;
    const cx = 28;
    const cy = 28;
    const r = 21;
    const startAngle = 135;
    const sweep = 270;
    const clamped = Math.max(0, Math.min(100, valPct));
    const endAngle = startAngle + (clamped / 100) * sweep;
    const [px, py] = polarToCartesian(cx, cy, r, endAngle);

    const track = svg.querySelector('.knob-track');
    const fill = svg.querySelector('.knob-fill');
    const needle = svg.querySelector('.knob-needle');

    if (track && !track.getAttribute('d')) {
        track.setAttribute('d', describeArc(cx, cy, r, startAngle, startAngle + sweep));
    }
    if (fill) {
        fill.setAttribute('d', clamped <= 0.1 ? '' : describeArc(cx, cy, r, startAngle, endAngle));
    }
    if (needle) {
        needle.setAttribute('x2', (cx + (px - cx) * 0.68).toFixed(2));
        needle.setAttribute('y2', (cy + (py - cy) * 0.68).toFixed(2));
    }

    const valEl = el(`knob-val-${id}`);
    if (valEl) valEl.textContent = `${Math.round(clamped)}%`;
}

function initKnobs() {
    document.querySelectorAll('.knob-unit').forEach(unit => {
        const key = unit.dataset.knob;
        drawKnob(key, state[key]);

        unit.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            unit.setPointerCapture(e.pointerId);
            const startY = e.clientY;
            const startVal = state[key];
            let pendingRaf = 0;

            const flush = () => {
                pendingRaf = 0;
                drawKnob(key, state[key]);
                if (key === 'tone') updateMasterTone();
                else applyKnobExpressionToUI();
            };

            const onMove = (ev) => {
                const sensitivity = ev.shiftKey ? 0.25 : 0.7;
                const delta = (startY - ev.clientY) * sensitivity;
                state[key] = Math.max(0, Math.min(100, Math.round(startVal + delta)));
                if (!pendingRaf) pendingRaf = requestAnimationFrame(flush);
            };

            const onUp = (ev) => {
                if (pendingRaf) {
                    cancelAnimationFrame(pendingRaf);
                    flush();
                }
                if (unit.hasPointerCapture(ev.pointerId)) {
                    unit.releasePointerCapture(ev.pointerId);
                }
                unit.removeEventListener('pointermove', onMove);
                unit.removeEventListener('pointerup', onUp);
                unit.removeEventListener('pointercancel', onUp);
            };

            unit.addEventListener('pointermove', onMove);
            unit.addEventListener('pointerup', onUp);
            unit.addEventListener('pointercancel', onUp);
        });

        unit.addEventListener('dblclick', () => {
            state[key] = DEFAULT_KNOBS[key] ?? 50;
            drawKnob(key, state[key]);
            if (key === 'tone') updateMasterTone();
            else applyKnobExpressionToUI();
            showToast(`${key.toUpperCase()} reset to ${state[key]}%`);
        });

        unit.addEventListener('wheel', (e) => {
            e.preventDefault();
            const step = e.shiftKey ? 1 : 3;
            state[key] = Math.max(0, Math.min(100, state[key] + (e.deltaY < 0 ? step : -step)));
            drawKnob(key, state[key]);
            if (key === 'tone') updateMasterTone();
            else applyKnobExpressionToUI();
        }, { passive: false });
    });
}

// ================================================================
// STATIC PIANO ROLL BASE + INCREMENTAL NOTES RENDERING
// ================================================================
function buildPianoRollBase() {
    const keysEl = el('piano-keys');
    const baseEl = el('grid-base');
    if (!keysEl || !baseEl) return;

    keysEl.innerHTML = '';
    baseEl.innerHTML = '';
    keyElsByMidi.clear();
    rowElsByMidi.clear();

    const rows = MAX_MIDI - MIN_MIDI + 1;
    const rowH = 100 / rows;

    const keysFrag = document.createDocumentFragment();
    const baseFrag = document.createDocumentFragment();

    for (let m = MAX_MIDI; m >= MIN_MIDI; m--) {
        const pc = m % 12;
        const isBlack = [1, 3, 6, 8, 10].includes(pc);

        const k = document.createElement('div');
        k.className = `pkey ${isBlack ? 'black' : 'white'}`;
        k.dataset.midi = String(m);
        if (pc === 0) k.textContent = `C${Math.floor(m / 12) - 1}`;
        keyElsByMidi.set(m, k);
        keysFrag.appendChild(k);

        const r = document.createElement('div');
        r.className = `grid-row ${isBlack ? 'black-row' : ''}`;
        r.style.height = `${rowH}%`;
        rowElsByMidi.set(m, r);
        baseFrag.appendChild(r);
    }

    for (let i = 1; i < 16; i++) {
        const v = document.createElement('div');
        v.className = `v-line ${i % 4 === 0 ? 'bar' : ''}`;
        v.style.left = `${(i / 16) * 100}%`;
        baseFrag.appendChild(v);
    }

    keysEl.appendChild(keysFrag);
    baseEl.appendChild(baseFrag);
    buildGridColumns(getBarCount());
}

function buildGridColumns(totalBars) {
    const bars = Math.max(1, totalBars);
    const baseEl = el('grid-base');
    const rulerEl = el('bar-ruler');
    const totalBeats = bars * 4;

    if (baseEl && renderedGridBars !== bars) {
        baseEl.querySelectorAll('.v-line').forEach(v => v.remove());
        const frag = document.createDocumentFragment();
        for (let i = 1; i < totalBeats; i++) {
            const v = document.createElement('div');
            v.className = `v-line ${i % 4 === 0 ? 'bar' : ''}`;
            v.style.left = `${(i / totalBeats) * 100}%`;
            frag.appendChild(v);
        }
        baseEl.appendChild(frag);
    }

    if (rulerEl && renderedGridBars !== bars) {
        rulerEl.innerHTML = '';
        rulerEl.style.gridTemplateColumns = `repeat(${bars * 2}, 1fr)`;
        const rFrag = document.createDocumentFragment();
        for (let b = 1; b <= bars; b++) {
            const c1 = document.createElement('div');
            c1.className = 'ruler-cell bar-start';
            c1.textContent = `${b}.1`;
            const c2 = document.createElement('div');
            c2.className = 'ruler-cell';
            c2.textContent = `${b}.2`;
            rFrag.appendChild(c1);
            rFrag.appendChild(c2);
        }
        rulerEl.appendChild(rFrag);
    }
    renderedGridBars = bars;
}

function syncRollWidth() {
    const totalBars = getBarCount();
    const rollCanvas = el('roll-canvas');
    if (rollCanvas && rollCanvas.clientWidth > 0) {
        rollViewportWidth = rollCanvas.clientWidth;
    }
    rollCanvasWidth = Math.max(
        rollViewportWidth,
        Math.round(rollViewportWidth * (totalBars / 4) * (state.rollZoom || 1))
    );
    const rollInner = el('roll-scroll-inner');
    const velInner = el('vel-scroll-inner');
    if (rollInner) rollInner.style.width = `${rollCanvasWidth}px`;
    if (velInner) velInner.style.width = `${rollCanvasWidth}px`;
}

function updateScaleHighlights() {
    const sPCs = new Set(scalePCs(state.key, state.scale));
    for (let m = MAX_MIDI; m >= MIN_MIDI; m--) {
        const inScale = sPCs.has(m % 12);
        keyElsByMidi.get(m)?.classList.toggle('in-scale-dot', inScale);
        rowElsByMidi.get(m)?.classList.toggle('scale-row', inScale);
    }
}

function updateSoundIcon() {
    const badge = el('sound-icon');
    if (badge) badge.innerHTML = SOUND_ICONS[state.sound] || SOUND_ICONS.guitar;
}

export function renderChords() {
    const track = el('chord-track');
    if (!track) return;
    track.innerHTML = '';
    const barWord = tr('bar');
    const frag = document.createDocumentFragment();

    state.chords.forEach((c, i) => {
        const card = document.createElement('div');
        card.className = `chord-card${lastActiveBar === i ? ' active' : ''}`;
        card.id = `chord-${i}`;
        card.dataset.chordIdx = String(i);

        const left = document.createElement('div');
        const lbl = document.createElement('span');
        lbl.className = 'chord-bar-lbl';
        lbl.textContent = `${barWord} ${i + 1}`;
        const name = document.createElement('span');
        name.className = 'chord-name';
        name.id = `chord-name-${i}`;
        name.textContent = c.label;
        left.appendChild(lbl);
        left.appendChild(name);

        const rom = document.createElement('span');
        rom.className = 'chord-roman';
        rom.id = `chord-rom-${i}`;
        rom.textContent = c.roman;

        card.appendChild(left);
        card.appendChild(rom);
        frag.appendChild(card);
    });

    track.appendChild(frag);
    const barsSel = el('bars-select');
    if (barsSel) {
        const valStr = String(state.chords.length);
        if (Array.from(barsSel.options).some(o => o.value === valStr)) {
            barsSel.value = valStr;
        }
    }
}

export function renderPianoRoll() {
    const notesEl = el('notes-layer');
    if (!notesEl) return;

    const totalBars = getBarCount();
    const totalBeats = totalBars * 4;
    buildGridColumns(totalBars);
    syncRollWidth();

    updateScaleHighlights();
    notesEl.innerHTML = '';
    melodyMap.clear();

    const selSet = new Set(state.selectedNoteIds || []);
    const rows = MAX_MIDI - MIN_MIDI + 1;
    const rowH = 100 / rows;
    const frag = document.createDocumentFragment();

    if (state.tab === 'all' || state.tab === 'chords') {
        state.chords.forEach((ch, bIdx) => {
            ch.midiNotes.forEach((m, nIdx) => {
                if (m < MIN_MIDI || m > MAX_MIDI) return;
                const strumBeat = ch.strumOffsets?.[nIdx] || 0;
                const leftPct = ((bIdx * 4 + strumBeat) / totalBeats) * 100 + 0.05;
                const widthPct = Math.max(0.8, ((3.88 - strumBeat) / totalBeats) * 100);
                const d = document.createElement('div');
                d.className = 'note-block chord';
                d.dataset.chordBar = String(bIdx);
                d.style.left = `${leftPct}%`;
                d.style.width = `${widthPct}%`;
                d.style.top = `${((MAX_MIDI - m) / rows) * 100}%`;
                d.style.height = `${rowH}%`;
                frag.appendChild(d);
            });
        });
    }

    if (state.tab === 'all' || state.tab === 'melody') {
        (state.derivedHarmony || []).forEach(ln => {
            if (ln.midi < MIN_MIDI || ln.midi > MAX_MIDI) return;
            const d = document.createElement('div');
            d.className = 'note-block layer';
            const visualStep = Math.max(0, ln.step + (ln.offset || 0));
            d.style.left = `${(visualStep / totalBeats) * 100}%`;
            d.style.width = `${Math.max(0.28, (ln.dur / totalBeats) * 100 - 0.08)}%`;
            d.style.top = `${((MAX_MIDI - ln.midi) / rows) * 100}%`;
            d.style.height = `${rowH}%`;
            if (ln.dur >= 0.24) d.textContent = NOTES[ln.midi % 12];
            frag.appendChild(d);
        });

        state.melody.forEach(n => {
            melodyMap.set(n.id, n);
            if (n.midi < MIN_MIDI || n.midi > MAX_MIDI) return;
            const d = document.createElement('div');
            d.className = `note-block melody${selSet.has(n.id) ? ' selected' : ''}`;
            d.dataset.noteId = String(n.id);
            const visualStep = Math.max(0, n.step + (n.offset || 0));
            d.style.left = `${(visualStep / totalBeats) * 100}%`;
            d.style.width = `${Math.max(0.28, (n.dur / totalBeats) * 100 - 0.08)}%`;
            d.style.top = `${((MAX_MIDI - n.midi) / rows) * 100}%`;
            d.style.height = `${rowH}%`;
            if (n.dur >= 0.24) d.textContent = NOTES[n.midi % 12];
            frag.appendChild(d);
        });
    }

    notesEl.appendChild(frag);
    const dragBar = el('drag-midi-bar');
    if (dragBar && !dragBar.hidden) {
        buildDragMidiPayload();
    }
}

export function renderVelocity() {
    const vc = el('vel-scroll-inner');
    if (!vc) return;
    vc.innerHTML = '';

    const totalBeats = getTotalLoopBeats();
    const selSet = new Set(state.selectedNoteIds || []);
    const frag = document.createDocumentFragment();
    const sorted = [...state.melody].sort((a, b) => a.step - b.step);

    sorted.forEach(n => {
        const w = document.createElement('div');
        w.className = `vel-bar-wrap${selSet.has(n.id) ? ' selected' : ''}`;
        w.dataset.noteId = String(n.id);
        const visualStep = Math.max(0, n.step + (n.offset || 0));
        w.style.left = `${((visualStep + 0.18) / totalBeats) * 100}%`;

        const bar = document.createElement('div');
        bar.className = 'vel-bar';
        bar.style.height = `${Math.max(10, Math.round(n.velocity * 100))}%`;
        w.appendChild(bar);
        frag.appendChild(w);
    });

    vc.appendChild(frag);
}

export function renderAll() {
    renderChords();
    renderPianoRoll();
    renderVelocity();
}

// ================================================================
// TRANSPORT & GPU-COMPOSITED FRAME SYNC
// ================================================================
function handleAudioFrame({ playing, paused, pct, bar, time }) {
    if (lastUiPlaying !== playing) {
        lastUiPlaying = playing;
        const playBtn = el('play-btn');
        const playSvg = el('play-svg');
        if (playBtn) playBtn.classList.toggle('active', playing);
        if (playSvg) playSvg.innerHTML = playing ? PAUSE_SVG : PLAY_SVG;
    }

    const ph = el('playhead');
    const shouldShowPh = Boolean(playing || paused);
    if (ph) {
        if (lastPlayheadVisible !== shouldShowPh) {
            lastPlayheadVisible = shouldShowPh;
            ph.style.display = shouldShowPh ? 'block' : 'none';
        }
        if (shouldShowPh) {
            const pxNum = pct * 0.01 * rollCanvasWidth;
            ph.style.transform = `translate3d(${pxNum.toFixed(2)}px, 0, 0)`;

            const rollCanvas = el('roll-canvas');
            if (playing && rollCanvas && rollCanvasWidth > rollCanvas.clientWidth + 4) {
                const viewLeft = rollCanvas.scrollLeft;
                const viewW = rollCanvas.clientWidth;
                if (pxNum < viewLeft || pxNum > viewLeft + viewW - 24) {
                    const nextScroll = Math.max(0, Math.min(rollCanvasWidth - viewW, pxNum - 24));
                    rollCanvas.scrollLeft = nextScroll;
                    const vc = el('vel-canvas');
                    if (vc) vc.scrollLeft = nextScroll;
                }
            }
        }
    }

    const nextActiveBar = shouldShowPh ? bar : -1;
    if (lastActiveBar !== nextActiveBar) {
        if (lastActiveBar >= 0) el(`chord-${lastActiveBar}`)?.classList.remove('active');
        if (nextActiveBar >= 0) {
            const card = el(`chord-${nextActiveBar}`);
            const track = el('chord-track');
            card?.classList.add('active');
            if (playing && card && track && track.scrollWidth > track.clientWidth + 4) {
                const cLeft = card.offsetLeft;
                const cRight = cLeft + card.offsetWidth;
                if (cLeft < track.scrollLeft || cRight > track.scrollLeft + track.clientWidth) {
                    track.scrollLeft = Math.max(0, cLeft - 8);
                }
            }
        }
        lastActiveBar = nextActiveBar;
    }

    if (playing) {
        for (let i = 0; i < visBars.length; i++) {
            const wave = Math.abs(Math.sin(time * 9 + i * 0.7));
            visBars[i].style.transform = `scaleY(${(0.2 + wave * 0.8).toFixed(3)})`;
        }
    } else {
        for (let i = 0; i < visBars.length; i++) {
            visBars[i].style.transform = 'scaleY(0.2)';
        }
    }
}

// ================================================================
// WEB MIDI UI SYNC
// ================================================================
function renderWebMidiUI(status) {
    lastWebMidiStatus = status;
    const pill = el('webmidi-status-pill');
    const pillTxt = el('webmidi-status-text');
    const modalStatus = el('midi-modal-status');
    const inSel = el('midi-in-select');
    const outSel = el('midi-out-select');

    const hasDevices = status.inputs.length > 0 || status.outputs.length > 0;
    const displayText = hasDevices ? status.summaryText : tr('midi_none');
    if (pill) pill.classList.toggle('connected', hasDevices);
    if (pillTxt) pillTxt.textContent = displayText;

    if (modalStatus) {
        modalStatus.textContent = displayText;
        modalStatus.classList.toggle('offline', !hasDevices);
    }

    if (inSel) {
        inSel.innerHTML = '';
        if (status.inputs.length) {
            const allOpt = document.createElement('option');
            allOpt.value = 'all';
            allOpt.textContent = tr('midi_all_in', {
                n: status.inputs.length,
                s: status.inputs.length > 1 ? 's' : ''
            });
            inSel.appendChild(allOpt);
            status.inputs.forEach(inp => {
                const o = document.createElement('option');
                o.value = inp.id;
                o.textContent = inp.name;
                inSel.appendChild(o);
            });
        }
        const noneOpt = document.createElement('option');
        noneOpt.value = 'none';
        noneOpt.textContent = status.inputs.length ? tr('midi_disable_in') : tr('midi_none');
        inSel.appendChild(noneOpt);
        inSel.value = status.selectedInputId;
    }

    if (outSel) {
        outSel.innerHTML = '';
        const offOpt = document.createElement('option');
        offOpt.value = 'none';
        offOpt.textContent = status.outputs.length ? tr('midi_disabled') : tr('midi_none');
        outSel.appendChild(offOpt);
        status.outputs.forEach(out => {
            const o = document.createElement('option');
            o.value = out.id;
            o.textContent = out.name;
            outSel.appendChild(o);
        });
        outSel.value = status.selectedOutputId;
    }
}

// ================================================================
// PRESETS & FX ACTIONS
// ================================================================
function setStructure(s) {
    state.structure = s;
    document.querySelectorAll('.struct-btn').forEach(b => b.classList.toggle('active', b.dataset.struct === s));
    regenerateLocal(true);
    renderAll();
}

function setTab(t) {
    state.tab = t;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    renderPianoRoll();
}

function setTool(t) {
    state.tool = t;
    document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
    el('roll-canvas').style.cursor = t === 'erase' ? 'not-allowed' : (t === 'draw' ? 'crosshair' : 'default');
}

function setSnapValue(val, label) {
    state.snap = val;
    const sel = el('snap-select');
    if (sel) sel.value = String(val);
    if (label) showToast(`Snap: ${label}`);
}

function changeBpm(delta) {
    state.bpm = Math.max(60, Math.min(180, state.bpm + delta));
    el('bpm-input').value = state.bpm;
}

function applyPresetFxAction(fx) {
    if (!fx) return;
    if (fx.type === 'arp') {
        state.melody = arpeggiateChords(state.chords, {
            mode: fx.mode || 'up-down',
            step: fx.step || 0.5,
            octaves: fx.octaves || 1,
            gate: fx.gate ?? 0.8,
            polyrhythm332: Boolean(fx.polyrhythm332),
            humanize: state.humanize,
            space: state.space,
            key: state.key,
            scale: state.scale
        }, nextUid);
    } else if (fx.type === 'chop') {
        const res = chopNotes(state.melody, {
            step: fx.step || 0.25,
            gate: fx.gate ?? 0.78,
            barIndex: null
        }, nextUid);
        state.melody = res.notes;
    }
}

function loadPreset(id) {
    let p = PRESETS[id];
    if (id === 'saved') {
        try {
            p = JSON.parse(readStorage(STORAGE_KEYS.PRESET));
        } catch {
            p = null;
        }
    }
    if (!p) return;

    clearPresetOverrides();
    const { fxAction, name, customChords, voicing, contour, genre, ...presetParams } = p;
    Object.assign(state, presetParams);
    state.barCount = presetParams.barCount || (customChords?.length || 4);
    state.customChords = customChords || null;
    state.voicing = voicing || null;
    state.contour = contour || null;

    syncControlsFromState();
    regenerateLocal(true);
    applyPresetFxAction(fxAction);
    if (fxAction) syncBaseFromActive();
    renderAll();
    showToast(`Preset loaded: ${name || id.replace(/_/g, ' ').toUpperCase()}`);
}

function saveCurrentPreset() {
    const data = {
        key: state.key,
        scale: state.scale,
        vibe: state.vibe,
        sound: state.sound,
        bpm: state.bpm,
        structure: state.structure,
        barCount: getBarCount(),
        tone: state.tone,
        humanize: state.humanize,
        density: state.density,
        space: state.space
    };
    if (writeStorage(STORAGE_KEYS.PRESET, JSON.stringify(data))) {
        el('saved-preset-opt').hidden = false;
        el('preset-select').value = 'saved';
        showToast(tr('toast_preset_saved'));
    } else {
        showToast('Could not save preset');
    }
}

function loadSavedPreset() {
    if (readStorage(STORAGE_KEYS.PRESET)) {
        loadPreset('saved');
    } else {
        showToast(tr('toast_no_preset'));
    }
}

// ================================================================
// MODALS
// ================================================================
function openChordModal(idx) {
    editingChordIndex = idx;
    const cur = state.chords[idx]?.label || 'Am';
    el('chord-modal-title').textContent = tr('chord_edit_title', { n: idx + 1 });
    const input = el('chord-modal-input');
    input.value = cur;
    el('chord-modal').classList.add('show');
    setTimeout(() => {
        input.focus();
        input.select();
    }, 30);
}

function closeChordModal() {
    el('chord-modal').classList.remove('show');
    editingChordIndex = null;
}

function saveChordModal() {
    if (editingChordIndex === null) return;
    const val = el('chord-modal-input').value;
    const parsed = parseChordString(val, state.voicing || null, state.key, state.scale);
    if (!parsed) {
        showToast(tr('toast_invalid_chord'));
        return;
    }
    pushHistory();
    state.chords[editingChordIndex] = parsed;
    state.chordsLocked = true;
    state.customChords = state.chords.map(c => c.label);
    syncBaseFromActive();
    const idx = editingChordIndex;
    closeChordModal();
    renderAll();
    auditionChord(idx);
    showToast(`${parsed.label} (${parsed.roman}) • Locked`);
}

function syncChopModalUI() {
    document.querySelectorAll('#chop-div-row .fx-chip').forEach(b => {
        b.classList.toggle('active', Math.abs(parseFloat(b.dataset.div) - chopCfg.step) < 0.005);
    });
    document.querySelectorAll('#chop-bar-row .fx-chip').forEach(b => {
        const val = b.dataset.bar === 'all' ? null : Number(b.dataset.bar);
        b.classList.toggle('active', val === chopCfg.barIndex);
    });
    const gatePct = Math.round(chopCfg.gate * 100);
    el('chop-gate-slider').value = gatePct;
    el('chop-gate-val').textContent = `${gatePct}%`;
}

function openChopModal() {
    if (!state.melody.length) {
        showToast('No melody notes to chop');
        return;
    }
    const barRow = el('chop-bar-row');
    if (barRow) {
        const totalBars = getBarCount();
        barRow.innerHTML = '';
        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'fx-chip';
        allBtn.dataset.bar = 'all';
        allBtn.textContent = tr('all_bars');
        barRow.appendChild(allBtn);

        for (let i = 0; i < totalBars; i++) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'fx-chip';
            b.dataset.bar = String(i);
            b.textContent = `${tr('bar')} ${i + 1}`;
            barRow.appendChild(b);
        }
        if (chopCfg.barIndex !== null && chopCfg.barIndex >= totalBars) {
            chopCfg.barIndex = null;
        }
    }
    syncChopModalUI();
    el('chop-modal').classList.add('show');
}

function closeChopModal() {
    el('chop-modal').classList.remove('show');
}

function applyChopModal() {
    if (!state.melody.length) return closeChopModal();
    const { notes, choppedAny } = chopNotes(state.melody, {
        ...chopCfg,
        totalBeats: getTotalLoopBeats()
    }, nextUid);
    if (!choppedAny) {
        showToast('No notes matched target bar');
        return;
    }
    pushHistory();
    state.melody = notes;
    state.selectedNoteIds = [];
    syncBaseFromActive();
    closeChopModal();
    renderPianoRoll();
    renderVelocity();
    showToast(tr('toast_chop'));
}

function syncArpModalUI() {
    document.querySelectorAll('#arp-mode-row .fx-chip').forEach(b => {
        b.classList.toggle('active', b.dataset.mode === arpCfg.mode);
    });
    document.querySelectorAll('#arp-step-row .fx-chip').forEach(b => {
        b.classList.toggle('active', Math.abs(parseFloat(b.dataset.step) - arpCfg.step) < 0.005);
    });
    document.querySelectorAll('#arp-oct-row .fx-chip').forEach(b => {
        b.classList.toggle('active', Number(b.dataset.oct) === arpCfg.octaves);
    });
    const gatePct = Math.round(arpCfg.gate * 100);
    el('arp-gate-slider').value = gatePct;
    el('arp-gate-val').textContent = `${gatePct}%`;
}

function openArpModal() {
    if (!state.chords.length) {
        showToast('No chords to arpeggiate');
        return;
    }
    syncArpModalUI();
    el('arp-modal').classList.add('show');
}

function closeArpModal() {
    el('arp-modal').classList.remove('show');
}

function applyArpModal() {
    if (!state.chords.length) return closeArpModal();
    pushHistory();
    state.melody = arpeggiateChords(state.chords, {
        ...arpCfg,
        humanize: state.humanize,
        space: state.space,
        key: state.key,
        scale: state.scale
    }, nextUid);
    state.selectedNoteIds = [];
    syncBaseFromActive();
    closeArpModal();
    renderPianoRoll();
    renderVelocity();
    showToast(tr('toast_arp', { mode: arpCfg.mode.toUpperCase() }));
}

function loadUiPrefs() {
    try {
        const raw = readStorage(STORAGE_KEYS.UI_PREFS);
        if (!raw) return { introAnim: true, lightMode: false };
        const p = JSON.parse(raw);
        return {
            introAnim: p.introAnim !== false,
            lightMode: Boolean(p.lightMode)
        };
    } catch {
        return { introAnim: true, lightMode: false };
    }
}

function saveUiPrefs() {
    writeStorage(STORAGE_KEYS.UI_PREFS, JSON.stringify(state.uiPrefs));
}

function applyUiPrefs() {
    const shell = el('vst-shell');
    if (shell) {
        shell.classList.toggle('vst-light-mode', Boolean(state.uiPrefs.lightMode));
    }
    const introChk = el('pref-intro-anim');
    const lightChk = el('pref-light-mode');
    if (introChk) introChk.checked = Boolean(state.uiPrefs.introAnim);
    if (lightChk) lightChk.checked = Boolean(state.uiPrefs.lightMode);
}

function playIntroEntranceOnce() {
    const shell = el('vst-shell');
    if (!shell || !state.uiPrefs.introAnim || state.uiPrefs.lightMode) return;
    shell.classList.add('heliot-intro-run');
    setTimeout(() => shell.classList.remove('heliot-intro-run'), 1100);
}

function openIntroModal() {
    const modal = el('intro-modal');
    const video = el('intro-video');
    if (!modal || !video) return;
    video.muted = true;
    video.volume = 0;
    video.currentTime = 0;
    modal.classList.add('show');
    video.play().catch(() => {});
}

function closeIntroModal() {
    const modal = el('intro-modal');
    const video = el('intro-video');
    if (video) {
        video.pause();
        video.currentTime = 0;
    }
    modal?.classList.remove('show');
}

function openSettingsModal() {
    const langSel = el('lang-select');
    if (langSel) langSel.value = state.lang;
    applyUiPrefs();
    if (state.chords?.length) renderChords();
    listeningKeyAction = null;
    renderKeybindsUI();
    updateMidiSeedBadge();
    refreshWebMIDI().then(renderWebMidiUI);
    el('settings-modal').classList.add('show');
}

function closeSettingsModal() {
    listeningKeyAction = null;
    el('settings-modal').classList.remove('show');
}

// ================================================================
// TOOLBAR & KEYBOARD ACTION HANDLERS
// ================================================================
function handleGenerateClick() {
    state.rhythmPreset = '';
    const rSel = el('rhythm-preset-select');
    if (rSel) rSel.value = '';
    regenerateLocal(true);
    resetPlayheadPosition();
    renderAll();
    showToast(`Generated • ${state.vibe.toUpperCase()} • ${state.key} ${state.scale.replace('_', ' ')} (${getBarCount()}B)`);
}

function handleApplyRhythmPreset(presetId) {
    if (!presetId || !state.chords.length) return;
    pushHistory();
    const res = applyRhythmPreset(state.melody, state.chords, presetId, state, nextUid);
    state.rhythmPreset = presetId;
    state.melody = res.notes;
    state.selectedNoteIds = [];
    syncBaseFromActive();
    renderPianoRoll();
    renderVelocity();
    showToast(tr('toast_rhythm_applied', { name: res.name || presetId }));
}

function handleRandRhythm() {
    if (!state.chords.length) return;
    pushHistory();
    const res = randomizeMelodyRhythm(state.melody, state.chords, state, nextUid);
    state.rhythmPreset = '';
    const rSel = el('rhythm-preset-select');
    if (rSel) rSel.value = '';
    state.melody = res.notes;
    state.selectedNoteIds = [];
    syncBaseFromActive();
    renderPianoRoll();
    renderVelocity();
    showToast(tr('toast_rand_rhythm'));
}

function handleUndo() {
    if (undo()) {
        syncControlsFromState();
        renderAll();
        showToast(tr('toast_undo'));
    } else {
        showToast(tr('toast_no_undo'));
    }
}

function handleRedo() {
    if (redo()) {
        syncControlsFromState();
        renderAll();
        showToast(tr('toast_redo'));
    } else {
        showToast(tr('toast_no_redo'));
    }
}

function handleQuantize() {
    if (!state.melody.length) return showToast('No melody notes to quantize');
    pushHistory();
    state.melody = quantizeNotes(state.melody, state.snap, getTotalLoopBeats());
    syncBaseFromActive();
    renderPianoRoll();
    renderVelocity();
    prepareDragMidiChip(true);
    showToast(tr('toast_quantized'));
}

function handleFlip() {
    if (!state.melody.length) return showToast('No melody notes to flip');
    pushHistory();
    state.melody = flipNotes(state.melody, getTotalLoopBeats());
    syncBaseFromActive();
    renderPianoRoll();
    renderVelocity();
    showToast(tr('toast_flipped'));
}

function handleStrum() {
    if (!state.chords.length) return showToast('No chords to strum');
    pushHistory();
    const alreadyStrummed = state.chords.some(c => (c.strumOffsets?.[1] || 0) > 0);
    state.chords = strumChords(state.chords, alreadyStrummed ? 0 : 0.05);
    syncBaseFromActive();
    renderPianoRoll();
    auditionChord(0);
    showToast(alreadyStrummed ? tr('toast_strum_reset') : tr('toast_strum'));
}

function handleRandomize() {
    if (!state.melody.length) return showToast('No melody notes to randomize');
    pushHistory();
    state.melody = randomizeNotes(state.melody, state);
    syncBaseFromActive();
    renderPianoRoll();
    renderVelocity();
    showToast(tr('toast_rand'));
}

function handleHalfTime() {
    state.halfTime = !state.halfTime;
    el('halftime-btn')?.classList.toggle('active', state.halfTime);
    const dragBar = el('drag-midi-bar');
    if (dragBar && !dragBar.hidden) buildDragMidiPayload();
    showToast(state.halfTime ? tr('toast_ht_on') : tr('toast_ht_off'));
}

function commitMelodyMutation(nextMelody, msg) {
    pushHistory();
    state.melody = nextMelody;
    syncBaseFromActive();
    renderPianoRoll();
    renderVelocity();
    if (msg) showToast(msg);
}

// ================================================================
// DELEGATED PIANO ROLL, MARQUEE SELECTION & VELOCITY INTERACTION
// ================================================================
function bindDelegatedEditors() {
    el('piano-keys').addEventListener('click', (e) => {
        const keyEl = e.target.closest('.pkey');
        if (!keyEl) return;
        const midi = Number(keyEl.dataset.midi);
        if (!Number.isNaN(midi)) auditionNote(midi, 0.8);
    });

    const notesLayer = el('notes-layer');
    notesLayer.addEventListener('pointerdown', (e) => {
        const chordBlock = e.target.closest('.note-block.chord');
        if (chordBlock) {
            e.stopPropagation();
            auditionChord(Number(chordBlock.dataset.chordBar));
            return;
        }

        const noteBlock = e.target.closest('.note-block.melody');
        if (!noteBlock) return;
        e.stopPropagation();

        const noteId = Number(noteBlock.dataset.noteId);
        const n = melodyMap.get(noteId);
        if (!n) return;

        if (state.tool === 'erase') {
            pushHistory();
            state.melody = state.melody.filter(x => x.id !== noteId);
            state.selectedNoteIds = state.selectedNoteIds.filter(id => id !== noteId);
            syncBaseFromActive();
            renderPianoRoll();
            renderVelocity();
            return;
        }

        if (state.tool === 'select') {
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
                const exists = state.selectedNoteIds.includes(noteId);
                state.selectedNoteIds = exists
                    ? state.selectedNoteIds.filter(id => id !== noteId)
                    : [...state.selectedNoteIds, noteId];
                renderPianoRoll();
                renderVelocity();
                auditionNote(n.midi, n.velocity);
                return;
            }

            if (!state.selectedNoteIds.includes(noteId)) {
                state.selectedNoteIds = [noteId];
                renderPianoRoll();
                renderVelocity();
            }

            const rect = notesLayer.getBoundingClientRect();
            const rows = MAX_MIDI - MIN_MIDI + 1;
            const startX = e.clientX;
            const startY = e.clientY;
            const dragTargets = state.melody
                .filter(m => state.selectedNoteIds.includes(m.id))
                .map(m => ({ note: m, origStep: m.step, origMidi: m.midi }));

            let dragged = false;
            let histSaved = false;
            let lastAnchorMidi = n.midi;

            const totalBeats = getTotalLoopBeats();
            const onMove = (ev) => {
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                if (!dragged && Math.hypot(dx, dy) < 5) return;

                if (!histSaved) {
                    pushHistory();
                    histSaved = true;
                }
                dragged = true;

                const stepDelta = Math.round(((dx / rect.width) * totalBeats) / state.snap) * state.snap;
                const rowDelta = Math.round((dy / rect.height) * rows);

                dragTargets.forEach(item => {
                    item.note.step = Math.max(0, Math.min(totalBeats - 0.25, item.origStep + stepDelta));
                    item.note.relStep = item.note.step % 4;
                    item.note.midi = Math.max(MIN_MIDI, Math.min(MAX_MIDI, item.origMidi - rowDelta));
                });

                if (n.midi !== lastAnchorMidi) {
                    lastAnchorMidi = n.midi;
                    auditionNote(n.midi, n.velocity);
                }
                renderPianoRoll();
            };

            const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                if (!dragged) {
                    auditionNote(n.midi, n.velocity);
                } else {
                    state.melody.sort((a, b) => a.step - b.step);
                    syncBaseFromActive();
                    renderVelocity();
                }
            };

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            return;
        }

        auditionNote(n.midi, n.velocity);
    });

    // Empty grid: Draw in 'draw' tool, or Marquee Selection in 'select' tool
    const gridEl = el('grid-inner');
    const marqueeEl = el('selection-marquee');

    gridEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.note-block')) return;

        if (state.tool === 'draw') {
            const rect = gridEl.getBoundingClientRect();
            const totalBeats = getTotalLoopBeats();
            const xPct = (e.clientX - rect.left) / rect.width;
            const yPct = (e.clientY - rect.top) / rect.height;
            const rows = MAX_MIDI - MIN_MIDI + 1;
            const midi = Math.max(MIN_MIDI, Math.min(MAX_MIDI, MAX_MIDI - Math.floor(yPct * rows)));
            const rawStep = xPct * totalBeats;
            const step = Math.max(0, Math.min(totalBeats - 0.25, Math.floor(rawStep / state.snap) * state.snap));

            pushHistory();
            const noteDur = Math.max(0.5, state.snap);
            const id = nextUid();
            state.melody.push({
                id,
                step,
                relStep: step % 4,
                midi,
                dur: noteDur,
                baseDur: noteDur,
                velocity: 0.82,
                baseVel: 0.82,
                offset: 0,
                jitTime: 0,
                jitVel: 0,
                densityTier: 0
            });
            state.melody.sort((a, b) => a.step - b.step);
            state.selectedNoteIds = [id];
            syncBaseFromActive();
            renderPianoRoll();
            renderVelocity();
            auditionNote(midi, 0.82);
            return;
        }

        if (state.tool === 'select') {
            const rect = gridEl.getBoundingClientRect();
            const totalBeats = getTotalLoopBeats();
            const startX = e.clientX - rect.left;
            const startY = e.clientY - rect.top;
            let moved = false;

            const onMove = (ev) => {
                const curX = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
                const curY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
                if (!moved && Math.hypot(curX - startX, curY - startY) < 6) return;
                moved = true;

                const left = Math.min(startX, curX);
                const top = Math.min(startY, curY);
                const width = Math.abs(curX - startX);
                const height = Math.abs(curY - startY);

                if (marqueeEl) {
                    marqueeEl.style.display = 'block';
                    marqueeEl.style.left = `${left}px`;
                    marqueeEl.style.top = `${top}px`;
                    marqueeEl.style.width = `${width}px`;
                    marqueeEl.style.height = `${height}px`;
                }

                const minStep = (left / rect.width) * totalBeats;
                const maxStep = ((left + width) / rect.width) * totalBeats;
                const rows = MAX_MIDI - MIN_MIDI + 1;
                const maxMidi = MAX_MIDI - Math.floor((top / rect.height) * rows);
                const minMidi = MAX_MIDI - Math.floor(((top + height) / rect.height) * rows);

                state.selectedNoteIds = state.melody
                    .filter(n => n.step + n.dur >= minStep && n.step <= maxStep && n.midi >= minMidi && n.midi <= maxMidi)
                    .map(n => n.id);
                renderPianoRoll();
                renderVelocity();
            };

            const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                if (marqueeEl) marqueeEl.style.display = 'none';
                if (!moved) {
                    state.selectedNoteIds = [];
                    renderPianoRoll();
                    renderVelocity();
                }
            };

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        }
    });

    const rollCanvas = el('roll-canvas');
    const vc = el('vel-canvas');
    let syncingScroll = false;
    rollCanvas?.addEventListener('scroll', () => {
        if (syncingScroll || !vc) return;
        syncingScroll = true;
        vc.scrollLeft = rollCanvas.scrollLeft;
        syncingScroll = false;
    });
    vc?.addEventListener('scroll', () => {
        if (syncingScroll || !rollCanvas) return;
        syncingScroll = true;
        rollCanvas.scrollLeft = vc.scrollLeft;
        syncingScroll = false;
    });

    vc.addEventListener('pointerdown', (e) => {
        const wrap = e.target.closest('.vel-bar-wrap');
        if (!wrap) return;
        const n = melodyMap.get(Number(wrap.dataset.noteId));
        if (!n) return;

        e.preventDefault();
        wrap.setPointerCapture(e.pointerId);
        const rect = vc.getBoundingClientRect();
        const bar = wrap.querySelector('.vel-bar');
        pushHistory();

        let pendingRaf = 0;
        let lastClientY = e.clientY;

        const apply = () => {
            pendingRaf = 0;
            const ratio = 1 - Math.max(0, Math.min(1, (lastClientY - rect.top) / rect.height));
            n.velocity = Math.max(0.15, Math.min(1, ratio));
            if (bar) bar.style.height = `${Math.round(n.velocity * 100)}%`;
        };
        apply();

        const onMove = (ev) => {
            lastClientY = ev.clientY;
            if (!pendingRaf) pendingRaf = requestAnimationFrame(apply);
        };

        const onUp = (ev) => {
            if (pendingRaf) {
                cancelAnimationFrame(pendingRaf);
                apply();
            }
            n.baseVel = n.velocity;
            syncBaseFromActive();
            if (wrap.hasPointerCapture(ev.pointerId)) {
                wrap.releasePointerCapture(ev.pointerId);
            }
            wrap.removeEventListener('pointermove', onMove);
            wrap.removeEventListener('pointerup', onUp);
            wrap.removeEventListener('pointercancel', onUp);
        };

        wrap.addEventListener('pointermove', onMove);
        wrap.addEventListener('pointerup', onUp);
        wrap.addEventListener('pointercancel', onUp);
    });
}

// ================================================================
// EVENT BINDING & GLOBAL SHORTCUTS
// ================================================================
function bindEvents() {
    el('win-min-btn').addEventListener('click', () => {
        const shell = el('vst-shell');
        const minimized = shell.classList.toggle('minimized');
        showToast(minimized ? tr('toast_min_on') : tr('toast_min_off'));
    });
    el('win-stop-btn').addEventListener('click', () => {
        stopPlayback();
        showToast(tr('toast_audio_stopped'));
    });

    el('play-btn').addEventListener('click', togglePlay);
    el('stop-btn').addEventListener('click', stopPlayback);
    el('bpm-up-btn').addEventListener('click', () => changeBpm(1));
    el('bpm-down-btn').addEventListener('click', () => changeBpm(-1));
    const handleBpmInput = (e) => {
        const parsed = parseInt(e.target.value, 10);
        if (!Number.isNaN(parsed)) {
            state.bpm = Math.max(60, Math.min(180, parsed));
        }
    };
    el('bpm-input').addEventListener('input', handleBpmInput);
    el('bpm-input').addEventListener('change', (e) => {
        state.bpm = Math.max(60, Math.min(180, parseInt(e.target.value, 10) || 128));
        e.target.value = state.bpm;
    });
    window.heliotSyncHostBpm = (bpm) => {
        const rounded = Math.round(Math.max(60, Math.min(180, Number(bpm) || state.bpm)));
        if (state.bpm !== rounded) {
            state.bpm = rounded;
            const bpmEl = el('bpm-input');
            if (bpmEl && document.activeElement !== bpmEl) bpmEl.value = String(rounded);
        }
    };

    el('preset-select').addEventListener('change', (e) => loadPreset(e.target.value));
    el('save-preset-btn').addEventListener('click', saveCurrentPreset);
    el('load-preset-btn').addEventListener('click', loadSavedPreset);
    el('settings-btn').addEventListener('click', openSettingsModal);
    el('webmidi-status-pill').addEventListener('click', openSettingsModal);

    el('key-select').addEventListener('change', (e) => {
        clearPresetOverrides();
        state.key = e.target.value;
        regenerateLocal(true);
        renderAll();
    });
    el('scale-select').addEventListener('change', (e) => {
        clearPresetOverrides();
        state.scale = e.target.value;
        regenerateLocal(true);
        renderAll();
    });
    el('vibe-select').addEventListener('change', (e) => {
        clearPresetOverrides();
        state.vibe = e.target.value;
        updateMasterTone();
        regenerateLocal(true);
        renderAll();
    });
    el('sound-select').addEventListener('change', (e) => {
        state.sound = e.target.value;
        updateSoundIcon();
        showToast(`Sound: ${e.target.options[e.target.selectedIndex].text}`);
    });

    document.querySelectorAll('.struct-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            clearPresetOverrides();
            setStructure(btn.dataset.struct);
        });
    });
    el('section-select')?.addEventListener('change', (e) => {
        clearPresetOverrides();
        state.sectionMode = e.target.value || 'auto';
        regenerateLocal(true);
        resetPlayheadPosition();
        renderAll();
    });
    el('generate-btn').addEventListener('click', handleGenerateClick);

    el('bars-select')?.addEventListener('change', (e) => {
        clearPresetOverrides();
        state.barCount = Math.max(1, parseInt(e.target.value, 10) || 4);
        regenerateLocal(true);
        resetPlayheadPosition();
        renderAll();
        showToast(`${state.barCount} ${tr('bars_label')}`);
    });
    el('prog-cycle-btn')?.addEventListener('click', () => {
        clearPresetOverrides();
        const progs = (VIBE_PROFILES[state.vibe] || VIBE_PROFILES.nostalgic).progs4;
        state.progIndex = (state.progIndex + 1) % progs.length;
        regenerateLocal(true);
        renderAll();
    });
    el('prog-prev-btn').addEventListener('click', () => {
        const track = el('chord-track');
        if (state.chords.length > 4 && track) {
            track.scrollLeft = Math.max(0, track.scrollLeft - Math.max(140, track.clientWidth - 24));
            return;
        }
        clearPresetOverrides();
        const progs = (VIBE_PROFILES[state.vibe] || VIBE_PROFILES.nostalgic).progs4;
        state.progIndex = (state.progIndex - 1 + progs.length) % progs.length;
        regenerateLocal(true);
        renderAll();
    });
    el('prog-next-btn').addEventListener('click', () => {
        const track = el('chord-track');
        if (state.chords.length > 4 && track) {
            track.scrollLeft = Math.min(track.scrollWidth, track.scrollLeft + Math.max(140, track.clientWidth - 24));
            return;
        }
        clearPresetOverrides();
        const progs = (VIBE_PROFILES[state.vibe] || VIBE_PROFILES.nostalgic).progs4;
        state.progIndex = (state.progIndex + 1) % progs.length;
        regenerateLocal(true);
        renderAll();
    });
    el('chord-track')?.addEventListener('click', (e) => {
        const card = e.target.closest('.chord-card');
        if (!card) return;
        auditionChord(Number(card.dataset.chordIdx));
    });
    el('chord-track')?.addEventListener('dblclick', (e) => {
        const card = e.target.closest('.chord-card');
        if (!card) return;
        openChordModal(Number(card.dataset.chordIdx));
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });
    document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
        btn.addEventListener('click', () => setTool(btn.dataset.tool));
    });
    el('quantize-btn').addEventListener('click', handleQuantize);
    el('chop-btn').addEventListener('click', openChopModal);
    el('arp-btn').addEventListener('click', openArpModal);
    el('strum-btn').addEventListener('click', handleStrum);
    el('rand-btn').addEventListener('click', handleRandomize);
    el('rhythm-preset-select')?.addEventListener('change', (e) => {
        if (e.target.value) handleApplyRhythmPreset(e.target.value);
    });
    el('rand-rhythm-btn')?.addEventListener('click', handleRandRhythm);
    const toggleLayer = (layerKey, labelKey) => {
        state.layers[layerKey] = !state.layers[layerKey];
        syncDerivedLayersState();
        renderPianoRoll();
        const active = Boolean(state.layers[layerKey]);
        showToast(tr(active ? 'toast_layer_on' : 'toast_layer_off', { name: tr(labelKey) }));
    };
    el('layer-oct-btn')?.addEventListener('click', () => toggleLayer('octDown', 'layer_oct'));
    el('layer-3rd-btn')?.addEventListener('click', () => toggleLayer('harmony3rd', 'layer_3rd'));
    el('layer-808-btn')?.addEventListener('click', () => toggleLayer('bass808Drop', 'layer_808'));
    el('flip-btn').addEventListener('click', handleFlip);
    el('halftime-btn').addEventListener('click', handleHalfTime);
    el('undo-btn').addEventListener('click', handleUndo);
    el('redo-btn').addEventListener('click', handleRedo);
    el('snap-select').addEventListener('change', (e) => {
        state.snap = parseFloat(e.target.value);
    });
    el('zoom-out-btn')?.addEventListener('click', () => {
        state.rollZoom = Math.max(0.15, Number(((state.rollZoom || 1) - 0.25).toFixed(2)));
        syncRollWidth();
    });
    el('zoom-in-btn')?.addEventListener('click', () => {
        state.rollZoom = Math.min(2.5, Number(((state.rollZoom || 1) + 0.25).toFixed(2)));
        syncRollWidth();
    });
    el('zoom-fit-btn')?.addEventListener('click', () => {
        const fit = Math.max(0.15, Math.min(1, 4 / getBarCount()));
        state.rollZoom = Math.abs((state.rollZoom || 1) - fit) < 0.02 ? 1 : Number(fit.toFixed(3));
        syncRollWidth();
        const rc = el('roll-canvas');
        const vc = el('vel-canvas');
        if (rc) rc.scrollLeft = 0;
        if (vc) vc.scrollLeft = 0;
    });

    const startMidiDrag = (e) => {
        const payload = buildDragMidiPayload();
        if (!payload) return;
        const { filename, base64, summary } = payload;

        // Inside JUCE WebView2 VST3, invoke native OS file drag-out directly for FL Studio / REAPER
        if (window.heliotNative?.isVST3 && typeof window.heliotNative.dragMidiBase64 === 'function') {
            e.preventDefault();
            window.heliotNative.dragMidiBase64(base64, filename);
            return;
        }

        if (!e.dataTransfer) return;
        e.dataTransfer.effectAllowed = 'copy';
        const downloadUrl = `audio/midi:${filename}:data:audio/midi;base64,${base64}`;
        try {
            e.dataTransfer.setData('DownloadURL', downloadUrl);
        } catch {
            // Ignore browsers that reject DownloadURL type
        }
        e.dataTransfer.setData('text/plain', `${filename} — ${summary}`);
    };

    const midiExportBtn = el('midi-export-btn');
    midiExportBtn.addEventListener('click', () => {
        downloadMidiFile();
        showToast(state.halfTime ? tr('toast_midi_exported_ht') : tr('toast_midi_exported'));
    });
    midiExportBtn.addEventListener('dragstart', startMidiDrag);

    const dragChip = el('drag-midi-chip');
    dragChip?.addEventListener('dragstart', startMidiDrag);
    dragChip?.addEventListener('click', () => {
        downloadMidiFile();
        showToast(state.halfTime ? tr('toast_midi_exported_ht') : tr('toast_midi_exported'));
    });
    dragChip?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            downloadMidiFile();
            showToast(state.halfTime ? tr('toast_midi_exported_ht') : tr('toast_midi_exported'));
        }
    });
    el('drag-midi-close-btn')?.addEventListener('click', () => {
        const bar = el('drag-midi-bar');
        if (bar) bar.hidden = true;
    });

    el('chord-cancel-btn').addEventListener('click', closeChordModal);
    el('chord-save-btn').addEventListener('click', saveChordModal);
    el('chord-modal').addEventListener('click', (e) => {
        if (e.target.id === 'chord-modal') closeChordModal();
    });
    el('chord-modal-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveChordModal();
        if (e.key === 'Escape') closeChordModal();
    });

    el('chop-div-row').addEventListener('click', (e) => {
        const chip = e.target.closest('.fx-chip');
        if (!chip) return;
        chopCfg.step = parseFloat(chip.dataset.div);
        syncChopModalUI();
    });
    el('chop-bar-row').addEventListener('click', (e) => {
        const chip = e.target.closest('.fx-chip');
        if (!chip) return;
        chopCfg.barIndex = chip.dataset.bar === 'all' ? null : Number(chip.dataset.bar);
        syncChopModalUI();
    });
    el('chop-gate-slider').addEventListener('input', (e) => {
        chopCfg.gate = parseInt(e.target.value, 10) / 100;
        el('chop-gate-val').textContent = `${e.target.value}%`;
    });
    el('chop-cancel-btn').addEventListener('click', closeChopModal);
    el('chop-apply-btn').addEventListener('click', applyChopModal);
    el('chop-modal').addEventListener('click', (e) => {
        if (e.target.id === 'chop-modal') closeChopModal();
    });

    el('arp-mode-row').addEventListener('click', (e) => {
        const chip = e.target.closest('.fx-chip');
        if (!chip) return;
        arpCfg.mode = chip.dataset.mode;
        syncArpModalUI();
    });
    el('arp-step-row').addEventListener('click', (e) => {
        const chip = e.target.closest('.fx-chip');
        if (!chip) return;
        arpCfg.step = parseFloat(chip.dataset.step);
        syncArpModalUI();
    });
    el('arp-oct-row').addEventListener('click', (e) => {
        const chip = e.target.closest('.fx-chip');
        if (!chip) return;
        arpCfg.octaves = Number(chip.dataset.oct);
        syncArpModalUI();
    });
    el('arp-gate-slider').addEventListener('input', (e) => {
        arpCfg.gate = parseInt(e.target.value, 10) / 100;
        el('arp-gate-val').textContent = `${e.target.value}%`;
    });
    el('arp-cancel-btn').addEventListener('click', closeArpModal);
    el('arp-apply-btn').addEventListener('click', applyArpModal);
    el('arp-modal').addEventListener('click', (e) => {
        if (e.target.id === 'arp-modal') closeArpModal();
    });

    el('lang-select')?.addEventListener('change', (e) => {
        state.lang = e.target.value === 'es' ? 'es' : 'en';
        writeStorage(STORAGE_KEYS.LANG, state.lang);
        applyLanguage();
    });
    el('midi-in-select').addEventListener('change', (e) => setSelectedMidiInput(e.target.value));
    el('midi-out-select').addEventListener('change', (e) => setSelectedMidiOutput(e.target.value));
    el('midi-refresh-btn').addEventListener('click', () => {
        refreshWebMIDI().then(status => {
            renderWebMidiUI(status);
            showToast(status.inputs.length || status.outputs.length ? status.summaryText : tr('midi_none'));
        });
    });
    el('settings-save-btn')?.addEventListener('click', () => {
        const langSel = el('lang-select');
        if (langSel) {
            state.lang = langSel.value === 'es' ? 'es' : 'en';
            writeStorage(STORAGE_KEYS.LANG, state.lang);
            applyLanguage();
        }
        saveUiPrefs();
        closeSettingsModal();
        showToast(tr('toast_settings_saved'));
    });
    el('settings-modal').addEventListener('click', (e) => {
        if (e.target.id === 'settings-modal') closeSettingsModal();
    });

    // Configurable Keybinds UI
    el('keybinds-list')?.addEventListener('click', (e) => {
        const btn = e.target.closest('.keybind-btn');
        if (!btn) return;
        listeningKeyAction = btn.dataset.kbAction;
        renderKeybindsUI();
    });
    el('keybinds-reset-btn')?.addEventListener('click', () => {
        listeningKeyAction = null;
        state.keybinds = { ...DEFAULT_KEYBINDS };
        saveKeybinds();
        renderKeybindsUI();
        showToast(tr('toast_settings_saved'));
    });

    // Idea Fuel (Web MIDI Capture Seed, Reference Audio Analyzer)
    el('midi-seed-apply-btn')?.addEventListener('click', () => {
        const seed = getMidiSeedNotes();
        if (!seed.length) return showToast(tr('toast_no_midi_seed'));
        pushHistory();
        state.melody = generateIdeaFromSeed(seed, state.chords, state, nextUid);
        state.selectedNoteIds = [];
        syncBaseFromActive();
        renderPianoRoll();
        renderVelocity();
        closeSettingsModal();
        showToast(tr('toast_midi_seed'));
    });

    el('ref-audio-btn')?.addEventListener('click', () => el('ref-audio-input')?.click());
    el('ref-audio-input')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const statusEl = el('ref-analysis-status');
        if (statusEl) statusEl.textContent = '...';
        try {
            const res = await analyzeReferenceAudioFile(file, ensureAudio());
            lastRefAnalysis = res;
            if (statusEl) statusEl.textContent = `${res.bpm} BPM • ${res.key} ${res.scale}`;
            const applyBtn = el('ref-apply-btn');
            if (applyBtn) applyBtn.hidden = false;
        } catch {
            if (statusEl) statusEl.textContent = 'Decode failed';
        }
    });
    el('ref-apply-btn')?.addEventListener('click', () => {
        if (!lastRefAnalysis) return;
        clearPresetOverrides();
        state.bpm = lastRefAnalysis.bpm;
        state.key = lastRefAnalysis.key;
        state.scale = lastRefAnalysis.scale;
        syncControlsFromState();
        regenerateLocal(true);
        renderAll();
        closeSettingsModal();
        showToast(tr('toast_ref_applied', { bpm: state.bpm, key: `${state.key} ${state.scale}` }));
    });

    el('pref-intro-anim')?.addEventListener('change', (e) => {
        state.uiPrefs.introAnim = Boolean(e.target.checked);
        saveUiPrefs();
        applyUiPrefs();
    });
    el('pref-light-mode')?.addEventListener('change', (e) => {
        state.uiPrefs.lightMode = Boolean(e.target.checked);
        saveUiPrefs();
        applyUiPrefs();
    });
    el('watch-intro-btn')?.addEventListener('click', () => {
        closeSettingsModal();
        openIntroModal();
    });
    el('intro-skip-btn')?.addEventListener('click', closeIntroModal);
    el('intro-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'intro-modal') closeIntroModal();
    });
    el('intro-video')?.addEventListener('ended', closeIntroModal);

    document.addEventListener('visibilitychange', () => {
        const shell = el('vst-shell');
        shell?.classList.toggle('vst-paused', document.hidden);
        if (document.hidden) {
            const vid = el('intro-video');
            if (vid && !vid.paused) vid.pause();
        }
    });

    // Global Keyboard Shortcuts (Configurable Keybinds + Piano Roll + Velocity)
    window.addEventListener('keydown', (e) => {
        if (listeningKeyAction) {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') {
                listeningKeyAction = null;
                renderKeybindsUI();
                return;
            }
            const combo = eventToCombo(e);
            if (!combo) return;
            state.keybinds[listeningKeyAction] = combo;
            listeningKeyAction = null;
            saveKeybinds();
            renderKeybindsUI();
            return;
        }

        const tag = document.activeElement?.tagName;
        const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

        if (e.key === 'Escape') {
            if (el('intro-modal')?.classList.contains('show')) closeIntroModal();
            else if (el('chord-modal').classList.contains('show')) closeChordModal();
            else if (el('chop-modal').classList.contains('show')) closeChopModal();
            else if (el('arp-modal').classList.contains('show')) closeArpModal();
            else if (el('settings-modal').classList.contains('show')) closeSettingsModal();
            else if (state.selectedNoteIds.length) {
                state.selectedNoteIds = [];
                renderPianoRoll();
                renderVelocity();
            } else if (!el('drag-midi-bar')?.hidden) {
                el('drag-midi-bar').hidden = true;
            }
            return;
        }
        if (isTyping) return;

        const combo = eventToCombo(e);
        const kb = state.keybinds || DEFAULT_KEYBINDS;
        const keyLower = e.key.toLowerCase();
        const modCtrl = e.ctrlKey || e.metaKey;

        // Match user-configurable shortcuts first
        if (combo === kb.playStop) {
            e.preventDefault();
            togglePlay();
            return;
        }
        if (combo === kb.generate) {
            e.preventDefault();
            handleGenerateClick();
            return;
        }
        if (combo === kb.randRhythm) {
            e.preventDefault();
            handleRandRhythm();
            return;
        }
        if (combo === kb.chop) {
            e.preventDefault();
            openChopModal();
            return;
        }
        if (combo === kb.arp) {
            e.preventDefault();
            openArpModal();
            return;
        }
        if (combo === kb.flip) {
            e.preventDefault();
            handleFlip();
            return;
        }
        if (combo === kb.halfTime) {
            e.preventDefault();
            handleHalfTime();
            return;
        }
        if (combo === kb.quantizeDrag) {
            e.preventDefault();
            handleQuantize();
            return;
        }
        if (combo === kb.undo) {
            e.preventDefault();
            handleUndo();
            return;
        }
        if (combo === kb.redo || (modCtrl && !e.altKey && keyLower === 'z' && e.shiftKey)) {
            e.preventDefault();
            handleRedo();
            return;
        }

        // Duplicate / Select All
        if (modCtrl && !e.altKey) {
            if (keyLower === 'd') {
                e.preventDefault();
                const { notes, duplicatedIds } = duplicateNotes(state.melody, state.selectedNoteIds, state.snap, nextUid, getTotalLoopBeats());
                if (duplicatedIds.length) {
                    pushHistory();
                    state.melody = notes;
                    state.selectedNoteIds = duplicatedIds;
                    syncBaseFromActive();
                    renderPianoRoll();
                    renderVelocity();
                    showToast(`Duplicated ${duplicatedIds.length} note(s) (Ctrl+D)`);
                }
            } else if (keyLower === 'a') {
                e.preventDefault();
                state.selectedNoteIds = state.melody.map(n => n.id);
                renderPianoRoll();
                renderVelocity();
                showToast(`Selected ${state.selectedNoteIds.length} notes`);
            }
            return;
        }

        // Built-in Alt shortcuts (Strum, Randomize, Nudge, Velocity Scale)
        if (e.altKey && !modCtrl) {
            if (keyLower === 's') {
                e.preventDefault();
                handleStrum();
            } else if (keyLower === 'r') {
                e.preventDefault();
                handleRandomize();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                commitMelodyMutation(nudgeNotesOffset(state.melody, state.selectedNoteIds, -0.025), 'Nudge -offset');
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                commitMelodyMutation(nudgeNotesOffset(state.melody, state.selectedNoteIds, 0.025), 'Nudge +offset');
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                if (!state.selectedNoteIds.length) {
                    showToast('Select notes first to scale velocity (Alt+↑/↓)');
                    return;
                }
                const dv = e.key === 'ArrowUp' ? 0.08 : -0.08;
                commitMelodyMutation(scaleSelectedVelocity(state.melody, state.selectedNoteIds, dv), dv > 0 ? 'Velocity +' : 'Velocity -');
            }
            return;
        }

        // Shift+L: Legato
        if (e.shiftKey && !e.altKey && !modCtrl && keyLower === 'l') {
            e.preventDefault();
            if (!state.melody.length) return;
            commitMelodyMutation(legatoNotes(state.melody, state.selectedNoteIds, getTotalLoopBeats()), 'Legato (Shift+L)');
            return;
        }

        // Arrow pitch & step navigation (with or without Shift)
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            if (!state.melody.length) return;
            const semi = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 12 : 1);
            commitMelodyMutation(
                transposeNotes(state.melody, state.selectedNoteIds, semi),
                `${semi > 0 ? '+' : ''}${semi} st`
            );
            return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            if (!state.melody.length) return;
            const delta = (e.key === 'ArrowRight' ? 1 : -1) * state.snap;
            commitMelodyMutation(shiftNotesStep(state.melody, state.selectedNoteIds, delta, getTotalLoopBeats()), 'Moved notes');
            return;
        }

        // Delete / Backspace: remove selected notes
        if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            if (!state.selectedNoteIds.length) return showToast('No notes selected to delete');
            const nextMel = deleteSelectedNotes(state.melody, state.selectedNoteIds);
            state.selectedNoteIds = [];
            commitMelodyMutation(nextMel, 'Deleted selected notes');
            return;
        }

        // Single-key Tools (V/P/E) & Snap (1-5)
        if (!e.shiftKey && !e.altKey && !modCtrl) {
            if (keyLower === 'v') {
                setTool('select');
                showToast('Tool: Select (V)');
            } else if (keyLower === 'p') {
                setTool('draw');
                showToast('Tool: Pencil (P)');
            } else if (keyLower === 'e') {
                setTool('erase');
                showToast('Tool: Erase (E)');
            } else if (SNAP_KEYS[e.key]) {
                const s = SNAP_KEYS[e.key];
                setSnapValue(s.val, s.label);
            }
        }
    });
}

export function initUI() {
    const vis = el('mini-vis');
    if (vis) {
        vis.innerHTML = '';
        for (let i = 0; i < 16; i++) {
            const b = document.createElement('div');
            b.className = 'vis-bar';
            vis.appendChild(b);
        }
        visBars = Array.from(vis.querySelectorAll('.vis-bar'));
    }

    const rollCanvas = el('roll-canvas');
    if (rollCanvas) {
        rollViewportWidth = rollCanvas.clientWidth || 800;
        syncRollWidth();
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver((entries) => {
                if (entries[0]) {
                    rollViewportWidth = entries[0].contentRect.width || 800;
                    syncRollWidth();
                }
            });
            ro.observe(rollCanvas);
        }
    }

    if (readStorage(STORAGE_KEYS.PRESET)) {
        const opt = el('saved-preset-opt');
        if (opt) opt.hidden = false;
    }

    const savedLang = readStorage(STORAGE_KEYS.LANG);
    state.lang = savedLang === 'es' ? 'es' : 'en';
    state.keybinds = loadKeybinds();
    state.uiPrefs = loadUiPrefs();

    buildPianoRollBase();
    bindDelegatedEditors();

    setAudioFrameListener(handleAudioFrame);
    setMidiOutputHooks({ onNote: sendLiveMidiNote, onStop: stopAllLiveMidi });
    initWebMIDI({
        onDevicesChange: renderWebMidiUI,
        onNoteOn: (midi, vel) => {
            startLiveNote(midi, vel);
            recordMidiSeedNote(midi, vel);
            updateMidiSeedBadge();
        },
        onNoteOff: (midi) => stopLiveNote(midi)
    });

    initKnobs();
    updateSoundIcon();
    applyUiPrefs();
    applyLanguage();
    bindEvents();
    playIntroEntranceOnce();
}
