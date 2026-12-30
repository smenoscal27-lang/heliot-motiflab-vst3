import {
    MIN_MIDI,
    MAX_MIDI,
    DEFAULT_KNOBS,
    STORAGE_KEYS,
    state,
    nextUid,
    pushHistory,
    undo,
    redo,
    readStorage,
    writeStorage
} from './state.js';
import {
    NOTES,
    GENRES,
    PRESETS,
    scalePCs,
    parseChordString,
    generateCompositionData,
    quantizeNotes,
    flipNotes,
    chopNotes,
    arpeggiateChords,
    strumChords,
    randomizeNotes
} from './theory.js';
import {
    auditionChord,
    auditionNote,
    startLiveNote,
    stopLiveNote,
    updateMasterTone,
    togglePlay,
    stopPlayback,
    setAudioFrameListener,
    setMidiOutputHooks,
    resetPlayheadPosition,
    setTextureSample,
    clearTextureSample,
    getActiveTextureSample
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
    getFreesoundToken,
    saveFreesoundToken,
    searchFreesound,
    toggleSamplePreview,
    stopSamplePreview,
    downloadSampleFile
} from './freesound.js';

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

let toastTimer = null;
let editingChordIndex = null;
let visBars = [];

// Cached DOM references & animation state (avoids per-frame DOM queries/repaints)
const keyElsByMidi = new Map();
const rowElsByMidi = new Map();
const melodyMap = new Map();
let rollCanvasWidth = 800;
let lastUiPlaying = null;
let lastActiveBar = -1;
let lastPlayheadVisible = false;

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

function regenerateLocal(saveHist = true) {
    if (saveHist && state.melody.length) pushHistory();
    const { chords, melody } = generateCompositionData(state, nextUid);
    state.chords = chords;
    state.melody = melody;
}

function syncControlsFromState() {
    el('genre-select').value = state.genre;
    el('key-select').value = state.key;
    el('scale-select').value = state.scale;
    el('vibe-select').value = state.vibe;
    el('sound-select').value = state.sound;
    el('bpm-input').value = state.bpm;
    el('halftime-btn')?.classList.toggle('active', state.halfTime);
    document.querySelectorAll('.struct-btn').forEach(b => b.classList.toggle('active', b.dataset.struct === state.structure));
    ['tone', 'humanize', 'density', 'space'].forEach(k => drawKnob(k, state[k]));
    updateSoundIcon();
    updateMasterTone();
}

function downloadMidiFile() {
    const data = buildMidiBytes({
        bpm: state.bpm,
        chords: state.chords,
        melody: state.melody,
        halfTime: state.halfTime
    });
    const url = URL.createObjectURL(new Blob([data], { type: 'audio/midi' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = getMidiFilename({
        genre: state.genre,
        key: state.key,
        scale: state.scale,
        halfTime: state.halfTime
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ================================================================
// KNOBS (RAF-coalesced pointer drag + SVG attribute updates)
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
            showToast(`${key.toUpperCase()} reset to ${state[key]}%`);
        });

        unit.addEventListener('wheel', (e) => {
            e.preventDefault();
            const step = e.shiftKey ? 1 : 3;
            state[key] = Math.max(0, Math.min(100, state[key] + (e.deltaY < 0 ? step : -step)));
            drawKnob(key, state[key]);
            if (key === 'tone') updateMasterTone();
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
    state.chords.forEach((c, i) => {
        const nameEl = el(`chord-name-${i}`);
        const romEl = el(`chord-rom-${i}`);
        if (nameEl) nameEl.textContent = c.label;
        if (romEl) romEl.textContent = c.roman;
    });
}

export function renderPianoRoll() {
    const notesEl = el('notes-layer');
    if (!notesEl) return;

    updateScaleHighlights();
    notesEl.innerHTML = '';
    melodyMap.clear();

    const rows = MAX_MIDI - MIN_MIDI + 1;
    const rowH = 100 / rows;
    const frag = document.createDocumentFragment();

    if (state.tab === 'all' || state.tab === 'chords') {
        state.chords.forEach((ch, bIdx) => {
            ch.midiNotes.forEach((m, nIdx) => {
                if (m < MIN_MIDI || m > MAX_MIDI) return;
                const strumBeat = ch.strumOffsets?.[nIdx] || 0;
                const leftPct = bIdx * 25 + 0.2 + (strumBeat / 16) * 100;
                const widthPct = Math.max(4, 24.4 - (strumBeat / 16) * 100);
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

    if (state.tab === 'all' || state.tab === 'melody' || state.tab === 'velocity') {
        state.melody.forEach(n => {
            melodyMap.set(n.id, n);
            if (n.midi < MIN_MIDI || n.midi > MAX_MIDI) return;
            const d = document.createElement('div');
            d.className = 'note-block melody';
            d.dataset.noteId = String(n.id);
            d.style.left = `${(n.step / 16) * 100}%`;
            d.style.width = `${Math.max(0.65, (n.dur / 16) * 100 - 0.14)}%`;
            d.style.top = `${((MAX_MIDI - n.midi) / rows) * 100}%`;
            d.style.height = `${rowH}%`;
            if (n.dur >= 0.24) d.textContent = NOTES[n.midi % 12];
            frag.appendChild(d);
        });
    }

    notesEl.appendChild(frag);
}

export function renderVelocity() {
    const vc = el('vel-canvas');
    if (!vc) return;
    vc.innerHTML = '';

    const frag = document.createDocumentFragment();
    const sorted = [...state.melody].sort((a, b) => a.step - b.step);

    sorted.forEach(n => {
        const w = document.createElement('div');
        w.className = 'vel-bar-wrap';
        w.dataset.noteId = String(n.id);
        w.style.left = `${((n.step + 0.18) / 16) * 100}%`;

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
            const px = (pct * 0.01 * rollCanvasWidth).toFixed(2);
            ph.style.transform = `translate3d(${px}px, 0, 0)`;
        }
    }

    const nextActiveBar = shouldShowPh ? bar : -1;
    if (lastActiveBar !== nextActiveBar) {
        if (lastActiveBar >= 0) el(`chord-${lastActiveBar}`)?.classList.remove('active');
        if (nextActiveBar >= 0) el(`chord-${nextActiveBar}`)?.classList.add('active');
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
    const pill = el('webmidi-status-pill');
    const pillTxt = el('webmidi-status-text');
    const modalStatus = el('midi-modal-status');
    const inSel = el('midi-in-select');
    const outSel = el('midi-out-select');

    const hasDevices = status.inputs.length > 0 || status.outputs.length > 0;
    if (pill) pill.classList.toggle('connected', hasDevices);
    if (pillTxt) pillTxt.textContent = status.summaryText;

    if (modalStatus) {
        modalStatus.textContent = status.summaryText;
        modalStatus.classList.toggle('offline', !hasDevices);
    }

    if (inSel) {
        inSel.innerHTML = '';
        if (status.inputs.length) {
            const allOpt = document.createElement('option');
            allOpt.value = 'all';
            allOpt.textContent = `Todos (${status.inputs.length} conectado${status.inputs.length > 1 ? 's' : ''})`;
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
        noneOpt.textContent = status.inputs.length ? 'Desactivar MIDI IN' : 'Sin dispositivos MIDI';
        inSel.appendChild(noneOpt);
        inSel.value = status.selectedInputId;
    }

    if (outSel) {
        outSel.innerHTML = '';
        const offOpt = document.createElement('option');
        offOpt.value = 'none';
        offOpt.textContent = status.outputs.length ? 'Desactivado (Solo Web Audio)' : 'Sin dispositivos MIDI';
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
    el('roll-layout').style.height = t === 'velocity' ? '145px' : '228px';
    el('velocity-wrap').style.height = t === 'velocity' ? '147px' : '64px';
    renderPianoRoll();
}

function setTool(t) {
    state.tool = t;
    document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
    el('roll-canvas').style.cursor = t === 'erase' ? 'not-allowed' : (t === 'draw' ? 'crosshair' : 'default');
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
            humanize: state.humanize,
            space: state.space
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

    const { fxAction, name, ...presetParams } = p;
    Object.assign(state, presetParams);
    syncControlsFromState();
    regenerateLocal(true);
    applyPresetFxAction(fxAction);
    renderAll();
    showToast(`Preset loaded: ${name || id.replace(/_/g, ' ').toUpperCase()}`);
}

function saveCurrentPreset() {
    const data = {
        genre: state.genre,
        key: state.key,
        scale: state.scale,
        vibe: state.vibe,
        sound: state.sound,
        bpm: state.bpm,
        structure: state.structure,
        tone: state.tone,
        humanize: state.humanize,
        density: state.density,
        space: state.space
    };
    if (writeStorage(STORAGE_KEYS.PRESET, JSON.stringify(data))) {
        el('saved-preset-opt').hidden = false;
        el('preset-select').value = 'saved';
        showToast('Preset saved to browser');
    } else {
        showToast('Could not save preset');
    }
}

function loadSavedPreset() {
    if (readStorage(STORAGE_KEYS.PRESET)) {
        loadPreset('saved');
    } else {
        showToast('No saved preset found yet');
    }
}

// ================================================================
// MODALS
// ================================================================
function openChordModal(idx) {
    editingChordIndex = idx;
    const cur = state.chords[idx]?.label || 'Am';
    el('chord-modal-title').textContent = `EDIT BAR ${idx + 1} CHORD`;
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
    const parsed = parseChordString(val);
    if (!parsed) {
        showToast('Invalid chord symbol (e.g. Am, F#m7, Cmaj7)');
        return;
    }
    pushHistory();
    state.chords[editingChordIndex] = parsed;
    const idx = editingChordIndex;
    closeChordModal();
    renderAll();
    auditionChord(idx);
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
    syncChopModalUI();
    el('chop-modal').classList.add('show');
}

function closeChopModal() {
    el('chop-modal').classList.remove('show');
}

function applyChopModal() {
    if (!state.melody.length) return closeChopModal();
    const { notes, choppedAny } = chopNotes(state.melody, chopCfg, nextUid);
    if (!choppedAny) {
        showToast('No notes matched target bar');
        return;
    }
    pushHistory();
    state.melody = notes;
    closeChopModal();
    renderPianoRoll();
    renderVelocity();
    showToast('Chop applied (Alt+U)');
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
        space: state.space
    }, nextUid);
    closeArpModal();
    renderPianoRoll();
    renderVelocity();
    showToast(`Arpeggiated (${arpCfg.mode.toUpperCase()} • Alt+A)`);
}

function refreshFreesoundBadge() {
    const hasToken = Boolean(getFreesoundToken());
    const badge = el('samples-token-badge');
    const notice = el('samples-no-token');
    const texBox = el('samples-active-texture');
    const texLbl = el('samples-texture-label');
    const activeTex = getActiveTextureSample();

    if (badge) {
        badge.textContent = hasToken ? '● API READY' : '○ NO TOKEN';
        badge.classList.toggle('offline', !hasToken);
    }
    if (notice) {
        notice.hidden = hasToken;
    }
    if (texBox && texLbl) {
        texBox.hidden = !activeTex;
        if (activeTex) {
            texLbl.textContent = `TEXTURA ACTIVA: ${activeTex.name.slice(0, 28)}`;
        }
    }
}

function openSettingsModal() {
    const inp = el('freesound-key-input');
    if (inp) inp.value = getFreesoundToken();
    refreshWebMIDI().then(renderWebMidiUI);
    el('settings-modal').classList.add('show');
}

function closeSettingsModal(saveToken = true) {
    if (saveToken) {
        const inp = el('freesound-key-input');
        if (inp) saveFreesoundToken(inp.value);
        refreshFreesoundBadge();
    }
    el('settings-modal').classList.remove('show');
}

function openSamplesModal() {
    refreshFreesoundBadge();
    el('samples-modal').classList.add('show');
    setTimeout(() => el('samples-query-input')?.focus(), 40);
}

function closeSamplesModal() {
    stopSamplePreview();
    el('samples-modal').classList.remove('show');
}

function renderSampleResults(items, statusMsg = '') {
    const box = el('samples-results');
    if (!box) return;
    box.innerHTML = '';

    if (statusMsg) {
        const div = document.createElement('div');
        div.className = 'samples-empty';
        div.textContent = statusMsg;
        box.appendChild(div);
        return;
    }

    if (!items.length) {
        const div = document.createElement('div');
        div.className = 'samples-empty';
        div.textContent = 'No se encontraron samples para esa búsqueda.';
        box.appendChild(div);
        return;
    }

    const frag = document.createDocumentFragment();
    items.forEach(sample => {
        const row = document.createElement('div');
        row.className = 'sample-row';

        const meta = document.createElement('div');
        meta.className = 'sample-meta';
        const title = document.createElement('div');
        title.className = 'sample-title';
        title.textContent = sample.name;
        const sub = document.createElement('div');
        sub.className = 'sample-sub';
        sub.textContent = `${sample.duration}s • by ${sample.username}`;
        meta.appendChild(title);
        meta.appendChild(sub);

        const actions = document.createElement('div');
        actions.className = 'sample-actions';

        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'sample-btn';
        prevBtn.textContent = '▶';
        prevBtn.title = 'Preescuchar';
        prevBtn.addEventListener('click', async () => {
            await toggleSamplePreview(sample.previewUrl, (activeUrl) => {
                document.querySelectorAll('#samples-results .sample-btn.playing').forEach(b => {
                    b.classList.remove('playing');
                    b.textContent = '▶';
                });
                if (activeUrl === sample.previewUrl) {
                    prevBtn.classList.add('playing');
                    prevBtn.textContent = '■';
                }
            });
        });

        const useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'sample-btn';
        useBtn.textContent = '＋ Usar';
        useBtn.title = 'Cargar como textura sincronizada al Play';
        useBtn.addEventListener('click', () => {
            setTextureSample(sample);
            refreshFreesoundBadge();
            showToast(`Textura cargada: ${sample.name.slice(0, 24)}`);
        });

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'sample-btn';
        dlBtn.textContent = '⬇';
        dlBtn.title = 'Descargar MP3';
        dlBtn.addEventListener('click', async () => {
            await downloadSampleFile(sample);
            showToast(`Descargando: ${sample.name.slice(0, 24)}`);
        });

        actions.appendChild(prevBtn);
        actions.appendChild(useBtn);
        actions.appendChild(dlBtn);
        row.appendChild(meta);
        row.appendChild(actions);
        frag.appendChild(row);
    });

    box.appendChild(frag);
}

async function runSampleSearch(queryText) {
    refreshFreesoundBadge();
    if (!getFreesoundToken()) {
        renderSampleResults([], 'Ingresa tu Freesound API Key gratuita para buscar samples.');
        return;
    }

    renderSampleResults([], 'Buscando en Freesound...');
    const res = await searchFreesound(queryText, 8);
    if (!res.ok) {
        if (res.error === 'ABORTED') return;
        if (res.error === 'INVALID_TOKEN') {
            renderSampleResults([], 'Token de Freesound inválido o expirado.');
        } else if (res.error === 'NO_TOKEN') {
            renderSampleResults([], 'Configura tu Freesound API Key para buscar.');
        } else {
            renderSampleResults([], 'No se pudo conectar con Freesound. Verifica tu red.');
        }
        return;
    }

    renderSampleResults(res.results);
}

// ================================================================
// TOOLBAR HANDLERS
// ================================================================
function handleGenerateClick() {
    regenerateLocal(true);
    resetPlayheadPosition();
    renderAll();
    showToast(`Generated • ${state.genre.toUpperCase()} in ${state.key} ${state.scale.replace('_', ' ')}`);
}

function handleUndo() {
    if (undo()) {
        renderAll();
        showToast('Undo');
    } else {
        showToast('Nothing to undo');
    }
}

function handleRedo() {
    if (redo()) {
        renderAll();
        showToast('Redo');
    } else {
        showToast('Nothing to redo');
    }
}

function handleQuantize() {
    if (!state.melody.length) return showToast('No melody notes to quantize');
    pushHistory();
    state.melody = quantizeNotes(state.melody, state.snap);
    renderPianoRoll();
    renderVelocity();
    showToast(`Quantized to 1/${Math.round(4 / state.snap)}`);
}

function handleFlip() {
    if (!state.melody.length) return showToast('No melody notes to flip');
    pushHistory();
    state.melody = flipNotes(state.melody);
    renderPianoRoll();
    renderVelocity();
    showToast('Melody flipped horizontally (Alt+Y)');
}

function handleStrum() {
    if (!state.chords.length) return showToast('No chords to strum');
    pushHistory();
    const alreadyStrummed = state.chords.some(c => (c.strumOffsets?.[1] || 0) > 0);
    state.chords = strumChords(state.chords, alreadyStrummed ? 0 : 0.05);
    renderPianoRoll();
    auditionChord(0);
    showToast(alreadyStrummed ? 'Chord strum reset' : 'Chords strummed (Alt+S)');
}

function handleRandomize() {
    if (!state.melody.length) return showToast('No melody notes to randomize');
    pushHistory();
    state.melody = randomizeNotes(state.melody, state);
    renderPianoRoll();
    renderVelocity();
    showToast('Melody & velocity randomized (Alt+R)');
}

function handleHalfTime() {
    state.halfTime = !state.halfTime;
    el('halftime-btn')?.classList.toggle('active', state.halfTime);
    showToast(state.halfTime ? 'Half-Time 0.5x ON (Gross Beat)' : 'Half-Time OFF (1.0x)');
}

// ================================================================
// DELEGATED PIANO ROLL & VELOCITY INTERACTION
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
            renderPianoRoll();
            renderVelocity();
            return;
        }

        if (state.tool === 'select') {
            const rect = notesLayer.getBoundingClientRect();
            const rows = MAX_MIDI - MIN_MIDI + 1;
            const startX = e.clientX;
            const startY = e.clientY;
            const origStep = n.step;
            const origMidi = n.midi;
            let dragged = false;
            let histSaved = false;

            const onMove = (ev) => {
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                if (!dragged && Math.hypot(dx, dy) < 5) return;

                if (!histSaved) {
                    pushHistory();
                    histSaved = true;
                }
                dragged = true;

                const stepDelta = (dx / rect.width) * 16;
                const newStep = Math.max(0, Math.min(15.75, Math.round((origStep + stepDelta) / state.snap) * state.snap));
                const rowDelta = Math.round((dy / rect.height) * rows);
                const newMidi = Math.max(MIN_MIDI, Math.min(MAX_MIDI, origMidi - rowDelta));

                if (newMidi !== n.midi) {
                    n.midi = newMidi;
                    auditionNote(n.midi, n.velocity);
                }
                n.step = newStep;
                n.relStep = newStep % 4;
                noteBlock.style.left = `${(n.step / 16) * 100}%`;
                noteBlock.style.top = `${((MAX_MIDI - n.midi) / rows) * 100}%`;
                if (n.dur >= 0.24) noteBlock.textContent = NOTES[n.midi % 12];
            };

            const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                if (!dragged) {
                    auditionNote(n.midi, n.velocity);
                } else {
                    state.melody.sort((a, b) => a.step - b.step);
                    renderVelocity();
                }
            };

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            return;
        }

        auditionNote(n.midi, n.velocity);
    });

    // Delegated Velocity lane dragging with RAF coalescing
    const vc = el('vel-canvas');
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
// EVENT BINDING & INITIALIZATION
// ================================================================
function bindEvents() {
    el('win-min-btn').addEventListener('click', () => {
        const shell = el('vst-shell');
        const minimized = shell.classList.toggle('minimized');
        showToast(minimized ? 'heliot VST3 minimized to rack' : 'heliot VST3 restored');
    });
    el('win-stop-btn').addEventListener('click', () => {
        stopPlayback();
        showToast('Audio stopped');
    });

    // Transport
    el('play-btn').addEventListener('click', togglePlay);
    el('stop-btn').addEventListener('click', stopPlayback);
    el('bpm-up-btn').addEventListener('click', () => changeBpm(1));
    el('bpm-down-btn').addEventListener('click', () => changeBpm(-1));
    el('bpm-input').addEventListener('change', (e) => {
        state.bpm = Math.max(60, Math.min(180, parseInt(e.target.value, 10) || 128));
        e.target.value = state.bpm;
    });

    // Presets, Samples & Settings
    el('preset-select').addEventListener('change', (e) => loadPreset(e.target.value));
    el('save-preset-btn').addEventListener('click', saveCurrentPreset);
    el('load-preset-btn').addEventListener('click', loadSavedPreset);
    el('samples-btn').addEventListener('click', openSamplesModal);
    el('settings-btn').addEventListener('click', openSettingsModal);
    el('webmidi-status-pill').addEventListener('click', openSettingsModal);

    // Musical Settings
    el('genre-select').addEventListener('change', (e) => {
        state.genre = e.target.value;
        state.progIndex = 0;
        const g = GENRES[state.genre];
        state.bpm = g.bpm;
        state.sound = g.sound;
        el('bpm-input').value = g.bpm;
        el('sound-select').value = g.sound;
        updateSoundIcon();
        updateMasterTone();
        regenerateLocal(true);
        renderAll();
    });
    el('key-select').addEventListener('change', (e) => {
        state.key = e.target.value;
        regenerateLocal(true);
        renderAll();
    });
    el('scale-select').addEventListener('change', (e) => {
        state.scale = e.target.value;
        regenerateLocal(true);
        renderAll();
    });
    el('vibe-select').addEventListener('change', (e) => {
        state.vibe = e.target.value;
        regenerateLocal(true);
        renderAll();
    });
    el('sound-select').addEventListener('change', (e) => {
        state.sound = e.target.value;
        updateSoundIcon();
        showToast(`Sound: ${e.target.options[e.target.selectedIndex].text}`);
    });

    // Structure & Generate
    document.querySelectorAll('.struct-btn').forEach(btn => {
        btn.addEventListener('click', () => setStructure(btn.dataset.struct));
    });
    el('generate-btn').addEventListener('click', handleGenerateClick);

    // Chord strip
    el('prog-prev-btn').addEventListener('click', () => {
        const g = GENRES[state.genre] || GENRES.rock;
        state.progIndex = (state.progIndex - 1 + g.progs.length) % g.progs.length;
        regenerateLocal(true);
        renderAll();
    });
    el('prog-next-btn').addEventListener('click', () => {
        const g = GENRES[state.genre] || GENRES.rock;
        state.progIndex = (state.progIndex + 1) % g.progs.length;
        regenerateLocal(true);
        renderAll();
    });
    document.querySelectorAll('.chord-card').forEach(card => {
        const idx = Number(card.dataset.chordIdx);
        card.addEventListener('click', () => auditionChord(idx));
        card.addEventListener('dblclick', () => openChordModal(idx));
    });

    // Editor tabs & tools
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
    el('flip-btn').addEventListener('click', handleFlip);
    el('halftime-btn').addEventListener('click', handleHalfTime);
    el('undo-btn').addEventListener('click', handleUndo);
    el('redo-btn').addEventListener('click', handleRedo);
    el('snap-select').addEventListener('change', (e) => {
        state.snap = parseFloat(e.target.value);
    });

    // Piano roll draw click
    el('grid-inner').addEventListener('click', (e) => {
        if (state.tool !== 'draw') return;
        const rect = e.currentTarget.getBoundingClientRect();
        const xPct = (e.clientX - rect.left) / rect.width;
        const yPct = (e.clientY - rect.top) / rect.height;
        const rows = MAX_MIDI - MIN_MIDI + 1;
        const midi = Math.max(MIN_MIDI, Math.min(MAX_MIDI, MAX_MIDI - Math.floor(yPct * rows)));
        const rawStep = xPct * 16;
        const step = Math.floor(rawStep / state.snap) * state.snap;

        pushHistory();
        state.melody.push({
            id: nextUid(),
            step,
            relStep: step % 4,
            midi,
            dur: Math.max(0.5, state.snap),
            velocity: 0.82,
            offset: 0
        });
        state.melody.sort((a, b) => a.step - b.step);
        renderPianoRoll();
        renderVelocity();
        auditionNote(midi, 0.82);
    });

    // MIDI Export (.mid file)
    el('midi-export-btn').addEventListener('click', () => {
        downloadMidiFile();
        showToast(state.halfTime ? 'Multi-track MIDI exported (Half-Time 0.5x)' : 'Multi-track MIDI exported');
    });

    // Chord Modal
    el('chord-cancel-btn').addEventListener('click', closeChordModal);
    el('chord-save-btn').addEventListener('click', saveChordModal);
    el('chord-modal').addEventListener('click', (e) => {
        if (e.target.id === 'chord-modal') closeChordModal();
    });
    el('chord-modal-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveChordModal();
        if (e.key === 'Escape') closeChordModal();
    });

    // Chop Modal (Alt+U)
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

    // Arp Modal (Alt+A)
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

    // Settings Modal (Web MIDI + Freesound Token)
    el('midi-in-select').addEventListener('change', (e) => setSelectedMidiInput(e.target.value));
    el('midi-out-select').addEventListener('change', (e) => setSelectedMidiOutput(e.target.value));
    el('midi-refresh-btn').addEventListener('click', () => {
        refreshWebMIDI().then(status => {
            renderWebMidiUI(status);
            showToast(status.summaryText);
        });
    });
    el('fs-key-toggle-btn').addEventListener('click', () => {
        const inp = el('freesound-key-input');
        inp.type = inp.type === 'password' ? 'text' : 'password';
    });
    el('fs-key-clear-btn').addEventListener('click', () => {
        el('freesound-key-input').value = '';
        saveFreesoundToken('');
        refreshFreesoundBadge();
        showToast('Freesound token cleared');
    });
    el('settings-open-samples-btn').addEventListener('click', () => {
        closeSettingsModal(true);
        openSamplesModal();
    });
    el('freesound-key-form').addEventListener('submit', (e) => {
        e.preventDefault();
        closeSettingsModal(true);
        showToast('Configuración guardada');
    });
    el('settings-modal').addEventListener('click', (e) => {
        if (e.target.id === 'settings-modal') closeSettingsModal(true);
    });

    // Freesound Samples Modal
    el('samples-close-btn').addEventListener('click', closeSamplesModal);
    el('samples-clear-texture-btn').addEventListener('click', () => {
        clearTextureSample();
        refreshFreesoundBadge();
        showToast('Textura removida');
    });
    el('samples-modal').addEventListener('click', (e) => {
        if (e.target.id === 'samples-modal') closeSamplesModal();
    });
    el('samples-goto-settings-btn').addEventListener('click', () => {
        closeSamplesModal();
        openSettingsModal();
    });
    el('samples-search-form').addEventListener('submit', (e) => {
        e.preventDefault();
        runSampleSearch(el('samples-query-input').value);
    });
    el('samples-tags').addEventListener('click', (e) => {
        const chip = e.target.closest('.chip-btn');
        if (!chip) return;
        const q = chip.dataset.query || '';
        el('samples-query-input').value = q;
        runSampleSearch(q);
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
        const tag = document.activeElement?.tagName;
        const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

        if (e.key === 'Escape') {
            if (el('chord-modal').classList.contains('show')) closeChordModal();
            else if (el('chop-modal').classList.contains('show')) closeChopModal();
            else if (el('arp-modal').classList.contains('show')) closeArpModal();
            else if (el('settings-modal').classList.contains('show')) closeSettingsModal(true);
            else if (el('samples-modal').classList.contains('show')) closeSamplesModal();
            return;
        }
        if (isTyping) return;

        const keyLower = e.key.toLowerCase();
        if (e.code === 'Space') {
            e.preventDefault();
            togglePlay();
        } else if (e.altKey && keyLower === 'u') {
            e.preventDefault();
            openChopModal();
        } else if (e.altKey && keyLower === 'a') {
            e.preventDefault();
            openArpModal();
        } else if (e.altKey && keyLower === 's') {
            e.preventDefault();
            handleStrum();
        } else if (e.altKey && keyLower === 'r') {
            e.preventDefault();
            handleRandomize();
        } else if (e.altKey && keyLower === 'y') {
            e.preventDefault();
            handleFlip();
        } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && keyLower === 'z') {
            e.preventDefault();
            handleUndo();
        } else if ((e.ctrlKey || e.metaKey) && (keyLower === 'y' || (e.shiftKey && keyLower === 'z'))) {
            e.preventDefault();
            handleRedo();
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
        rollCanvasWidth = rollCanvas.clientWidth || 800;
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver((entries) => {
                if (entries[0]) rollCanvasWidth = entries[0].contentRect.width || 800;
            });
            ro.observe(rollCanvas);
        }
    }

    if (readStorage(STORAGE_KEYS.PRESET)) {
        const opt = el('saved-preset-opt');
        if (opt) opt.hidden = false;
    }

    buildPianoRollBase();
    bindDelegatedEditors();

    setAudioFrameListener(handleAudioFrame);
    setMidiOutputHooks({ onNote: sendLiveMidiNote, onStop: stopAllLiveMidi });
    initWebMIDI({
        onDevicesChange: renderWebMidiUI,
        onNoteOn: (midi, vel) => startLiveNote(midi, vel),
        onNoteOff: (midi) => stopLiveNote(midi)
    });

    initKnobs();
    updateSoundIcon();
    refreshFreesoundBadge();
    bindEvents();
}
