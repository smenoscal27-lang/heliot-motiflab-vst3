// Pure, framework-agnostic Music Theory & Melody Generation Engine.
// Zero DOM, window, or browser storage dependencies: 1:1 portable to C++20 / JUCE 8.

export const MIN_MIDI = 48; // C3
export const MAX_MIDI = 76; // E5
export const TOTAL_BEATS = 16;

export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT_MAP = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
export const ROMANS_MAJ = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export const ROMANS_MIN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

export const SCALES = {
    minor:             [0, 2, 3, 5, 7, 8, 10],
    major:             [0, 2, 4, 5, 7, 9, 11],
    harmonic_minor:    [0, 2, 3, 5, 7, 8, 11],
    melodic_minor:     [0, 2, 3, 5, 7, 9, 11],
    dorian:            [0, 2, 3, 5, 7, 9, 10],
    phrygian:          [0, 1, 3, 5, 7, 8, 10],
    phrygian_dominant: [0, 1, 4, 5, 7, 8, 10],
    lydian:            [0, 2, 4, 6, 7, 9, 11],
    mixolydian:        [0, 2, 4, 5, 7, 9, 10],
    pentatonic_minor:  [0, 3, 5, 7, 10],
    pentatonic_major:  [0, 2, 4, 7, 9],
    blues:             [0, 3, 5, 6, 7, 10]
};

// Circular urban progressions from Guía Maestra (i-VI-III-VII, VI-VII-i, i-VII-VI-V, i-iv)
export const CIRCULAR_PROGRESSIONS = {
    epic_reggaeton: [0, 5, 2, 6], // i - VI - III - VII
    hypnotic_loop:  [5, 6, 0, 0], // VI - VII - i - i
    andaluz:        [0, 6, 5, 4], // i - VII - VI - V
    dark_two_chord: [0, 3, 0, 3]  // i - iv - i - iv
};

// Section Profiles (Module 4: Contrast Rule between Verse, Pre-Chorus, Chorus, etc.)
export const SECTION_PROFILES = {
    intro:      { registerOffset: -2, spanLimit: 7,  densityMul: 0.55, monotoneBias: 0.30, sustainMul: 1.15, ascendingBias: false, cadenceBreath: true  },
    verse:      { registerOffset: -5, spanLimit: 7,  densityMul: 1.16, monotoneBias: 0.58, sustainMul: 0.85, ascendingBias: false, cadenceBreath: false },
    prechorus:  { registerOffset:  1, spanLimit: 9,  densityMul: 0.65, monotoneBias: 0.14, sustainMul: 1.35, ascendingBias: true,  cadenceBreath: true  },
    chorus:     { registerOffset:  4, spanLimit: 12, densityMul: 0.92, monotoneBias: 0.22, sustainMul: 1.00, ascendingBias: false, cadenceBreath: true  },
    postchorus: { registerOffset:  2, spanLimit: 7,  densityMul: 0.84, monotoneBias: 0.45, sustainMul: 0.84, ascendingBias: false, cadenceBreath: false }
};

export function resolveSectionForBar(barIdx, totalBars, sectionMode = 'auto') {
    if (sectionMode && sectionMode !== 'auto' && SECTION_PROFILES[sectionMode]) {
        return sectionMode;
    }
    if (totalBars <= 4) return 'chorus';
    if (totalBars <= 8) return barIdx < 4 ? 'verse' : 'chorus';
    if (totalBars <= 12) return barIdx < 4 ? 'verse' : (barIdx < 8 ? 'prechorus' : 'chorus');
    if (totalBars <= 16) {
        if (barIdx < 4) return 'intro';
        if (barIdx < 8) return 'verse';
        if (barIdx < 12) return 'prechorus';
        return 'chorus';
    }
    if (barIdx < 4) return 'intro';
    if (barIdx < 12) return 'verse';
    if (barIdx < 16) return 'prechorus';
    if (barIdx < 20) return 'chorus';
    return 'postchorus';
}

// 16-semiquaver Urban Rhythm Grammar (Modules 3 & 13)
function grid16ToSteps(bits) {
    const out = [];
    for (let i = 0; i < Math.min(16, bits.length); i++) {
        if (bits[i]) out.push(Number((i * 0.25).toFixed(4)));
    }
    return out;
}

export const URBAN_GRAMMAR_16 = {
    dembow_hook:          grid16ToSteps([1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0]),
    syncopated_anacrusis: grid16ToSteps([0,0,1,0, 1,0,0,1, 0,1,0,0, 1,0,0,0]),
    verse_chanteo:        grid16ToSteps([1,0,1,1, 0,1,0,1, 1,0,1,0, 1,0,0,0]),
    prechorus_space:      grid16ToSteps([1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0]),
    postchorus_hypnotic:  grid16ToSteps([1,0,1,0, 0,1,0,0, 1,0,1,0, 0,1,0,0]),
    staccato_silence:     grid16ToSteps([1,0,0,1, 0,0,1,0, 0,0,0,0, 1,0,1,0]),
    triplet_flow:         [0, 0.6667, 1.3333, 2.0, 2.3333, 2.6667, 3.25]
};

// Vibe-driven harmonic, rhythmic & expressive profiles (replaces Genre lock-in)
export const VIBE_PROFILES = {
    nostalgic: {
        bpm: 96,
        sound: 'guitar',
        swing: 0.08,
        register: [58, 72],
        velBase: 0.78,
        gateFactor: 0.90,
        use7ths: false,
        use9ths: false,
        progs4: [
            CIRCULAR_PROGRESSIONS.epic_reggaeton, // i - VI - III - VII
            [5, 3, 0, 4],
            CIRCULAR_PROGRESSIONS.hypnotic_loop,  // VI - VII - i - i
            [1, 4, 0, 5]
        ],
        rhythms: [
            [0, 0.75, 1.5, 2.5, 3.25],
            [0, 1, 2, 2.75, 3.5],
            [0, 0.5, 1.5, 2.5, 3]
        ]
    },
    dark: {
        bpm: 138,
        sound: 'bell',
        swing: 0.02,
        register: [55, 67],
        velBase: 0.80,
        gateFactor: 0.84,
        use7ths: false,
        use9ths: false,
        progs4: [
            CIRCULAR_PROGRESSIONS.dark_two_chord, // i - iv - i - iv
            CIRCULAR_PROGRESSIONS.andaluz,        // i - VII - VI - V
            [0, 5, 0, 6],
            [0, 1, 0, 4]
        ],
        rhythms: [
            [0, 0.75, 1.5, 2.75, 3.5],
            [0, 0.5, 1.5, 2.5, 3.25],
            [0, 1, 2, 3]
        ]
    },
    bouncy: {
        bpm: 108,
        sound: 'pluck',
        swing: 0.16,
        register: [59, 73],
        velBase: 0.82,
        gateFactor: 0.76,
        use7ths: false,
        use9ths: false,
        progs4: [
            CIRCULAR_PROGRESSIONS.epic_reggaeton,
            CIRCULAR_PROGRESSIONS.hypnotic_loop,
            [0, 3, 4, 3],
            [0, 4, 5, 3]
        ],
        rhythms: [
            [0, 0.75, 1.5, 2.25, 3],
            [0, 0.75, 1.5, 2.5, 3.25],
            [0.5, 1.5, 2.25, 3.5]
        ]
    },
    dreamy: {
        bpm: 118,
        sound: 'keys',
        swing: 0.14,
        register: [60, 76],
        velBase: 0.70,
        gateFactor: 0.96,
        use7ths: false,
        use9ths: false,
        progs4: [
            [1, 4, 0, 5],
            [3, 4, 2, 5],
            [0, 5, 3, 4],
            [3, 2, 1, 0]
        ],
        rhythms: [
            [0, 1.5, 2.5, 3.5],
            [0.5, 1.5, 2.75, 3.5],
            [0, 1, 2.5, 3.5]
        ]
    },
    aggressive: {
        bpm: 142,
        sound: 'strings',
        swing: 0.00,
        register: [56, 72],
        velBase: 0.88,
        gateFactor: 0.82,
        use7ths: false,
        use9ths: false,
        progs4: [
            [0, 3, 0, 4],
            [0, 1, 0, 1],
            [0, 6, 5, 4],
            [0, 3, 6, 2]
        ],
        rhythms: [
            [0, 0.5, 1.5, 2.5, 3.5],
            [0, 0.75, 1.5, 3],
            [0, 0.5, 1, 2, 2.75, 3.5]
        ]
    }
};

// FL Studio Urban Rhythm Presets (Re-rhythm existing melodies without losing pitch DNA)
export const RHYTHM_PRESETS = {
    fl_trap_hh_roll: {
        name: 'Trap Roll 1/16T',
        steps: [0, 0.5, 1.0, 1.3333, 1.6667, 2.0, 2.5, 3.0, 3.5],
        durs:  [0.36, 0.36, 0.25, 0.25, 0.25, 0.38, 0.36, 0.36, 0.32],
        vels:  [0.92, 0.72, 0.84, 0.68, 0.76, 0.88, 0.74, 0.86, 0.76],
        gate: 0.78,
        swing: 0.00
    },
    fl_drill_glide: {
        name: 'Drill Bounce',
        steps: [0, 0.75, 1.5, 2.25, 3.0, 3.5],
        durs:  [0.48, 0.48, 0.48, 0.44, 0.36, 0.32],
        vels:  [0.94, 0.78, 0.90, 0.76, 0.86, 0.70],
        gate: 0.74,
        swing: 0.00,
        octaveDropOnEnd: true
    },
    fl_reggaeton_332: {
        name: 'Reggaetón 3-3-2',
        steps: [0, 0.75, 1.5, 2.25, 3.0],
        durs:  [0.52, 0.52, 0.52, 0.48, 0.56],
        vels:  [0.90, 0.76, 0.86, 0.74, 0.88],
        gate: 0.78,
        swing: 0.08
    },
    fl_dembow_sync: {
        name: 'Dembow Sync',
        steps: [0, 0.5, 0.75, 1.75, 2.5, 3.25],
        durs:  [0.32, 0.18, 0.36, 0.34, 0.38, 0.30],
        vels:  [0.92, 0.64, 0.86, 0.82, 0.88, 0.76],
        gate: 0.64,
        swing: 0.06
    },
    fl_afro_swing: {
        name: 'Afro Swing',
        steps: [0, 0.75, 1.5, 2.5, 3.25, 3.75],
        durs:  [0.55, 0.48, 0.56, 0.44, 0.35, 0.20],
        vels:  [0.88, 0.72, 0.84, 0.76, 0.80, 0.66],
        gate: 0.82,
        swing: 0.16
    },
    fl_pluggnb_float: {
        name: 'Pluggnb Float',
        steps: [0, 1.25, 2.0, 2.75, 3.5],
        durs:  [0.95, 0.58, 0.62, 0.55, 0.42],
        vels:  [0.82, 0.68, 0.78, 0.70, 0.76],
        gate: 0.92,
        swing: 0.18
    },
    fl_lofi_chops: {
        name: 'Lo-Fi Chops',
        steps: [0, 0.75, 1.5, 2.25, 3.0, 3.5],
        durs:  [0.52, 0.48, 0.55, 0.42, 0.36, 0.32],
        vels:  [0.86, 0.62, 0.78, 0.58, 0.84, 0.66],
        gate: 0.80,
        swing: 0.22
    },
    fl_half_pulse: {
        name: 'Half-Time Pulse',
        steps: [0, 2.0, 3.25],
        durs:  [1.45, 0.95, 0.55],
        vels:  [0.88, 0.78, 0.68],
        gate: 0.90,
        swing: 0.04
    }
};

// Optional legacy swing/lookup map preserved only for backwards-compatible presets
export const GENRES = {
    rock:      { bpm: 128, sound: 'guitar',  swing: 0.00 },
    reggaeton: { bpm: 90,  sound: 'pluck',   swing: 0.08 },
    dembow:    { bpm: 108, sound: 'pluck',   swing: 0.06 },
    trap:      { bpm: 140, sound: 'bell',    swing: 0.00 },
    uk_drill:  { bpm: 142, sound: 'strings', swing: 0.04 },
    ny_drill:  { bpm: 146, sound: 'bell',    swing: 0.02 },
    pluggnb:   { bpm: 132, sound: 'keys',    swing: 0.18 },
    afrobeat:  { bpm: 105, sound: 'pluck',   swing: 0.16 },
    lofi:      { bpm: 84,  sound: 'keys',    swing: 0.24 },
    rnb:       { bpm: 88,  sound: 'keys',    swing: 0.18 },
    house:     { bpm: 124, sound: 'pluck',   swing: 0.12 },
    synthwave: { bpm: 104, sound: 'pad',     swing: 0.00 },
    pop:       { bpm: 120, sound: 'keys',    swing: 0.02 },
    blues:     { bpm: 96,  sound: 'guitar',  swing: 0.30 },
    jazz:      { bpm: 118, sound: 'keys',    swing: 0.28 },
    bolero:    { bpm: 80,  sound: 'guitar',  swing: 0.10 }
};

export const NEW_PRESETS = {
    dark_arp_trap: {
        name: '★ Dark Arp Trap',
        key: 'F', scale: 'phrygian', vibe: 'dark',
        sound: 'bell', bpm: 140, structure: 'A-A-B-C',
        tone: 52, humanize: 25, density: 70, space: 40,
        fxAction: { type: 'arp', mode: 'up-down', step: 0.5, octaves: 2, gate: 0.78 }
    },
    tainy_chop_reg: {
        name: '★ Reggaetón Chop',
        key: 'C', scale: 'minor', vibe: 'nostalgic',
        sound: 'pluck', bpm: 94, structure: 'A-B-A-C',
        tone: 60, humanize: 48, density: 62, space: 44,
        fxAction: { type: 'chop', step: 0.25, gate: 0.65 }
    },
    drill_triplet: {
        name: '★ Drill Triplets',
        key: 'D', scale: 'harmonic_minor', vibe: 'aggressive',
        sound: 'strings', bpm: 144, structure: 'A-B',
        tone: 44, humanize: 22, density: 68, space: 48,
        fxAction: { type: 'chop', step: 0.333, gate: 0.72 }
    },
    pluggnb_dream: {
        name: '★ Pluggnb Dream',
        key: 'G', scale: 'major', vibe: 'dreamy',
        sound: 'keys', bpm: 134, structure: 'A-B-A-C',
        tone: 68, humanize: 56, density: 58, space: 36,
        fxAction: { type: 'arp', mode: 'up', step: 0.5, octaves: 1, gate: 0.9 }
    },
    afro_pluck_arp: {
        name: '★ Afro Pluck Arp',
        key: 'A', scale: 'minor', vibe: 'bouncy',
        sound: 'pluck', bpm: 106, structure: 'CALL',
        tone: 76, humanize: 54, density: 66, space: 38,
        fxAction: { type: 'arp', mode: 'random', step: 0.5, octaves: 1, gate: 0.7 }
    },
    lofi_chops: {
        name: '★ Lo-Fi Midnight',
        key: 'E', scale: 'dorian', vibe: 'nostalgic',
        sound: 'keys', bpm: 82, structure: 'A-B',
        tone: 38, humanize: 72, density: 44, space: 56,
        fxAction: { type: 'chop', step: 0.5, gate: 0.85 }
    }
};

export const THEORETICAL_PRESETS = {
    arp_bach_alberti_cm: {
        name: '◈ Bach Alberti (Cm)',
        key: 'C', scale: 'harmonic_minor', vibe: 'nostalgic',
        sound: 'keys', bpm: 112, structure: 'A-B-A-C',
        tone: 68, humanize: 20, density: 75, space: 32,
        customChords: ['Cm', 'Ab', 'Fm', 'G7'],
        voicing: 'triad_inversion',
        fxAction: { type: 'arp', mode: 'alberti', step: 0.25, octaves: 1, gate: 0.85 }
    },
    arp_bill_evans_rootless_dm: {
        name: '◈ Bill Evans Rootless (Dm)',
        key: 'D', scale: 'dorian', vibe: 'dreamy',
        sound: 'keys', bpm: 118, structure: 'A-B',
        tone: 56, humanize: 64, density: 65, space: 42,
        customChords: ['Em7', 'A13', 'Dmaj9', 'Bm7'],
        voicing: 'drop2_9th',
        fxAction: { type: 'arp', mode: 'up-down', step: 0.5, octaves: 1, gate: 0.88 }
    },
    arp_phrygian_pedal_fsm: {
        name: '◈ Phrygian Pedal (F#m)',
        key: 'F#', scale: 'phrygian_dominant', vibe: 'aggressive',
        sound: 'pluck', bpm: 136, structure: 'A-A-B-C',
        tone: 64, humanize: 18, density: 82, space: 30,
        customChords: ['F#m', 'G', 'F#m', 'C#m'],
        voicing: 'open_5th',
        fxAction: { type: 'arp', mode: 'up', step: 0.25, octaves: 2, gate: 0.72 }
    },
    arp_polyrhythm_332_am: {
        name: '◈ Polyrhythm 3-3-2 (Am)',
        key: 'A', scale: 'minor', vibe: 'bouncy',
        sound: 'pluck', bpm: 108, structure: 'A-B-A-C',
        tone: 72, humanize: 44, density: 70, space: 38,
        customChords: ['Am7', 'G6', 'Fmaj7', 'E7sus4'],
        voicing: 'sus2_add9',
        fxAction: { type: 'arp', mode: 'up', step: 0.5, octaves: 1, gate: 0.76, polyrhythm332: true }
    },
    mel_dorian_call_response_em: {
        name: '◈ Dorian Call/Resp (Em)',
        key: 'E', scale: 'dorian', vibe: 'nostalgic',
        sound: 'keys', bpm: 92, structure: 'CALL',
        tone: 48, humanize: 52, density: 58, space: 52,
        customChords: ['Em7', 'A7', 'Bm7', 'Em7'],
        voicing: 'drop2_9th',
        contour: 'arch'
    },
    mel_lydian_float_gm: {
        name: '◈ Lydian Float (Gm)',
        key: 'G', scale: 'lydian', vibe: 'dreamy',
        sound: 'pad', bpm: 124, structure: 'A-B-A-C',
        tone: 70, humanize: 48, density: 54, space: 48,
        customChords: ['Gmaj7', 'A', 'Bm7', 'Gmaj7'],
        voicing: 'sus2_add9',
        contour: 'ascending_leap'
    },
    mel_melodic_minor_noir_gsh: {
        name: '◈ Noir Melodic Minor (G#m)',
        key: 'G#', scale: 'melodic_minor', vibe: 'dark',
        sound: 'strings', bpm: 138, structure: 'A-B',
        tone: 42, humanize: 28, density: 60, space: 46,
        customChords: ['G#m', 'E', 'C#m', 'D#7'],
        voicing: 'open_5th',
        contour: 'chromatic_neighbor'
    },
    mel_mixolydian_blues_turn_bb: {
        name: '◈ Mixolydian Blues (Bb)',
        key: 'A#', scale: 'mixolydian', vibe: 'bouncy',
        sound: 'guitar', bpm: 98, structure: 'A-B-A-C',
        tone: 66, humanize: 60, density: 64, space: 40,
        customChords: ['Bb7', 'Eb7', 'F7', 'Bb7'],
        voicing: 'triad_inversion',
        contour: 'blue_note_bend'
    }
};

export const PRESETS = {
    default:     { key: 'E', scale: 'minor',    vibe: 'nostalgic', sound: 'guitar',  bpm: 128, structure: 'A-B',     tone: 62, humanize: 35, density: 60, space: 45 },
    dark_drill:  { key: 'C', scale: 'minor',    vibe: 'dark',      sound: 'strings', bpm: 142, structure: 'A-B-A-C', tone: 46, humanize: 28, density: 55, space: 52 },
    tainy_vibe:  { key: 'A', scale: 'minor',    vibe: 'nostalgic', sound: 'pluck',   bpm: 90,  structure: 'A-B-A-C', tone: 58, humanize: 45, density: 58, space: 42 },
    metro_trap:  { key: 'F', scale: 'phrygian', vibe: 'dark',      sound: 'bell',    bpm: 140, structure: 'A-A-B-C', tone: 50, humanize: 30, density: 50, space: 55 },
    afro_bounce: { key: 'G', scale: 'major',    vibe: 'bouncy',    sound: 'pluck',   bpm: 105, structure: 'CALL',    tone: 74, humanize: 52, density: 68, space: 38 },
    lofi_tape:   { key: 'D', scale: 'dorian',   vibe: 'dreamy',    sound: 'keys',    bpm: 84,  structure: 'A-B',     tone: 40, humanize: 68, density: 46, space: 58 },
    ...NEW_PRESETS,
    ...THEORETICAL_PRESETS
};

let fallbackUid = 1;
const defaultIdGen = () => fallbackUid++;

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

export function getTotalBeats(chords, melody = null) {
    const chordBeats = Array.isArray(chords) && chords.length ? chords.length * 4 : 0;
    const melMax = Array.isArray(melody) && melody.length
        ? Math.ceil(Math.max(...melody.map(n => n.step + (n.dur || 0))) / 4) * 4
        : 0;
    return Math.max(TOTAL_BEATS, chordBeats, melMax);
}

export function getVibeSwing(vibe = 'nostalgic', legacyGenre = null) {
    if (legacyGenre && GENRES[legacyGenre]) return GENRES[legacyGenre].swing;
    return VIBE_PROFILES[vibe]?.swing ?? 0.06;
}

export function scalePCs(key, scale) {
    const r = Math.max(0, NOTES.indexOf(key));
    return (SCALES[scale] || SCALES.minor).map(i => (r + i) % 12);
}

// Pure Voicing Transformer: triad_inversion | drop2_9th | open_5th | sus2_add9
export function applyVoicing(midiNotes, voicing = null, key = null, scale = null) {
    if (!voicing || !Array.isArray(midiNotes) || midiNotes.length < 2) return midiNotes;
    const sorted = [...midiNotes].sort((a, b) => a - b);
    const snapFn = (m) => (key && scale ? snapMidiToScale(m, key, scale, MIN_MIDI, MAX_MIDI) : clamp(m, MIN_MIDI, MAX_MIDI));

    if (voicing === 'triad_inversion') {
        const inv = [...sorted.slice(1), sorted[0] + 12];
        return inv.map(snapFn);
    }
    if (voicing === 'drop2_9th') {
        const with9 = sorted.length >= 4 ? sorted : [...sorted, snapFn(sorted[0] + 14)];
        const idx2 = with9.length - 2;
        const dropped = with9.map((n, i) => (i === idx2 ? n - 12 : n)).sort((a, b) => a - b);
        return [...new Set(dropped.map(snapFn))];
    }
    if (voicing === 'open_5th') {
        const root = sorted[0];
        const fifth = sorted.find(n => (n - root) % 12 === 7) ?? snapFn(root + 7);
        return [root, fifth, clamp(root + 12, MIN_MIDI, MAX_MIDI)];
    }
    if (voicing === 'sus2_add9') {
        const root = sorted[0];
        const fifth = sorted.find(n => (n - root) % 12 === 7) ?? snapFn(root + 7);
        return [...new Set([root, snapFn(root + 2), fifth, clamp(snapFn(root + 14), MIN_MIDI, MAX_MIDI)])];
    }
    return sorted;
}

export function buildChord(degreeSpec, key, scale, vibeOrLegacy = 'nostalgic', voicing = null) {
    const r = Math.max(0, NOTES.indexOf(key));
    const ivs = SCALES[scale] || SCALES.minor;
    const len = ivs.length;

    const spec = (typeof degreeSpec === 'object' && degreeSpec !== null)
        ? degreeSpec
        : { deg: degreeSpec, quality: null };

    const deg = ((spec.deg % len) + len) % len;
    const noteAt = (off) => {
        const idx = deg + off;
        const oct = Math.floor(idx / len);
        return 48 + r + ivs[idx % len] + oct * 12;
    };

    const n1 = noteAt(0);
    const rootName = NOTES[n1 % 12];
    const profile = VIBE_PROFILES[vibeOrLegacy] || VIBE_PROFILES.nostalgic;

    // Support explicit harmonic alterations (borrowed chords, secondary dominants, cadential V7)
    if (spec.quality && !voicing) {
        let rawNotes;
        let labelSuffix = '';
        let romanSuffix = '';
        let isMaj = false;
        if (spec.quality === '7') {
            rawNotes = [n1, n1 + 4, n1 + 7, n1 + 10];
            labelSuffix = '7';
            romanSuffix = '7';
            isMaj = true;
        } else if (spec.quality === 'maj7') {
            rawNotes = [n1, n1 + 4, n1 + 7, n1 + 11];
            labelSuffix = 'maj7';
            romanSuffix = 'maj7';
            isMaj = true;
        } else if (spec.quality === 'min') {
            rawNotes = [n1, n1 + 3, n1 + 7, ...(profile.use7ths ? [n1 + 10] : [])];
            labelSuffix = profile.use7ths ? 'm7' : 'm';
            romanSuffix = profile.use7ths ? '7' : '';
            isMaj = false;
        } else if (spec.quality === 'sus4') {
            rawNotes = [n1, n1 + 5, n1 + 7, n1 + 10];
            labelSuffix = '7sus4';
            romanSuffix = 'sus4';
            isMaj = false;
        } else {
            rawNotes = [n1, n1 + 4, n1 + 7];
            isMaj = true;
        }
        const midiNotes = rawNotes.map(n => clamp(n, MIN_MIDI, MAX_MIDI));
        return {
            label: `${rootName}${labelSuffix}`,
            roman: (isMaj ? ROMANS_MAJ[deg % 7] : ROMANS_MIN[deg % 7]) + romanSuffix,
            rootMidi: n1 - 12,
            midiNotes,
            strumOffsets: midiNotes.map(() => 0)
        };
    }

    const n2 = noteAt(2);
    const n3 = noteAt(4);
    const third = ((n2 - n1) % 12 + 12) % 12;
    const isMinor = third === 3;

    let rawNotes = [n1, n2, n3];
    let ext = '';
    if (profile.use7ths) {
        rawNotes.push(noteAt(6));
        ext = '7';
    }
    if (profile.use9ths && !voicing) {
        rawNotes.push(noteAt(1) + 12);
        ext = isMinor ? '9' : 'maj9';
    }

    const midiNotes = applyVoicing(rawNotes, voicing, key, scale).map(n => clamp(n, MIN_MIDI, MAX_MIDI));
    const qual = isMinor ? 'm' : (third === 4 ? '' : 'dim');
    const roman = (isMinor ? ROMANS_MIN[deg % 7] : ROMANS_MAJ[deg % 7]) + (ext === 'maj9' ? '9' : ext);

    return {
        label: `${rootName}${qual}${ext === 'maj9' && !isMinor ? 'maj9' : ext}`,
        roman,
        rootMidi: n1 - 12,
        midiNotes,
        strumOffsets: midiNotes.map(() => 0)
    };
}

export function parseChordString(str, voicing = null, key = null, scale = null) {
    const cleanRaw = String(str || '').trim();
    if (!cleanRaw) return null;

    // Support both English letters (C, D, E, F, G, A, B) and Spanish solfège (Do, Re, Mi, Fa, Sol, La, Si)
    const SOLFEGE_MAP = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' };
    let normalized = cleanRaw;
    const solMatch = cleanRaw.match(/^(sol|do|re|mi|fa|la|si)([#b]?)(.*)$/i);
    if (solMatch) {
        normalized = SOLFEGE_MAP[solMatch[1].toLowerCase()] + (solMatch[2] || '') + (solMatch[3] || '');
    }

    const m = normalized.match(/^([A-Ga-g][#b]?)(7sus4|maj9|maj7|m9|m7|m6|min|dim|aug|sus4|sus2|add9|add2|13|9|7|6|5|m)?$/i);
    if (!m) return null;
    let root = m[1][0].toUpperCase() + (m[1][1] || '');
    if (FLAT_MAP[root]) root = FLAT_MAP[root];
    const rIdx = NOTES.indexOf(root);
    if (rIdx === -1) return null;

    let q = (m[2] || '').toLowerCase();
    const hadExplicitQuality = Boolean(m[2]);
    let autoRoman = 'USR';

    // When key & scale are supplied, compute scale degree and auto-detect diatonic triad quality if omitted
    if (key && scale) {
        const keyPc = NOTES.indexOf(FLAT_MAP[key] || key);
        const ivs = SCALES[scale] || SCALES.minor;
        if (keyPc !== -1 && ivs.length >= 5) {
            const relPc = ((rIdx - keyPc) % 12 + 12) % 12;
            const deg = ivs.indexOf(relPc);
            if (deg !== -1) {
                const len = ivs.length;
                const thirdInterval = ((ivs[(deg + 2) % len] + (deg + 2 >= len ? 12 : 0)) - ivs[deg] + 12) % 12;
                const fifthInterval = ((ivs[(deg + 4) % len] + (deg + 4 >= len ? 12 : 0)) - ivs[deg] + 12) % 12;
                const isDiatonicMinor = thirdInterval === 3 && fifthInterval !== 6;
                const isDiatonicDim = thirdInterval === 3 && fifthInterval === 6;

                if (!hadExplicitQuality) {
                    if (isDiatonicDim) q = 'dim';
                    else if (isDiatonicMinor) q = 'm';
                    else q = '';
                }

                const isMinFinal = q === 'm' || q === 'min' || q === 'm7' || q === 'm9' || q === 'm6' || q === 'dim';
                const baseRoman = isMinFinal ? ROMANS_MIN[deg % 7] : ROMANS_MAJ[deg % 7];
                const degSuffix = q === 'dim' ? '°'
                    : q === 'aug' ? '+'
                    : (q === '7' || q === 'm7' || q === 'maj7' || q === 'm9' || q === 'maj9' || q === '9' || q === '13' || q === '7sus4')
                        ? (q.startsWith('maj') ? q : q.replace(/^m/, ''))
                        : (q === 'sus4' || q === 'sus2' || q === '6' || q === 'm6')
                            ? q.replace(/^m/, '')
                            : '';
                autoRoman = `${baseRoman}${degSuffix}`;
            }
        }
    }

    const n1 = 48 + rIdx;
    let rawNotes;
    if (q === '7sus4') rawNotes = [n1, n1 + 5, n1 + 7, n1 + 10];
    else if (q === 'sus4') rawNotes = [n1, n1 + 5, n1 + 7];
    else if (q === 'sus2') rawNotes = [n1, n1 + 2, n1 + 7];
    else if (q === '5') rawNotes = [n1, n1 + 7, n1 + 12];
    else if (q === 'dim') rawNotes = [n1, n1 + 3, n1 + 6];
    else if (q === 'aug') rawNotes = [n1, n1 + 4, n1 + 8];
    else {
        const isMin = q === 'm' || q === 'min' || q === 'm7' || q === 'm9' || q === 'm6';
        rawNotes = [n1, n1 + (isMin ? 3 : 4), n1 + 7];
        if (q === '6' || q === 'm6') rawNotes.push(n1 + 9);
        if (q.includes('7') || q.includes('9') || q === '13') {
            rawNotes.push(n1 + (q.startsWith('maj') ? 11 : 10));
        }
        if (q.includes('9') || q === 'add9') rawNotes.push(n1 + 14);
        if (q === 'add2') rawNotes.push(n1 + 2);
        if (q === '13') rawNotes.push(n1 + 21);
    }

    const finalLabel = hadExplicitQuality
        ? `${root}${m[2]}`
        : `${root}${q}`;

    const midiNotes = applyVoicing(rawNotes, voicing, key, scale).map(n => clamp(n, MIN_MIDI, MAX_MIDI));
    return {
        label: finalLabel,
        roman: autoRoman,
        rootMidi: n1 - 12,
        midiNotes,
        strumOffsets: midiNotes.map(() => 0)
    };
}

// ================================================================
// HARMONIC ANALYSIS & LOCAL MODULATION HELPERS (Music Theory Core)
// ================================================================
function buildStrictScalePool(key, scale, regMin = MIN_MIDI, regMax = MAX_MIDI) {
    const pcs = new Set(scalePCs(key, scale));
    const pool = [];
    for (let m = regMin; m <= regMax; m++) {
        if (pcs.has(((m % 12) + 12) % 12)) pool.push(m);
    }
    if (!pool.length) {
        for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
            if (pcs.has(((m % 12) + 12) % 12)) pool.push(m);
        }
    }
    return pool;
}

export function snapMidiToScale(midi, key, scale, regMin = MIN_MIDI, regMax = MAX_MIDI) {
    const pool = buildStrictScalePool(key, scale, regMin, regMax);
    if (!pool.length) return clamp(midi, MIN_MIDI, MAX_MIDI);
    return pool.reduce((best, m) => Math.abs(m - midi) < Math.abs(best - midi) ? m : best, pool[0]);
}

export function enforceScaleOnMelody(melody, key, scale) {
    const pcs = new Set(scalePCs(key, scale));
    const fullPool = buildStrictScalePool(key, scale, MIN_MIDI, MAX_MIDI);
    if (!fullPool.length) return melody || [];
    return (melody || []).map(n => {
        const pc = ((n.midi % 12) + 12) % 12;
        if (pcs.has(pc)) return n;
        const snapped = fullPool.reduce((best, m) => Math.abs(m - n.midi) < Math.abs(best - n.midi) ? m : best, fullPool[0]);
        return { ...n, midi: snapped };
    });
}

function analyzeBarHarmony(chord, nextChord, homePCs, regMin, regMax) {
    const homeSet = new Set(homePCs);
    const chordPCs = [...new Set((chord?.midiNotes || []).map(m => ((m % 12) + 12) % 12))];
    const rootPC = chord?.rootMidi !== undefined
        ? ((chord.rootMidi % 12) + 12) % 12
        : (chordPCs[0] ?? homePCs[0]);

    // Identify guide & color chord tones: 3rd, 5th, 7th, 9th, root
    const hasMin3 = chordPCs.includes((rootPC + 3) % 12);
    const hasMaj3 = chordPCs.includes((rootPC + 4) % 12);
    const thirdPC = hasMin3 ? (rootPC + 3) % 12 : (hasMaj3 ? (rootPC + 4) % 12 : null);

    // Strictly anchor all generated melody pitches within the selected Scale (homePCs)
    const scalePool = [];
    for (let m = regMin; m <= regMax; m++) {
        if (homeSet.has(m % 12)) scalePool.push(m);
    }
    if (!scalePool.length) {
        for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
            if (homeSet.has(m % 12)) scalePool.push(m);
        }
    }

    const chordPool = scalePool.filter(m => chordPCs.includes(m % 12));
    // Warmth & color pool prioritizes 3rds, 7ths, 9ths over bare root repetition
    const colorPool = chordPool.filter(m => {
        const pc = m % 12;
        return pc === thirdPC || (pc !== rootPC);
    });
    const nextPCs = [...new Set((nextChord?.midiNotes || []).map(m => ((m % 12) + 12) % 12))];
    const nextPool = scalePool.filter(m => nextPCs.includes(m % 12));

    return {
        rootPC,
        thirdPC,
        chordPCs,
        localPCs: homePCs,
        scalePool,
        chordPool: chordPool.length ? chordPool : scalePool,
        colorPool: colorPool.length ? colorPool : (chordPool.length ? chordPool : scalePool),
        nextPool: nextPool.length ? nextPool : scalePool
    };
}

function closestInPool(pool, targetMidi, maxJump = 99) {
    if (!pool.length) return clamp(targetMidi, MIN_MIDI, MAX_MIDI);
    const bounded = pool.filter(m => Math.abs(m - targetMidi) <= maxJump);
    const src = bounded.length ? bounded : pool;
    return src.reduce((best, m) => Math.abs(m - targetMidi) < Math.abs(best - targetMidi) ? m : best, src[0]);
}

function stepInPool(pool, fromMidi, dir = 1, steps = 1) {
    if (!pool.length) return clamp(fromMidi, MIN_MIDI, MAX_MIDI);
    const idx = pool.reduce((best, m, i) => Math.abs(m - fromMidi) < Math.abs(pool[best] - fromMidi) ? i : best, 0);
    return pool[clamp(idx + dir * steps, 0, pool.length - 1)];
}

// ================================================================
// CONTOUR GENERATOR (Supports arbitrary bar counts > 10)
// ================================================================
export function generateContourMelody(chords, params, createId = defaultIdGen) {
    const profile = VIBE_PROFILES[params.vibe] || VIBE_PROFILES.nostalgic;
    const [regMin, regMax] = profile.register;
    const homePCs = scalePCs(params.key, params.scale);
    const rhythm = profile.rhythms[0] || [0, 0.75, 1.5, 2.5, 3.25];
    const contour = params.contour || 'arch';
    const rootPc = Math.max(0, NOTES.indexOf(params.key));
    const bluePc = (rootPc + 6) % 12;
    const totalBars = Math.max(1, chords.length);
    const out = [];
    let prevMidi = null;

    chords.forEach((ch, barIdx) => {
        const nextCh = chords[(barIdx + 1) % totalBars];
        const harm = analyzeBarHarmony(ch, nextCh, homePCs, regMin, regMax);
        const phraseProgress = (barIdx % 4) / 3;

        rhythm.forEach((rs, idx) => {
            const nxt = rhythm[idx + 1] !== undefined ? rhythm[idx + 1] : 4;
            const gap = nxt - rs;
            const baseDur = clamp(gap * 0.88, 0.22, 1.6);
            const prog = (barIdx * rhythm.length + idx) / Math.max(1, totalBars * rhythm.length - 1);
            const isFinalNote = barIdx === totalBars - 1 && idx === rhythm.length - 1;

            let midi;
            if (isFinalNote) {
                const tonicPool = harm.chordPool.filter(m => m % 12 === harm.rootPC || m % 12 === harm.thirdPC);
                midi = closestInPool(tonicPool.length ? tonicPool : harm.chordPool, prevMidi ?? 64);
            } else if (contour === 'arch') {
                const localWave = Math.sin(((barIdx % 4) * rhythm.length + idx) / Math.max(1, 4 * rhythm.length - 1) * Math.PI);
                const macroBias = Math.sin(prog * Math.PI) * 0.2;
                const pos = clamp(localWave * 0.8 + macroBias, 0, 1);
                const pool = idx % 2 === 0 ? harm.chordPool : harm.scalePool;
                const rawTarget = pool[clamp(Math.floor(pos * (pool.length - 1)), 0, pool.length - 1)];
                midi = prevMidi ? closestInPool(pool, rawTarget, 7) : rawTarget;
            } else if (contour === 'ascending_leap') {
                const pos = clamp((phraseProgress + idx / Math.max(1, rhythm.length) * 0.35) % 1, 0, 1);
                const pool = idx === 0 ? harm.colorPool : harm.scalePool;
                const baseIdx = clamp(Math.floor(pos * (pool.length - 1)), 0, pool.length - 1);
                const target = idx % 2 === 1 ? pool[clamp(baseIdx + 2, 0, pool.length - 1)] : pool[baseIdx];
                midi = prevMidi ? closestInPool(pool, target, 7) : target;
            } else if (contour === 'chromatic_neighbor') {
                const anchor = prevMidi
                    ? closestInPool(harm.chordPool, prevMidi, 5)
                    : harm.chordPool[Math.floor(harm.chordPool.length / 2)];
                midi = idx % 3 === 1 ? stepInPool(harm.scalePool, anchor, -1, 1) : anchor;
            } else if (contour === 'blue_note_bend') {
                if (idx === 2 && barIdx % 2 === 1) {
                    const blueMidi = harm.scalePool.find(m => m % 12 === bluePc)
                        ?? stepInPool(harm.scalePool, harm.chordPool[0] || 60, 1, 2);
                    midi = clamp(blueMidi, MIN_MIDI, MAX_MIDI);
                } else {
                    const anchor = harm.chordPool[(barIdx + idx) % harm.chordPool.length];
                    midi = prevMidi ? closestInPool(harm.chordPool, (prevMidi + anchor) / 2, 5) : anchor;
                }
            } else {
                midi = closestInPool(harm.chordPool, prevMidi ?? 64, 5);
            }

            prevMidi = midi;
            const baseVel = idx === 0 ? 0.86 : 0.74;
            const tier = idx === 0 ? 0 : clamp(0.18 + (idx / rhythm.length) * 0.48, 0.18, 0.62);
            out.push({
                id: createId(),
                step: barIdx * 4 + rs,
                relStep: rs,
                midi: clamp(midi, MIN_MIDI, MAX_MIDI),
                dur: baseDur,
                baseDur,
                velocity: baseVel,
                baseVel,
                offset: 0,
                jitTime: (Math.random() - 0.5) * 1.4,
                jitVel: (Math.random() - 0.5) * 1.4,
                densityTier: Number(tier.toFixed(2))
            });
        });
    });

    return enforceScaleOnMelody(out, params.key, params.scale);
}

// ================================================================
// BAR-LEVEL VOICE-LED HARMONIC MELODY BUILDER
// ================================================================
export function makeBarNotes(chord, rhythm, barIdx, template, params, createId = defaultIdGen, ctx = {}) {
    const profile = VIBE_PROFILES[params.vibe] || VIBE_PROFILES.nostalgic;
    const secName = ctx.section || resolveSectionForBar(barIdx, ctx.totalBars || 4, params.sectionMode);
    const sec = SECTION_PROFILES[secName] || SECTION_PROFILES.chorus;

    // Cantable urban range constraint: Fifth (7 st) up to Octave (12 st), shifted by section contrast
    const baseMid = Math.round((profile.register[0] + profile.register[1]) / 2) + (sec.registerOffset || 0);
    const halfSpan = Math.max(3, Math.floor((sec.spanLimit || 10) / 2));
    const regMin = clamp(baseMid - halfSpan, MIN_MIDI, MAX_MIDI - 7);
    const regMax = clamp(regMin + (sec.spanLimit || 10), regMin + 7, MAX_MIDI);

    const homePCs = scalePCs(params.key, params.scale);
    const totalBars = ctx.totalBars || 4;
    const nextChord = ctx.nextChord || chord;
    const harm = analyzeBarHarmony(chord, nextChord, homePCs, regMin, regMax);
    const out = [];

    // Locate any natural minor-2nd semitone pair already inside the active scale (e.g. b2<->1 in Phrygian, b6<->5 in Minor)
    const minor2ndTarget = harm.scalePool.find(m => harm.scalePool.includes(m + 1));

    const isCadenceBar = ((barIdx + 1) % 4 === 0) || barIdx === totalBars - 1;
    const isFinalBar = barIdx === totalBars - 1;

    // Template motif transposition / harmonic adaptation (preserves motif rhythm & cantable shape)
    if (template && template.length) {
        let prev = ctx.prevMidi ?? null;

        template.forEach((t, idx) => {
            const isLastInBar = idx === template.length - 1;
            const isAnchor = (t.densityTier ?? 0) < 0.25 || t.relStep === 0 || Math.abs(t.relStep - 2) < 0.26;
            const intervalFromPrev = clamp(t._interval ?? 0, -7, 7);

            let targetMidi = prev !== null ? prev + intervalFromPrev : t.midi;
            if (isFinalBar && isLastInBar) {
                const cadenceTones = harm.chordPool.filter(m => m % 12 === harm.rootPC || m % 12 === harm.thirdPC);
                targetMidi = closestInPool(cadenceTones.length ? cadenceTones : harm.chordPool, targetMidi, 5);
            } else if (isAnchor) {
                targetMidi = closestInPool(harm.colorPool, targetMidi, 5);
            } else {
                targetMidi = closestInPool(harm.scalePool, targetMidi, 4);
            }

            prev = targetMidi;

            const baseDur = Number((clamp((t.baseDur ?? t.dur) * (sec.sustainMul || 1), 0.16, 1.85)).toFixed(4));
            const baseVel = t.baseVel ?? t.velocity;
            out.push({
                id: createId(),
                step: barIdx * 4 + t.relStep,
                relStep: t.relStep,
                midi: clamp(targetMidi, regMin, regMax),
                dur: baseDur,
                baseDur,
                velocity: baseVel,
                baseVel,
                offset: 0,
                jitTime: t.jitTime ?? ((Math.random() - 0.5) * 1.6),
                jitVel: t.jitVel ?? ((Math.random() - 0.5) * 1.6),
                densityTier: t.densityTier ?? 0,
                section: secName,
                _interval: idx === 0 ? 0 : (targetMidi - (out[out.length - 1]?.midi ?? targetMidi))
            });
        });
        return out;
    }

    // Fresh bar composition with Guía Maestra rules:
    // Cantable 5th-to-Octave span, monotone flow on verses, ascending pre-chorus, minor-2nd tension on weak beats
    let prev = ctx.prevMidi !== null && ctx.prevMidi !== undefined
        ? closestInPool(harm.colorPool, ctx.prevMidi, 7)
        : harm.colorPool[Math.floor(Math.random() * harm.colorPool.length)];
    let prevInterval = 0;
    const velBase = profile.velBase;
    const gateFactor = profile.gateFactor;
    const sectionBias = ctx.sectionBias || 0;
    const barDir = Math.random() < 0.5 ? 1 : -1;

    rhythm.forEach((rs, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === rhythm.length - 1;
        const isStrongBeat = Math.abs(rs % 1) < 0.01 || Math.abs(rs - 1.5) < 0.02;
        const isOn16thGrid = Math.abs(rs * 4 - Math.round(rs * 4)) < 0.01;
        const nxt = rhythm[idx + 1] !== undefined ? rhythm[idx + 1] : 4;
        const gap = nxt - rs;

        let midi;
        if (isFirst) {
            const desired = (ctx.prevMidi !== null && ctx.prevMidi !== undefined)
                ? ctx.prevMidi + sectionBias
                : harm.colorPool[Math.floor(Math.random() * harm.colorPool.length)];
            midi = closestInPool(harm.colorPool, desired, 6);
        } else if (isFinalBar && isLast) {
            const pedalOrTonic = harm.chordPool.filter(m => m % 12 === harm.rootPC || m % 12 === harm.thirdPC);
            const pool = pedalOrTonic.length ? pedalOrTonic : harm.chordPool;
            midi = (params.vibe === 'dark' || params.vibe === 'aggressive')
                ? pool[0]
                : closestInPool(pool, prev, 4);
        } else if (isCadenceBar && isLast && rs >= 2.75) {
            if (sec.ascendingBias) {
                midi = harm.scalePool[Math.max(0, harm.scalePool.length - 1)];
            } else {
                const nextAnchor = closestInPool(harm.nextPool, prev, 4);
                const stepDir = nextAnchor > prev ? 1 : (nextAnchor < prev ? -1 : 0);
                midi = stepDir !== 0 ? stepInPool(harm.scalePool, nextAnchor, -stepDir, 1) : nextAnchor;
            }
        } else if (Math.abs(prevInterval) >= 5) {
            const fillDir = prevInterval > 0 ? -1 : 1;
            midi = stepInPool(harm.scalePool, prev, fillDir, 1);
        } else if (Math.random() < (sec.monotoneBias || 0) * 0.65 && !isLast) {
            midi = closestInPool(harm.scalePool, prev, 0);
        } else if (sec.ascendingBias) {
            midi = stepInPool(harm.scalePool, prev, 1, 1);
        } else if (isStrongBeat) {
            const phraseDir = ((barIdx % 2 === 0 ? barDir : -barDir)) * (Math.random() < 0.72 ? 1 : -1);
            const candidates = harm.chordPool.filter(m => Math.abs(m - prev) <= 7);
            const pool = candidates.length ? candidates : harm.chordPool;
            const directional = pool.filter(m => (m - prev) * phraseDir > 0);
            midi = directional.length
                ? closestInPool(directional, prev + phraseDir * 3, 5)
                : pool[Math.floor(Math.random() * pool.length)];
        } else {
            const roll = Math.random();
            const urbanMood = params.vibe === 'dark' || params.vibe === 'aggressive' || params.vibe === 'nostalgic';
            if (isLast && rs >= 3.0 && roll < 0.35) {
                midi = closestInPool(harm.nextPool, prev, 3);
            } else if (urbanMood && minor2ndTarget !== undefined && roll < 0.56) {
                midi = Math.abs(prev - minor2ndTarget) <= 5
                    ? (prev === minor2ndTarget ? minor2ndTarget + 1 : minor2ndTarget)
                    : stepInPool(harm.scalePool, prev, -1, 1);
            } else if (roll < 0.82) {
                const archDir = (barIdx % 4 < 2 ? barDir : -barDir);
                midi = stepInPool(harm.scalePool, prev, archDir, 1);
            } else {
                midi = closestInPool(harm.chordPool, prev, 4);
            }
        }

        midi = clamp(midi, regMin, regMax);
        prevInterval = midi - prev;
        prev = midi;

        const baseDur = Number(clamp(gap * gateFactor * (sec.sustainMul || 1), 0.18, 1.85).toFixed(4));
        const metricBoost = isFirst ? 0.09 : (isStrongBeat ? 0.02 : -0.06);
        const baseVel = clamp(velBase + metricBoost, 0.35, 0.96);
        const tier = isFirst ? 0 : (isStrongBeat ? clamp(0.16 + idx * 0.08, 0.16, 0.42) : clamp(0.32 + idx * 0.08, 0.32, 0.62));
        const isDownbeat = Math.abs(rs % 1) < 0.01;

        out.push({
            id: createId(),
            step: barIdx * 4 + rs,
            relStep: rs,
            midi,
            dur: baseDur,
            baseDur,
            velocity: baseVel,
            baseVel,
            offset: 0,
            jitTime: isDownbeat ? 0 : (Math.random() - 0.5) * 0.5,
            jitVel: (Math.random() - 0.5) * 1.4,
            densityTier: Number(tier.toFixed(2)),
            section: secName,
            _interval: idx === 0 ? 0 : prevInterval
        });

        // Only insert 16th-aligned passing ornaments when source onset is strictly on the 16th grid
        if (isOn16thGrid && gap >= 1.0 && !isFinalBar && secName !== 'prechorus') {
            const subOffset = gap >= 1.5 ? 0.5 : 0.25;
            const ornRel = Number((Math.round((rs + subOffset) * 4) / 4).toFixed(4));
            if (ornRel < 3.76 && !rhythm.some(r => Math.abs(r - ornRel) < 0.05)) {
                const nextAnchor = closestInPool(harm.chordPool, prev, 4);
                const dir = nextAnchor >= prev ? 1 : -1;
                const ornMidi = stepInPool(harm.scalePool, prev, dir, 1);
                const ornDur = clamp((gap - subOffset) * 0.72, 0.16, 0.45);
                const ornVel = clamp(baseVel - 0.14, 0.30, 0.85);
                out.push({
                    id: createId(),
                    step: barIdx * 4 + ornRel,
                    relStep: ornRel,
                    midi: clamp(ornMidi, regMin, regMax),
                    dur: ornDur,
                    baseDur: ornDur,
                    velocity: ornVel,
                    baseVel: ornVel,
                    offset: 0,
                    jitTime: (Math.random() - 0.5) * 0.5,
                    jitVel: (Math.random() - 0.5) * 1.4,
                    densityTier: Number((0.64 + (idx % 3) * 0.12).toFixed(2)),
                    section: secName,
                    _interval: ornMidi - prev
                });
                prev = ornMidi;
            }
        }
    });

    return out.sort((a, b) => a.step - b.step);
}

// ================================================================
// RANDOM COHERENT URBAN RHYTHM (Beat-Locked 16th / Triplet Grammar)
// ================================================================
export function generateRandomUrbanRhythm({ density = 60, space = 45, vibe = 'nostalgic', section = null } = {}) {
    const sec = section ? SECTION_PROFILES[section] : null;
    const d = clamp(density * (sec?.densityMul ?? 1), 0, 100) / 100;
    const s = clamp(space + (sec?.cadenceBreath ? 10 : 0), 0, 100) / 100;

    let steps = [];
    if (section === 'prechorus') {
        steps = Math.random() < 0.5 ? [...URBAN_GRAMMAR_16.prechorus_space] : [0, 1.5, 3.0];
    } else if (section === 'postchorus') {
        steps = Math.random() < 0.5 ? [...URBAN_GRAMMAR_16.postchorus_hypnotic] : [0, 0.75, 2.0, 2.75];
    } else {
        // Synthesize fresh beat-aligned random groove across beats 0, 1, 2, 3
        const cells = d > 0.65
            ? [[0], [0, 0.5], [0, 0.75], [0.5, 0.75], [0, 0.5, 0.75], [0.25, 0.75]]
            : [[0], [0, 0.5], [0, 0.75], [0.5], [0.75]];
        const tripletBeat = (vibe === 'dark' || vibe === 'aggressive' || d > 0.6) && Math.random() < 0.28
            ? (Math.random() < 0.5 ? 1 : 2)
            : -1;

        for (let beat = 0; beat < 4; beat++) {
            if (beat === tripletBeat) {
                steps.push(beat, Number((beat + 0.3333).toFixed(4)), Number((beat + 0.6667).toFixed(4)));
                continue;
            }
            if (beat === 0 && Math.random() < 0.85) {
                // Anchor most phrases clearly on beat 1 or syncopated pickup
                const c0 = Math.random() < 0.22 ? [0.5] : cells[Math.floor(Math.random() * Math.min(3, cells.length))];
                c0.forEach(off => steps.push(Number((beat + off).toFixed(4))));
                continue;
            }
            if (beat === 3 && s > 0.55) continue; // Space leaves breath before bar turnaround
            if (Math.random() < 0.18 + s * 0.42) continue; // Strategic beat rest
            const c = cells[Math.floor(Math.random() * cells.length)];
            c.forEach(off => steps.push(Number((beat + off).toFixed(4))));
        }
        // Blend classic dembow/anacrusis grammar 25% of the time for iconic bounce
        if (Math.random() < 0.25) {
            const basePool = [
                URBAN_GRAMMAR_16.dembow_hook,
                URBAN_GRAMMAR_16.syncopated_anacrusis,
                URBAN_GRAMMAR_16.staccato_silence
            ];
            steps = [...basePool[Math.floor(Math.random() * basePool.length)]];
        }
    }

    const maxBeat = s > 0.75 ? 2.76 : (s > 0.52 ? 3.5 : 3.76);
    steps = [...new Set(steps.filter(st => st >= 0 && st <= maxBeat))].sort((a, b) => a - b);
    if (!steps.length) steps = [0, 1.5];

    const minTarget = Math.max(2, Math.round(2 + d * 4));
    while (steps.length > minTarget + 2) {
        const removeIdx = 1 + Math.floor(Math.random() * (steps.length - 1));
        steps.splice(removeIdx, 1);
    }

    const sustainMul = sec?.sustainMul ?? 1;
    const gate = clamp((vibe === 'dreamy' ? 0.90 : (vibe === 'bouncy' ? 0.74 : 0.80)) * sustainMul, 0.5, 0.96);
    const durs = steps.map((st, idx) => {
        const nxt = steps[idx + 1] !== undefined ? steps[idx + 1] : 4.0;
        return Number(clamp((nxt - st) * gate, 0.14, 1.65).toFixed(4));
    });
    const vels = steps.map((st, idx) => {
        const isDown = Math.abs(st % 1) < 0.01;
        return Number(clamp((idx === 0 ? 0.90 : (isDown ? 0.82 : 0.70)) + (Math.random() - 0.5) * 0.08, 0.45, 0.96).toFixed(3));
    });

    return { steps, durs, vels, gate };
}

function rerhythmBarNotes(barPitches, chords, barIdx, rhythmSpec, params, createId) {
    const profile = VIBE_PROFILES[params.vibe] || VIBE_PROFILES.nostalgic;
    const [regMin, regMax] = profile.register;
    const homePCs = scalePCs(params.key, params.scale);
    const chord = chords[barIdx] || chords[0];
    const nextChord = chords[(barIdx + 1) % chords.length] || chord;
    const harm = analyzeBarHarmony(chord, nextChord, homePCs, regMin, regMax);

    const steps = rhythmSpec.steps || [0, 0.75, 1.5, 2.5, 3.25];
    const durs = rhythmSpec.durs || [];
    const vels = rhythmSpec.vels || [];
    const swingAmt = (rhythmSpec.swing ?? profile.swing ?? 0.06) * (clamp(params.humanize ?? 35, 0, 100) / 100);
    const hum = clamp(params.humanize ?? 35, 0, 100) / 100;
    const spc = clamp(params.space ?? 45, 0, 100) / 100;
    const durScale = 1.06 - spc * 0.52;

    const pitchSource = barPitches.length
        ? barPitches
        : [harm.colorPool[0] || 64, harm.chordPool[Math.min(1, harm.chordPool.length - 1)] || 67];

    return steps.map((rs, idx) => {
        const nxt = steps[idx + 1] !== undefined ? steps[idx + 1] : 4.0;
        const rawDur = durs[idx] !== undefined ? durs[idx] : clamp((nxt - rs) * (rhythmSpec.gate || 0.78), 0.14, 1.4);
        const baseDur = Number(Math.max(0.10, rawDur).toFixed(4));
        const dur = Number(Math.max(0.10, baseDur * durScale).toFixed(4));

        let midi = closestInPool(harm.scalePool, pitchSource[idx % pitchSource.length]);
        if (rhythmSpec.octaveDropOnEnd && idx === steps.length - 1) {
            midi = midi >= 60 ? midi - 12 : midi;
        } else if (idx > 0 && idx % pitchSource.length !== idx && harm.scalePool.length) {
            midi = idx % 2 === 1
                ? closestInPool(harm.chordPool, midi, 4)
                : stepInPool(harm.scalePool, midi, idx % 4 === 0 ? 1 : -1, 1);
        }

        const baseVel = vels[idx] !== undefined ? vels[idx] : (idx === 0 ? 0.90 : 0.76);
        const isDown = Math.abs(rs % 1) < 0.01;
        const jitTime = isDown ? 0 : (Math.random() - 0.5) * 0.5;
        const jitVel = (Math.random() - 0.5) * 1.1;

        return {
            id: createId(),
            step: Number((barIdx * 4 + rs).toFixed(4)),
            relStep: rs,
            midi: clamp(midi, MIN_MIDI, MAX_MIDI),
            dur,
            baseDur,
            velocity: Number(clamp(baseVel + jitVel * 0.18 * hum, 0.25, 1).toFixed(3)),
            baseVel,
            offset: Number((jitTime * 0.012 * hum).toFixed(4)),
            jitTime,
            jitVel,
            densityTier: idx === 0 ? 0 : Number(clamp(0.15 + (idx / steps.length) * 0.70, 0.15, 0.88).toFixed(2))
        };
    });
}

export function applyRhythmPreset(melody, chords, presetId, params = {}, createId = defaultIdGen) {
    const preset = RHYTHM_PRESETS[presetId];
    if (!preset || !chords || !chords.length) return { notes: melody || [], name: '' };

    const barPitches = chords.map((_, bIdx) =>
        (melody || [])
            .filter(n => Math.floor(n.step / 4) === bIdx)
            .sort((a, b) => a.step - b.step)
            .map(n => n.midi)
    );
    const fallbackPitches = (melody || []).map(n => n.midi);

    const out = [];
    chords.forEach((_, barIdx) => {
        const pitches = barPitches[barIdx]?.length ? barPitches[barIdx] : fallbackPitches;
        out.push(...rerhythmBarNotes(pitches, chords, barIdx, preset, params, createId));
    });

    return {
        notes: enforceScaleOnMelody(out.sort((a, b) => a.step - b.step), params.key || 'E', params.scale || 'minor'),
        name: preset.name,
        swing: preset.swing
    };
}

export function randomizeMelodyRhythm(melody, chords, params = {}, createId = defaultIdGen) {
    if (!chords || !chords.length) return { notes: melody || [], name: 'Random' };
    const rA = generateRandomUrbanRhythm(params);
    const rB = generateRandomUrbanRhythm(params);

    const barPitches = chords.map((_, bIdx) =>
        (melody || [])
            .filter(n => Math.floor(n.step / 4) === bIdx)
            .sort((a, b) => a.step - b.step)
            .map(n => n.midi)
    );
    const fallbackPitches = (melody || []).map(n => n.midi);

    const out = [];
    chords.forEach((_, barIdx) => {
        const spec = barIdx % 2 === 0 ? rA : rB;
        const pitches = barPitches[barIdx]?.length ? barPitches[barIdx] : fallbackPitches;
        out.push(...rerhythmBarNotes(pitches, chords, barIdx, spec, params, createId));
    });

    return {
        notes: enforceScaleOnMelody(out.sort((a, b) => a.step - b.step), params.key || 'E', params.scale || 'minor'),
        name: 'Random Urban Rhythm'
    };
}

// ================================================================
// MULTI-BAR LONG-FORM MELODY GENERATOR (Supports Section Contrast + >10 bars)
// ================================================================
export function generateMelodyFromChords(chords, params, createId = defaultIdGen) {
    if (!chords || !chords.length) return [];
    if (params.contour) {
        return generateContourMelody(chords, params, createId);
    }

    const totalBars = chords.length;
    const allNotes = [];
    const barCache = new Array(totalBars);
    const sectionRhythms = {};
    let carryMidi = null;
    const struct = params.structure || 'A-B';

    for (let barIdx = 0; barIdx < totalBars; barIdx++) {
        const secName = resolveSectionForBar(barIdx, totalBars, params.sectionMode);
        if (!sectionRhythms[secName]) {
            sectionRhythms[secName] = {
                rA: generateRandomUrbanRhythm({ ...params, section: secName }).steps,
                rB: generateRandomUrbanRhythm({ ...params, section: secName }).steps
            };
        }
        const { rA, rB } = sectionRhythms[secName];
        const phraseIdx = Math.floor(barIdx / 4);
        const pos = barIdx % 4;
        const nextChord = chords[(barIdx + 1) % totalBars];
        const isLastPhrase = phraseIdx === Math.floor((totalBars - 1) / 4);
        const prevSec = barIdx >= 4 ? resolveSectionForBar(barIdx - 4, totalBars, params.sectionMode) : null;
        const sectionChanged = prevSec !== null && prevSec !== secName;

        let template = null;
        let rhythm = pos % 2 === 0 ? rA : rB;
        let sectionBias = 0;

        if (secName === 'chorus') {
            const chorusBase = barIdx - pos;
            if (pos === 1 && barCache[chorusBase]) {
                template = barCache[chorusBase];
            } else if (pos === 2) {
                rhythm = rB;
                sectionBias = 2;
            } else if (pos === 3 && barCache[chorusBase]) {
                template = barCache[chorusBase];
            }
        } else if (!sectionChanged && phraseIdx > 0 && !(isLastPhrase && pos === 3)) {
            template = barCache[pos] || null;
        } else {
            if (struct === 'A-B' && pos >= 2) template = barCache[pos - 2] || null;
            else if ((struct === 'A-B-A-C' || struct === 'CALL') && pos === 2) template = barCache[0] || null;
            else if (struct === 'A-A-B-C' && pos === 1) template = barCache[0] || null;
        }

        if (barIdx === totalBars - 1) {
            template = null;
        }

        let barNotes = makeBarNotes(
            chords[barIdx],
            rhythm,
            barIdx,
            template,
            params,
            createId,
            {
                totalBars,
                section: secName,
                nextChord,
                prevMidi: carryMidi,
                sectionBias
            }
        );

        if ((struct === 'CALL' || secName === 'chorus') && pos === 3 && totalBars === 4) {
            barNotes = barNotes.slice(0, Math.min(3, barNotes.length));
        }

        barCache[barIdx] = barNotes;
        if (barNotes.length) {
            carryMidi = barNotes[barNotes.length - 1].midi;
        }
        allNotes.push(...barNotes);
    }

    return enforceScaleOnMelody(
        allNotes.map(({ _interval, ...clean }) => clean),
        params.key,
        params.scale
    );
}

export function applyCompositionKnobs(baseChords, baseMelody, { humanize = 35, density = 60, space = 45 } = {}) {
    const h = clamp(humanize, 0, 100) / 100;
    const d = clamp(density, 0, 100) / 100;
    const s = clamp(space, 0, 100) / 100;

    const totalBars = Math.max(1, baseChords?.length || 4);
    const strumScale = h * 0.058;
    const chords = (baseChords || []).map(ch => ({
        ...ch,
        strumOffsets: (ch.midiNotes || []).map((_, idx) => Number((idx * strumScale).toFixed(4)))
    }));

    const densityCutoff = 0.08 + d * 0.94;
    const durScale = 1.08 - s * 0.76;

    const melody = [];
    (baseMelody || []).forEach(n => {
        const tier = n.densityTier ?? 0;
        if (tier > densityCutoff) return;

        const barIdx = Math.floor(n.step / 4);
        const barInPhrase = barIdx % 4;
        const relStep = n.relStep ?? (n.step % 4);
        const isLastBar = barIdx === totalBars - 1;

        if (s > 0.45 && tier > 0.05) {
            if (relStep >= 3.0 && (barInPhrase === 1 || barInPhrase === 3)) return;
            if (s > 0.72 && (barInPhrase === 3 || isLastBar) && relStep >= 1.5) return;
            if (s > 0.85 && (barInPhrase === 0 || barInPhrase === 2) && relStep >= 2.75) return;
        }

        const baseDur = n.baseDur ?? n.dur;
        const baseVel = n.baseVel ?? n.velocity;
        const jitTime = n.jitTime ?? 0;
        const jitVel = n.jitVel ?? 0;
        const isDownbeat = Math.abs(relStep % 1) < 0.01;

        const offset = isDownbeat ? 0 : Number((jitTime * 0.012 * h).toFixed(4));
        const velocity = Number(clamp(baseVel + jitVel * 0.22 * h, 0.25, 1.0).toFixed(3));
        const dur = Number(Math.max(0.12, baseDur * durScale).toFixed(4));

        melody.push({
            ...n,
            dur,
            velocity,
            offset
        });
    });

    return { chords, melody };
}

// Builds multi-section progressions (4, 8, 12, 16, 24+ bars) with harmonic variation & cadences
function buildHarmonicProgressionDegrees(vibe, progIndex, barCount) {
    const profile = VIBE_PROFILES[vibe] || VIBE_PROFILES.nostalgic;
    const baseProg = profile.progs4[(progIndex || 0) % profile.progs4.length];
    if (barCount <= 4) return baseProg.slice(0, barCount);

    const out = [];
    const totalPhrases = Math.ceil(barCount / 4);

    for (let p = 0; p < totalPhrases; p++) {
        let block;
        if (p === 0) {
            // Phrase A: primary motif chords
            block = [...baseProg];
        } else if (p === totalPhrases - 1) {
            // Final phrase: diatonic resolution cadence (iv/ii -> v/V -> i/I)
            block = [baseProg[0], 3, 4, baseProg[0]];
        } else if (p % 4 === 1) {
            // Phrase A': diatonic variation with turnaround
            block = [baseProg[0], baseProg[1], (baseProg[2] + 5) % 7, 4];
        } else if (p % 4 === 2) {
            // Phrase B: contrasting diatonic progression
            block = [3, 4, 2, 5];
        } else {
            // Phrase A'': secondary progression from vibe library
            const alt = profile.progs4[(progIndex + p) % profile.progs4.length];
            block = [...alt];
        }
        out.push(...block);
    }

    return out.slice(0, barCount);
}

export function generateCompositionData(params, createId = defaultIdGen) {
    const vibeOrLegacy = params.vibe || 'nostalgic';
    let baseChords;

    if (Array.isArray(params.lockedChords) && params.lockedChords.length >= 1) {
        baseChords = params.lockedChords.map(c => ({
            ...c,
            midiNotes: [...(c.midiNotes || [])],
            strumOffsets: [...(c.strumOffsets || (c.midiNotes || []).map(() => 0))]
        }));
    } else if (Array.isArray(params.customChords) && params.customChords.length >= 1) {
        baseChords = params.customChords.map((sym, idx) =>
            parseChordString(sym, params.voicing || null, params.key, params.scale) || buildChord(idx, params.key, params.scale, vibeOrLegacy, params.voicing || null)
        );
    } else {
        const barCount = Math.max(1, Number(params.barCount) || 4);
        const degrees = buildHarmonicProgressionDegrees(vibeOrLegacy, params.progIndex || 0, barCount);
        baseChords = degrees.map(d => buildChord(d, params.key, params.scale, vibeOrLegacy, params.voicing || null));
    }

    const baseMelody = generateMelodyFromChords(baseChords, params, createId);
    const { chords, melody } = applyCompositionKnobs(baseChords, baseMelody, params);
    return { chords, melody, baseChords, baseMelody };
}

export function quantizeNotes(melody, snap, totalBeats = null) {
    const limit = (totalBeats ?? getTotalBeats(null, melody)) - 0.25;
    return melody.map(n => {
        const step = clamp(Math.round(n.step / snap) * snap, 0, limit);
        return {
            ...n,
            step,
            relStep: step % 4,
            offset: 0,
            jitTime: 0
        };
    });
}

export function flipNotes(melody, totalBeats = null) {
    const tb = totalBeats ?? getTotalBeats(null, melody);
    return melody
        .map(n => {
            const end = n.step + n.dur;
            const step = clamp(tb - end, 0, tb - 0.25);
            return {
                ...n,
                step,
                relStep: step % 4,
                offset: 0
            };
        })
        .sort((a, b) => a.step - b.step);
}

export function chopNotes(melody, options = {}, createId = defaultIdGen) {
    const opts = typeof options === 'number'
        ? { step: options >= 0.5 ? options / 2 : 0.25, gate: 0.85, barIndex: null }
        : { step: 0.25, gate: 0.85, barIndex: null, ...options };

    const totalBeats = opts.totalBeats ?? getTotalBeats(null, melody);
    const sliceLen = Math.max(0.1, Number(opts.step) || 0.25);
    const gate = clamp(Number(opts.gate) || 0.85, 0.15, 1);
    const targetBar = opts.barIndex === null || opts.barIndex === undefined ? null : Number(opts.barIndex);

    const out = [];
    let choppedAny = false;

    melody.forEach(n => {
        const inTargetBar = targetBar === null || (n.step >= targetBar * 4 && n.step < (targetBar + 1) * 4);
        if (!inTargetBar) {
            out.push({ ...n });
            return;
        }

        if (n.dur > sliceLen * 1.08) {
            const count = Math.max(2, Math.floor((n.dur + 0.005) / sliceLen));
            choppedAny = true;
            for (let i = 0; i < count; i++) {
                const step = Number((n.step + i * sliceLen).toFixed(4));
                if (step >= totalBeats) break;
                const taper = i === 0 ? 1 : (i % 2 === 1 ? 0.82 : 0.92);
                const sliceDur = Math.max(0.06, Number((sliceLen * gate).toFixed(4)));
                const sliceVel = clamp(n.velocity * taper, 0.25, 1);
                out.push({
                    id: createId(),
                    step,
                    relStep: step % 4,
                    midi: n.midi,
                    dur: sliceDur,
                    baseDur: sliceDur,
                    velocity: sliceVel,
                    baseVel: sliceVel,
                    offset: i === 0 ? (n.offset || 0) : 0,
                    jitTime: i === 0 ? (n.jitTime || 0) : (Math.random() - 0.5) * 0.5,
                    jitVel: (Math.random() - 0.5) * 0.5,
                    densityTier: 0
                });
            }
        } else {
            choppedAny = true;
            const d = Math.max(0.06, Number((Math.min(n.dur, sliceLen) * gate).toFixed(4)));
            out.push({
                ...n,
                dur: d,
                baseDur: d
            });
        }
    });

    return {
        notes: out.sort((a, b) => a.step - b.step),
        choppedAny
    };
}

// Supports Up, Down, Up-Down, Random, Alberti (Low-High-Mid-High), and optional 3-3-2 polyrhythm
export function arpeggiateChords(chords, options = {}, createId = defaultIdGen) {
    const mode = options.mode || (options.vibe === 'dreamy' || options.vibe === 'nostalgic' ? 'up-down' : 'up');
    const stepSize = Math.max(0.15, Number(options.step) || (options.snap <= 0.25 ? 0.25 : 0.5));
    const octaves = Number(options.octaves) === 2 ? 2 : 1;
    const spc = (options.space || 0) / 100;
    const gateRatio = options.gate !== undefined
        ? clamp(Number(options.gate), 0.2, 1)
        : Math.max(0.25, 0.92 - spc * 0.35);
    const baseGate = Math.max(0.08, Number((stepSize * gateRatio).toFixed(4)));
    const hum = (options.humanize || 0) / 100;
    const out = [];

    chords.forEach((ch, barIdx) => {
        if (!ch || !ch.midiNotes || !ch.midiNotes.length) return;

        const rawBaseTones = ch.midiNotes.map(m => {
            let p = m;
            while (p < 55) p += 12;
            while (p > MAX_MIDI) p -= 12;
            return p;
        });
        const baseTones = (options.key && options.scale)
            ? rawBaseTones.map(p => snapMidiToScale(p, options.key, options.scale, 55, MAX_MIDI))
            : rawBaseTones;

        const pool = [...baseTones];
        if (octaves === 2) {
            baseTones.forEach(p => {
                if (p + 12 <= MAX_MIDI) pool.push(p + 12);
            });
        } else {
            const topOct = baseTones[0] + 12;
            if (topOct <= MAX_MIDI) pool.push(topOct);
        }

        const asc = [...new Set(pool)].sort((a, b) => a - b);
        let pattern = asc;
        if (mode === 'down') {
            pattern = [...asc].reverse();
        } else if (mode === 'up-down' && asc.length > 2) {
            pattern = [...asc, ...asc.slice(1, -1).reverse()];
        } else if (mode === 'alberti' && asc.length >= 3) {
            const lo = asc[0];
            const mid = asc[1];
            const hi = asc[2];
            pattern = [lo, hi, mid, hi];
        }

        const relSteps = options.polyrhythm332
            ? [0, 0.75, 1.5, 2.25, 3.0, 3.5]
            : Array.from({ length: Math.max(1, Math.round(4 / stepSize)) }, (_, i) => Number((i * stepSize).toFixed(4)))
                .filter(rs => rs < 3.99);

        let lastRand = -1;
        relSteps.forEach((relStep, i) => {
            const step = Number((barIdx * 4 + relStep).toFixed(4));
            let midi;
            if (mode === 'random') {
                let idx = Math.floor(Math.random() * asc.length);
                if (asc.length > 1 && idx === lastRand) idx = (idx + 1) % asc.length;
                lastRand = idx;
                midi = asc[idx];
            } else {
                midi = pattern[i % pattern.length];
            }

            const baseVel = i === 0 ? 0.90 : (i % 2 === 0 ? 0.78 : 0.66);
            const jitTime = (Math.random() - 0.5) * 0.8;
            const jitVel = (Math.random() - 0.5) * 0.8;
            const vel = clamp(baseVel + jitVel * 0.16 * hum, 0.3, 1);

            out.push({
                id: createId(),
                step,
                relStep,
                midi,
                dur: baseGate,
                baseDur: baseGate,
                velocity: vel,
                baseVel,
                offset: Number((jitTime * 0.04 * hum).toFixed(4)),
                jitTime,
                jitVel,
                densityTier: 0
            });
        });
    });

    return out;
}

export function strumChords(chords, strumStep = 0.045) {
    return (chords || []).map(ch => ({
        ...ch,
        strumOffsets: (ch.midiNotes || []).map((_, idx) => Number((idx * strumStep).toFixed(4)))
    }));
}

export function randomizeNotes(melody, { key, scale, humanize = 35 }) {
    const sPCs = scalePCs(key, scale);
    const scalePool = [];
    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
        if (sPCs.includes(m % 12)) scalePool.push(m);
    }
    const hum = Math.max(0.2, humanize / 100);

    return (melody || []).map(n => {
        let nextMidi = n.midi;
        if (scalePool.length && Math.random() < 0.42) {
            const idx = scalePool.reduce((best, val, i) =>
                Math.abs(val - n.midi) < Math.abs(scalePool[best] - n.midi) ? i : best, 0);
            const shift = Math.random() < 0.5 ? 1 : -1;
            const targetIdx = clamp(idx + shift, 0, scalePool.length - 1);
            nextMidi = scalePool[targetIdx];
        }
        const baseVel = Number(clamp(0.45 + Math.random() * 0.52, 0.32, 1).toFixed(3));
        const jitTime = (Math.random() - 0.5) * 2;
        const jitVel = (Math.random() - 0.5) * 2;
        return {
            ...n,
            midi: nextMidi,
            velocity: baseVel,
            baseVel,
            jitTime,
            jitVel,
            offset: Number((jitTime * 0.055 * hum).toFixed(4))
        };
    });
}

// ================================================================
// PURE PIANO ROLL SELECTION OPERATIONS (Shortcuts, dynamic bars)
// ================================================================
function isTargeted(n, selectedIds) {
    return !selectedIds || selectedIds.length === 0 || selectedIds.includes(n.id);
}

export function transposeNotes(melody, selectedIds, semitones) {
    return (melody || []).map(n => {
        if (!isTargeted(n, selectedIds)) return n;
        return { ...n, midi: clamp(n.midi + semitones, MIN_MIDI, MAX_MIDI) };
    });
}

export function shiftNotesStep(melody, selectedIds, deltaStep, totalBeats = null) {
    const limit = (totalBeats ?? getTotalBeats(null, melody)) - 0.25;
    return (melody || []).map(n => {
        if (!isTargeted(n, selectedIds)) return n;
        const step = clamp(Number((n.step + deltaStep).toFixed(4)), 0, limit);
        return { ...n, step, relStep: Number((step % 4).toFixed(4)) };
    }).sort((a, b) => a.step - b.step);
}

export function nudgeNotesOffset(melody, selectedIds, deltaOffset) {
    return (melody || []).map(n => {
        if (!isTargeted(n, selectedIds)) return n;
        const offset = Number(clamp((n.offset || 0) + deltaOffset, -0.25, 0.25).toFixed(4));
        return { ...n, offset };
    });
}

export function legatoNotes(melody, selectedIds, totalBeats = null) {
    const tb = totalBeats ?? getTotalBeats(null, melody);
    const sorted = [...(melody || [])].sort((a, b) => a.step - b.step);
    return sorted.map((n, idx) => {
        if (!isTargeted(n, selectedIds)) return n;
        const next = sorted.slice(idx + 1).find(x => x.step > n.step + 0.01);
        const endLimit = next ? next.step : tb;
        const dur = Number(Math.max(0.12, endLimit - n.step).toFixed(4));
        return { ...n, dur, baseDur: dur };
    });
}

export function duplicateNotes(melody, selectedIds, snap = 1, createId = defaultIdGen, totalBeats = null) {
    const tb = totalBeats ?? getTotalBeats(null, melody);
    const targets = (melody || []).filter(n => isTargeted(n, selectedIds));
    if (!targets.length) return { notes: melody, duplicatedIds: [] };

    const minStep = Math.min(...targets.map(n => n.step));
    const maxEnd = Math.max(...targets.map(n => n.step + n.dur));
    const span = Math.max(snap, Math.ceil((maxEnd - minStep) / snap) * snap);
    const duplicatedIds = [];
    const copies = [];

    targets.forEach(n => {
        const nextStep = Number((n.step + span).toFixed(4));
        if (nextStep >= tb) return;
        const newId = createId();
        duplicatedIds.push(newId);
        copies.push({
            ...n,
            id: newId,
            step: nextStep,
            relStep: Number((nextStep % 4).toFixed(4))
        });
    });

    const notes = [...melody, ...copies].sort((a, b) => a.step - b.step);
    return { notes, duplicatedIds };
}

export function scaleSelectedVelocity(melody, selectedIds, deltaVel) {
    return (melody || []).map(n => {
        if (!isTargeted(n, selectedIds)) return n;
        const vel = Number(clamp(n.velocity + deltaVel, 0.15, 1.0).toFixed(3));
        return { ...n, velocity: vel, baseVel: vel };
    });
}

export function deleteSelectedNotes(melody, selectedIds) {
    if (!selectedIds || !selectedIds.length) return melody;
    const delSet = new Set(selectedIds);
    return (melody || []).filter(n => !delSet.has(n.id));
}

// ================================================================
// PURE SEED ANALYSIS HELPERS (Idea Fuel: Web MIDI / Audio Reference)
// ================================================================
export function detectScaleFromPitchClasses(pitchClasses = []) {
    const counts = new Array(12).fill(0);
    pitchClasses.forEach(pc => {
        const clean = ((Math.round(pc) % 12) + 12) % 12;
        counts[clean] += 1;
    });
    const total = counts.reduce((a, b) => a + b, 0) || 1;
    const candidateScales = ['minor', 'major', 'dorian', 'phrygian', 'harmonic_minor'];
    let best = { key: 'E', scale: 'minor', score: -1 };

    NOTES.forEach((keyName, rootIdx) => {
        candidateScales.forEach(scaleName => {
            const ivs = SCALES[scaleName];
            let hits = 0;
            ivs.forEach(iv => {
                hits += counts[(rootIdx + iv) % 12];
            });
            const score = hits / total + (counts[rootIdx] / total) * 0.12;
            if (score > best.score) {
                best = { key: keyName, scale: scaleName, score: Number(score.toFixed(3)) };
            }
        });
    });
    return best;
}

export function generateIdeaFromSeed(seedNotes = [], chords = [], params = {}, createId = defaultIdGen) {
    if (!chords.length) return [];
    const cleanSeed = (seedNotes || []).filter(n => Number.isFinite(n?.midi));
    if (!cleanSeed.length) {
        return generateMelodyFromChords(chords, params, createId);
    }

    const rSeed = generateRandomUrbanRhythm(params);
    const seedPitches = cleanSeed.map(n => clamp(Math.round(n.midi), MIN_MIDI, MAX_MIDI));
    const profile = VIBE_PROFILES[params.vibe] || VIBE_PROFILES.nostalgic;
    const [regMin, regMax] = profile.register;
    const homePCs = scalePCs(params.key || 'E', params.scale || 'minor');
    const out = [];

    chords.forEach((ch, barIdx) => {
        const harm = analyzeBarHarmony(ch, chords[(barIdx + 1) % chords.length], homePCs, regMin, regMax);
        // Odd bars answer with harmonic motif variation; even bars recall seed contour adapted to scale
        const barSeed = seedPitches.map((m, i) => {
            const target = barIdx % 2 === 0 ? m : m + (i % 2 === 0 ? 2 : -2);
            return closestInPool(harm.scalePool, target, 5);
        });
        out.push(...rerhythmBarNotes(barSeed, chords, barIdx, rSeed, params, createId));
    });

    return enforceScaleOnMelody(out.sort((a, b) => a.step - b.step), params.key || 'E', params.scale || 'minor');
}

// ================================================================
// DERIVED COMPANION LAYERS (Octave Low, Diatonic 3rd, 808/Ad-lib Gaps)
// ================================================================
export function buildDerivedLayers(melody = [], chords = [], params = {}, createId = defaultIdGen) {
    const layers = params.layers || {};
    const key = params.key || 'E';
    const scale = params.scale || 'minor';
    const fullScalePool = buildStrictScalePool(key, scale, 36, MAX_MIDI + 12);

    const harmonyNotes = [];
    if (layers.octDown || layers.harmony3rd) {
        (melody || []).forEach((n, idx) => {
            const isPhraseAccent = (n.relStep ?? (n.step % 4)) === 0 || n.dur >= 0.30 || idx % 2 === 0;
            if (!isPhraseAccent) return;

            if (layers.octDown && n.midi - 12 >= 36) {
                harmonyNotes.push({
                    id: createId(),
                    step: n.step,
                    relStep: n.relStep ?? (n.step % 4),
                    midi: n.midi - 12,
                    dur: n.dur,
                    velocity: Number(clamp(n.velocity * 0.68, 0.25, 0.85).toFixed(3)),
                    offset: n.offset || 0,
                    layerRole: 'oct'
                });
            }

            if (layers.harmony3rd && fullScalePool.length) {
                const thirdAbove = stepInPool(fullScalePool, n.midi, 1, 2);
                if (thirdAbove !== n.midi && thirdAbove <= MAX_MIDI) {
                    harmonyNotes.push({
                        id: createId(),
                        step: n.step,
                        relStep: n.relStep ?? (n.step % 4),
                        midi: thirdAbove,
                        dur: n.dur,
                        velocity: Number(clamp(n.velocity * 0.72, 0.25, 0.88).toFixed(3)),
                        offset: n.offset || 0,
                        layerRole: 'harm3'
                    });
                }
            }
        });
    }

    const effectiveChords = (chords || []).map((ch, idx) => {
        const total = chords.length;
        const isPreDropBar = layers.bass808Drop && ((idx % 4 === 3) || idx === total - 1);
        if (!isPreDropBar) return ch;
        const dropBeat = 2.0;
        const trimmedHits = Array.isArray(ch.bassHits) && ch.bassHits.length
            ? ch.bassHits.filter(h => h.relStep < dropBeat)
            : [{ relStep: 0, offset: 0, dur: 1.85 }];
        return {
            ...ch,
            bassHits: trimmedHits,
            bassDropStart: dropBeat
        };
    });

    const adlibSlots = (chords || []).map((_, idx) => ({
        barIndex: idx,
        relStep: 3.25,
        recommended: idx % 2 === 1
    }));

    return {
        harmonyNotes: harmonyNotes.sort((a, b) => a.step - b.step),
        effectiveChords,
        adlibSlots
    };
}
