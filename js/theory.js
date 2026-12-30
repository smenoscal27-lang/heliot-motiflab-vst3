// Pure, framework-agnostic Music Theory & Melody Generation Engine.
// Zero DOM, window, or localStorage dependencies: 1:1 portable to C++20 / JUCE 8.

export const MIN_MIDI = 48; // C3
export const MAX_MIDI = 76; // E5
export const TOTAL_BEATS = 16;

export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT_MAP = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
export const ROMANS_MAJ = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export const ROMANS_MIN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

export const SCALES = {
    minor:            [0, 2, 3, 5, 7, 8, 10],
    major:            [0, 2, 4, 5, 7, 9, 11],
    harmonic_minor:   [0, 2, 3, 5, 7, 8, 11],
    melodic_minor:    [0, 2, 3, 5, 7, 9, 11],
    dorian:           [0, 2, 3, 5, 7, 9, 10],
    phrygian:         [0, 1, 3, 5, 7, 8, 10],
    pentatonic_minor: [0, 3, 5, 7, 10],
    pentatonic_major: [0, 2, 4, 7, 9],
    blues:            [0, 3, 5, 6, 7, 10]
};

// Refined FL Studio urban & melodic genre DNA
export const GENRES = {
    rock:      { bpm: 128, sound: 'guitar',  swing: 0.00, progs: [[0,3,4,5],[0,5,2,6],[0,6,5,6],[5,3,0,4]], rhythms: [[0,0.5,1.5,2,3],[0,1,2,3],[0,1.5,2.5,3.5]] },
    reggaeton: { bpm: 90,  sound: 'pluck',   swing: 0.08, progs: [[5,0,0,5],[0,6,3,0],[0,5,6,4],[5,6,0,0]], rhythms: [[0,0.75,1.5,2.5,3.25],[0,1.5,2.25,3],[0,0.75,1.5,3]] },
    dembow:    { bpm: 108, sound: 'pluck',   swing: 0.06, progs: [[0,0,0,5],[0,0,6,0],[0,5,0,5]],           rhythms: [[0,0.5,0.75,1.5,2,2.75,3.5],[0,0.75,1.5,2.25,3]] },
    trap:      { bpm: 140, sound: 'bell',    swing: 0.00, progs: [[0,5,0,6],[0,1,0,1],[0,5,4,0],[0,3,5,4]], rhythms: [[0,0.5,1.5,2.5,3.25],[0,1,1.75,2.5,3],[0,0.5,2,3]] },
    uk_drill:  { bpm: 142, sound: 'strings', swing: 0.04, progs: [[0,3,0,4],[0,6,5,4],[0,1,0,1],[0,3,6,2]], rhythms: [[0,0.75,1.5,2.75,3.5],[0,0.75,1.5,3],[0,1.5,2.25,3.5]] },
    ny_drill:  { bpm: 146, sound: 'bell',    swing: 0.02, progs: [[0,3,0,3],[0,6,0,6],[0,4,3,0]],           rhythms: [[0,0.75,1.5,3],[0,0.5,1.5,2.5,3.5]] },
    pluggnb:   { bpm: 132, sound: 'keys',    swing: 0.18, progs: [[1,4,0,5],[3,4,2,5],[0,5,3,4]],           rhythms: [[0,1.5,2.5,3.5],[0.5,1.5,2.75,3.5]] },
    afrobeat:  { bpm: 105, sound: 'pluck',   swing: 0.16, progs: [[0,3,4,3],[5,3,0,4],[0,3,0,4]],           rhythms: [[0,0.75,1.5,2.25,3],[0,0.75,1.5,2.5,3.25]] },
    lofi:      { bpm: 84,  sound: 'keys',    swing: 0.24, progs: [[1,4,0,5],[3,4,0,5],[0,3,6,2]],           rhythms: [[0,1.5,2.75,3.5],[0.5,1.5,3]] },
    rnb:       { bpm: 88,  sound: 'keys',    swing: 0.18, progs: [[1,4,0,0],[3,2,1,0],[0,5,3,4]],           rhythms: [[0,0.75,2,3.25],[0.5,1.5,2.5,3.5]] },
    house:     { bpm: 124, sound: 'pluck',   swing: 0.12, progs: [[0,5,3,4],[1,4,0,5],[0,6,5,4]],           rhythms: [[0.5,1.5,2.5,3.5],[0,0.75,1.5,2.75,3.5]] },
    synthwave: { bpm: 104, sound: 'pad',     swing: 0.00, progs: [[0,5,2,6],[5,3,0,4],[0,6,5,6]],           rhythms: [[0,0.5,1,1.5,2,2.5,3,3.5],[0,1,2,2.5,3.5]] },
    pop:       { bpm: 120, sound: 'keys',    swing: 0.02, progs: [[0,4,5,3],[5,3,0,4],[0,5,3,4]],           rhythms: [[0,0.75,1.5,2.5,3],[0,1,2,2.5,3.5]] },
    blues:     { bpm: 96,  sound: 'guitar',  swing: 0.30, progs: [[0,0,3,4],[0,3,0,4],[0,5,3,4]],           rhythms: [[0,1,1.66,2.5,3.33],[0,0.66,1.5,2.66,3.5]] },
    jazz:      { bpm: 118, sound: 'keys',    swing: 0.28, progs: [[1,4,0,5],[1,4,2,5],[3,6,2,5]],           rhythms: [[0,0.66,1.5,2.33,3.5],[0.5,1.5,2.66,3.5]] },
    bolero:    { bpm: 80,  sound: 'guitar',  swing: 0.10, progs: [[0,3,4,0],[0,5,1,4],[0,6,5,4]],           rhythms: [[0,0.75,1.5,2.5,3.25],[0,1.5,2.5,3.5]] }
};

export const NEW_PRESETS = {
    dark_arp_trap: {
        name: '★ Dark Arp Trap',
        genre: 'trap', key: 'F', scale: 'phrygian', vibe: 'dark',
        sound: 'bell', bpm: 140, structure: 'A-A-B-C',
        tone: 52, humanize: 25, density: 70, space: 40,
        fxAction: { type: 'arp', mode: 'up-down', step: 0.5, octaves: 2, gate: 0.78 }
    },
    tainy_chop_reg: {
        name: '★ Reggaetón Chop',
        genre: 'reggaeton', key: 'C', scale: 'minor', vibe: 'nostalgic',
        sound: 'pluck', bpm: 94, structure: 'A-B-A-C',
        tone: 60, humanize: 48, density: 62, space: 44,
        fxAction: { type: 'chop', step: 0.25, gate: 0.65 }
    },
    drill_triplet: {
        name: '★ Drill Triplets',
        genre: 'uk_drill', key: 'D', scale: 'harmonic_minor', vibe: 'aggressive',
        sound: 'strings', bpm: 144, structure: 'A-B',
        tone: 44, humanize: 22, density: 68, space: 48,
        fxAction: { type: 'chop', step: 0.333, gate: 0.72 }
    },
    pluggnb_dream: {
        name: '★ Pluggnb Dream',
        genre: 'pluggnb', key: 'G', scale: 'major', vibe: 'dreamy',
        sound: 'keys', bpm: 134, structure: 'A-B-A-C',
        tone: 68, humanize: 56, density: 58, space: 36,
        fxAction: { type: 'arp', mode: 'up', step: 0.5, octaves: 1, gate: 0.9 }
    },
    afro_pluck_arp: {
        name: '★ Afro Pluck Arp',
        genre: 'afrobeat', key: 'A', scale: 'minor', vibe: 'bouncy',
        sound: 'pluck', bpm: 106, structure: 'CALL',
        tone: 76, humanize: 54, density: 66, space: 38,
        fxAction: { type: 'arp', mode: 'random', step: 0.5, octaves: 1, gate: 0.7 }
    },
    lofi_chops: {
        name: '★ Lo-Fi Midnight',
        genre: 'lofi', key: 'E', scale: 'dorian', vibe: 'nostalgic',
        sound: 'keys', bpm: 82, structure: 'A-B',
        tone: 38, humanize: 72, density: 44, space: 56,
        fxAction: { type: 'chop', step: 0.5, gate: 0.85 }
    }
};

export const PRESETS = {
    default:     { genre: 'rock',      key: 'E', scale: 'minor',    vibe: 'nostalgic', sound: 'guitar',  bpm: 128, structure: 'A-B',     tone: 62, humanize: 35, density: 60, space: 45 },
    dark_drill:  { genre: 'uk_drill',  key: 'C', scale: 'minor',    vibe: 'dark',      sound: 'strings', bpm: 142, structure: 'A-B-A-C', tone: 46, humanize: 28, density: 55, space: 52 },
    tainy_vibe:  { genre: 'reggaeton', key: 'A', scale: 'minor',    vibe: 'nostalgic', sound: 'pluck',   bpm: 90,  structure: 'A-B-A-C', tone: 58, humanize: 45, density: 58, space: 42 },
    metro_trap:  { genre: 'trap',      key: 'F', scale: 'phrygian', vibe: 'dark',      sound: 'bell',    bpm: 140, structure: 'A-A-B-C', tone: 50, humanize: 30, density: 50, space: 55 },
    afro_bounce: { genre: 'afrobeat',  key: 'G', scale: 'major',    vibe: 'bouncy',    sound: 'pluck',   bpm: 105, structure: 'CALL',    tone: 74, humanize: 52, density: 68, space: 38 },
    lofi_tape:   { genre: 'lofi',      key: 'D', scale: 'dorian',   vibe: 'dreamy',    sound: 'keys',    bpm: 84,  structure: 'A-B',     tone: 40, humanize: 68, density: 46, space: 58 },
    ...NEW_PRESETS
};

let fallbackUid = 1;
const defaultIdGen = () => fallbackUid++;

export function scalePCs(key, scale) {
    const r = NOTES.indexOf(key);
    return (SCALES[scale] || SCALES.minor).map(i => (r + i) % 12);
}

export function buildChord(degree, key, scale, genre) {
    const r = NOTES.indexOf(key);
    const ivs = SCALES[scale] || SCALES.minor;
    const len = ivs.length;
    const deg = ((degree % len) + len) % len;
    const noteAt = (off) => {
        const idx = deg + off;
        const oct = Math.floor(idx / len);
        return 48 + r + ivs[idx % len] + oct * 12;
    };
    const n1 = noteAt(0);
    const n2 = noteAt(2);
    const n3 = noteAt(4);
    const third = ((n2 - n1) % 12 + 12) % 12;
    const isMinor = third === 3;
    const rootName = NOTES[n1 % 12];

    // UK/NY Drill: dark i/iv open-5th voicings (middle 3rd omitted) + sus4/dim tension
    if (genre === 'uk_drill' || genre === 'ny_drill') {
        const isTension = deg === 4 || deg === 1;
        if (isTension && deg === 4) {
            return {
                label: `${rootName}sus4`,
                roman: `${ROMANS_MIN[deg % 7]}sus4`,
                rootMidi: n1 - 12,
                midiNotes: [n1, n1 + 5, n3],
                strumOffsets: [0, 0, 0]
            };
        }
        return {
            label: `${rootName}${isMinor ? 'm(no3)' : '5'}`,
            roman: isMinor ? ROMANS_MIN[deg % 7] : ROMANS_MAJ[deg % 7],
            rootMidi: n1 - 12,
            midiNotes: [n1, n3, n1 + 12],
            strumOffsets: [0, 0, 0]
        };
    }

    // Reggaetón (Tainy / Sky): minor add2 tension + evolving bass pulse
    if (genre === 'reggaeton') {
        const add2 = isMinor ? [n1, n1 + 2, n2, n3] : [n1, n2, n3];
        const qual = isMinor ? 'm(add2)' : (third === 4 ? '' : 'dim');
        return {
            label: `${rootName}${qual}`,
            roman: isMinor ? ROMANS_MIN[deg % 7] : ROMANS_MAJ[deg % 7],
            rootMidi: n1 - 12,
            midiNotes: add2,
            strumOffsets: add2.map(() => 0),
            bassHits: [
                { relStep: 0, offset: 0, dur: 1.4 },
                { relStep: 1.5, offset: 0, dur: 1.2 },
                { relStep: 3, offset: 0, dur: 0.75 }
            ]
        };
    }

    // Pluggnb: extended 7th/9th chords (Purity / Zenology feel)
    if (genre === 'pluggnb') {
        const n7 = noteAt(6);
        const n9 = noteAt(1) + 12;
        const qual = isMinor ? 'm9' : 'maj9';
        return {
            label: `${rootName}${qual}`,
            roman: (isMinor ? ROMANS_MIN[deg % 7] : ROMANS_MAJ[deg % 7]) + '9',
            rootMidi: n1 - 12,
            midiNotes: [n1, n2, n3, n7, n9],
            strumOffsets: [0, 0, 0, 0, 0]
        };
    }

    const use7 = ['lofi', 'jazz', 'rnb'].includes(genre);
    const midiNotes = use7 ? [n1, n2, n3, noteAt(6)] : [n1, n2, n3];
    const qual = isMinor ? 'm' : (third === 4 ? '' : 'dim');
    const ext = use7 ? '7' : '';
    const roman = (isMinor ? ROMANS_MIN[deg % 7] : ROMANS_MAJ[deg % 7]) + ext;
    return {
        label: `${rootName}${qual}${ext}`,
        roman,
        rootMidi: n1 - 12,
        midiNotes,
        strumOffsets: midiNotes.map(() => 0)
    };
}

export function parseChordString(str) {
    const clean = str.trim();
    const m = clean.match(/^([A-Ga-g][#b]?)(m|min|dim|sus4|maj7|m7|m9|maj9|9|7)?$/i);
    if (!m) return null;
    let root = m[1][0].toUpperCase() + (m[1][1] || '');
    if (FLAT_MAP[root]) root = FLAT_MAP[root];
    const rIdx = NOTES.indexOf(root);
    if (rIdx === -1) return null;
    const q = (m[2] || '').toLowerCase();
    const isMin = q === 'm' || q === 'min' || q === 'm7' || q === 'm9';
    const isDim = q === 'dim';
    const isSus4 = q === 'sus4';
    const n1 = 48 + rIdx;
    const midiNotes = isSus4
        ? [n1, n1 + 5, n1 + 7]
        : [n1, n1 + (isMin || isDim ? 3 : 4), n1 + (isDim ? 6 : 7)];
    if (q.includes('7') || q.includes('9')) midiNotes.push(n1 + (q.startsWith('maj') ? 11 : 10));
    if (q.includes('9')) midiNotes.push(n1 + 14);
    return {
        label: clean,
        roman: 'USR',
        rootMidi: n1 - 12,
        midiNotes,
        strumOffsets: midiNotes.map(() => 0)
    };
}

export function makeBarNotes(chord, rhythm, barIdx, template, params, createId = defaultIdGen) {
    const sPCs = scalePCs(params.key, params.scale);
    const cPCs = chord.midiNotes.map(m => m % 12);
    const hum = params.humanize / 100;
    const dens = params.density / 100;
    const spc = params.space / 100;
    const vibeLow = params.vibe === 'dark' || params.vibe === 'aggressive';
    const sparseGenre = params.genre === 'trap' || params.genre === 'dembow' || params.genre === 'rnb';
    const out = [];

    const pickMidi = (preferChord, lastMidi) => {
        const pool = [];
        for (let m = 57; m <= MAX_MIDI; m++) {
            const pc = m % 12;
            if (sPCs.includes(pc) && (!preferChord || cPCs.includes(pc))) pool.push(m);
        }
        if (!pool.length) return 60 + cPCs[0];
        if (lastMidi && Math.random() < 0.65) {
            const near = pool.filter(x => Math.abs(x - lastMidi) <= 4);
            if (near.length) return near[Math.floor(Math.random() * near.length)];
        }
        const maxI = vibeLow ? Math.max(1, Math.floor(pool.length * 0.68)) : pool.length;
        return pool[Math.floor(Math.random() * maxI)];
    };

    if (template && template.length) {
        template.forEach((t, idx) => {
            const shift = (idx === template.length - 1 && Math.random() < 0.35)
                ? (Math.random() < 0.5 ? 2 : -2)
                : 0;
            const nm = Math.max(MIN_MIDI, Math.min(MAX_MIDI, t.midi + shift));
            out.push({
                id: createId(),
                step: barIdx * 4 + t.relStep,
                relStep: t.relStep,
                midi: nm,
                dur: t.dur,
                velocity: Math.max(0.35, Math.min(1, t.velocity + (Math.random() - 0.5) * 0.12 * hum)),
                offset: (Math.random() - 0.5) * 0.04 * hum
            });
        });
        return out;
    }

    let prev = null;
    rhythm.forEach((rs, idx) => {
        const pocketPenalty = sparseGenre ? 0.55 : 0.45;
        const keepProb = idx === 0 ? 0.94 : Math.max(0.16, dens - spc * pocketPenalty + 0.24);
        if (Math.random() > keepProb) return;
        const midi = pickMidi(idx === 0 || Math.random() < 0.55, prev);
        prev = midi;
        const nxt = rhythm[idx + 1] !== undefined ? rhythm[idx + 1] : 4;
        const gateFactor = params.genre === 'dembow' ? 0.62 : (1 - spc * 0.3);
        const dur = Math.max(0.2, Math.min(1.75, (nxt - rs) * gateFactor));
        const velBase = params.vibe === 'aggressive' ? 0.9 : (params.vibe === 'dreamy' ? 0.65 : 0.78);
        const vel = Math.max(
            0.3,
            Math.min(1, velBase + (idx === 0 ? 0.1 : -0.04) + (Math.random() - 0.5) * 0.28 * hum)
        );
        out.push({
            id: createId(),
            step: barIdx * 4 + rs,
            relStep: rs,
            midi,
            dur,
            velocity: vel,
            offset: (Math.random() - 0.5) * 0.05 * hum
        });
    });
    return out;
}

export function generateMelodyFromChords(chords, params, createId = defaultIdGen) {
    const g = GENRES[params.genre] || GENRES.rock;
    const rA = g.rhythms[Math.floor(Math.random() * g.rhythms.length)];
    const rB = g.rhythms[Math.floor(Math.random() * g.rhythms.length)];
    const b0 = makeBarNotes(chords[0], rA, 0, null, params, createId);
    const b1 = makeBarNotes(chords[1], rB, 1, null, params, createId);
    let b2 = [];
    let b3 = [];

    if (params.structure === 'A-B') {
        b2 = makeBarNotes(chords[2], rA, 2, b0, params, createId);
        b3 = makeBarNotes(chords[3], rB, 3, b1, params, createId);
    } else if (params.structure === 'A-A-B-C') {
        b2 = makeBarNotes(chords[2], rB, 2, b1, params, createId);
        b3 = makeBarNotes(chords[3], rB, 3, null, params, createId);
    } else if (params.structure === 'CALL') {
        b2 = makeBarNotes(chords[2], rA, 2, b0, params, createId);
        b3 = makeBarNotes(chords[3], rB, 3, null, params, createId).slice(0, 2);
    } else {
        b2 = makeBarNotes(chords[2], rA, 2, b0, params, createId);
        b3 = makeBarNotes(chords[3], rB, 3, null, params, createId);
    }

    return [...b0, ...b1, ...b2, ...b3];
}

export function generateCompositionData(params, createId = defaultIdGen) {
    const g = GENRES[params.genre] || GENRES.rock;
    const prog = g.progs[(params.progIndex || 0) % g.progs.length];
    const chords = prog.map(d => buildChord(d, params.key, params.scale, params.genre));
    const melody = generateMelodyFromChords(chords, params, createId);
    return { chords, melody };
}

export function quantizeNotes(melody, snap) {
    return melody.map(n => {
        const step = Math.max(0, Math.min(15.75, Math.round(n.step / snap) * snap));
        return {
            ...n,
            step,
            relStep: step % 4,
            offset: 0
        };
    });
}

export function flipNotes(melody, totalBeats = TOTAL_BEATS) {
    return melody
        .map(n => {
            const end = n.step + n.dur;
            const step = Math.max(0, Math.min(totalBeats - 0.25, totalBeats - end));
            return {
                ...n,
                step,
                relStep: step % 4,
                offset: 0
            };
        })
        .sort((a, b) => a.step - b.step);
}

// Alt+U Chop / Slicer: 1/8 (0.5), 1/16 (0.25), 1/8T (0.333), 1/16T (0.167), 1/32 (0.125) + Time Mul / Gate
export function chopNotes(melody, options = {}, createId = defaultIdGen) {
    const opts = typeof options === 'number'
        ? { step: options >= 0.5 ? options / 2 : 0.25, gate: 0.85, barIndex: null }
        : { step: 0.25, gate: 0.85, barIndex: null, ...options };

    const sliceLen = Math.max(0.1, Number(opts.step) || 0.25);
    const gate = Math.max(0.15, Math.min(1, Number(opts.gate) || 0.85));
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
                if (step >= TOTAL_BEATS) break;
                const taper = i === 0 ? 1 : (i % 2 === 1 ? 0.82 : 0.92);
                out.push({
                    id: createId(),
                    step,
                    relStep: step % 4,
                    midi: n.midi,
                    dur: Math.max(0.06, Number((sliceLen * gate).toFixed(4))),
                    velocity: Math.max(0.25, Math.min(1, n.velocity * taper)),
                    offset: i === 0 ? (n.offset || 0) : 0
                });
            }
        } else {
            choppedAny = true;
            out.push({
                ...n,
                dur: Math.max(0.06, Number((Math.min(n.dur, sliceLen) * gate).toFixed(4)))
            });
        }
    });

    return {
        notes: out.sort((a, b) => a.step - b.step),
        choppedAny
    };
}

// Alt+A Arpeggiator: Up, Down, Up-Down, Random, octaves (1 or 2), Gate
export function arpeggiateChords(chords, options = {}, createId = defaultIdGen) {
    const mode = options.mode || (options.vibe === 'dreamy' || options.vibe === 'nostalgic' ? 'up-down' : 'up');
    const stepSize = Math.max(0.15, Number(options.step) || (options.snap <= 0.25 ? 0.25 : 0.5));
    const octaves = Number(options.octaves) === 2 ? 2 : 1;
    const spc = (options.space || 0) / 100;
    const gateRatio = options.gate !== undefined
        ? Math.max(0.2, Math.min(1, Number(options.gate)))
        : Math.max(0.25, 0.92 - spc * 0.35);
    const gate = Math.max(0.08, Number((stepSize * gateRatio).toFixed(4)));
    const hum = (options.humanize || 0) / 100;
    const out = [];

    chords.forEach((ch, barIdx) => {
        if (!ch || !ch.midiNotes || !ch.midiNotes.length) return;

        const baseTones = ch.midiNotes.map(m => {
            let p = m;
            while (p < 55) p += 12;
            while (p > MAX_MIDI) p -= 12;
            return p;
        });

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
        }

        const stepsPerBar = Math.max(1, Math.round(4 / stepSize));
        let lastRand = -1;

        for (let i = 0; i < stepsPerBar; i++) {
            const relStep = Number((i * stepSize).toFixed(4));
            if (relStep >= 4 - 0.01) break;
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

            const accent = i === 0 ? 0.92 : (i % 2 === 0 ? 0.78 : 0.66);
            const vel = Math.max(0.3, Math.min(1, accent + (Math.random() - 0.5) * 0.16 * hum));
            out.push({
                id: createId(),
                step,
                relStep,
                midi,
                dur: gate,
                velocity: vel,
                offset: (Math.random() - 0.5) * 0.03 * hum
            });
        }
    });

    return out;
}

// Alt+S Strumizer: applies progressive beat offsets across chord voicings
export function strumChords(chords, strumStep = 0.045) {
    return (chords || []).map(ch => ({
        ...ch,
        strumOffsets: (ch.midiNotes || []).map((_, idx) => Number((idx * strumStep).toFixed(4)))
    }));
}

// Alt+R Randomizer: randomizes velocity, human timing offset, and subtle in-scale pitch motion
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
            const targetIdx = Math.max(0, Math.min(scalePool.length - 1, idx + shift));
            nextMidi = scalePool[targetIdx];
        }
        return {
            ...n,
            midi: nextMidi,
            velocity: Number(Math.max(0.32, Math.min(1, 0.45 + Math.random() * 0.53)).toFixed(3)),
            offset: Number(((Math.random() - 0.5) * 0.055 * hum).toFixed(4))
        };
    });
}
