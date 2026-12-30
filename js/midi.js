// Pure Standard MIDI File (Type 1) binary encoder.
// Zero DOM or browser APIs: portable 1:1 to C++ / JUCE juce::MidiFile.

import { getTotalBeats } from './theory.js';

function varLen(v) {
    const s = Math.max(0, Math.round(v));
    const b = [s & 0x7f];
    let x = s;
    while ((x >>= 7) > 0) b.unshift((x & 0x7f) | 0x80);
    return b;
}

function trackChunk(events, name) {
    // Sort chronologically; on identical ticks place Note-Off (0x8n) before Note-On (0x9n)
    events.sort((a, b) => {
        if (a.t !== b.t) return a.t - b.t;
        const aIsOff = (a.d[0] & 0xf0) === 0x80 ? 0 : 1;
        const bIsOff = (b.d[0] & 0xf0) === 0x80 ? 0 : 1;
        return aIsOff - bIsOff;
    });

    const nb = Array.from(name).map(c => c.charCodeAt(0) & 0x7f);
    const bytes = [0x00, 0xff, 0x03, nb.length, ...nb];
    let last = 0;

    events.forEach(ev => {
        const t = Math.max(last, Math.round(ev.t));
        bytes.push(...varLen(t - last), ...ev.d);
        last = t;
    });

    bytes.push(0x00, 0xff, 0x2f, 0x00);
    const len = bytes.length;
    return [
        0x4d, 0x54, 0x72, 0x6b,
        (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255,
        ...bytes
    ];
}

export function buildMidiBytes({ bpm, chords, melody, harmonyNotes = [], halfTime = false }) {
    const ppq = 480;
    const totalBeats = getTotalBeats(chords, melody);
    const loopTicks = totalBeats * ppq;
    const mpqn = Math.round(60000000 / Math.max(20, bpm || 128));
    const hasLayers = Array.isArray(harmonyNotes) && harmonyNotes.length > 0;
    const trackCount = hasLayers ? 5 : 4;
    // Format 1, 4 or 5 tracks, 480 PPQ
    const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, trackCount, (ppq >>> 8) & 255, ppq & 255];

    // Track 0: Time Signature 4/4 + Tempo
    const tempoTrack = trackChunk([
        { t: 0, d: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08] },
        { t: 0, d: [0xff, 0x51, 0x03, (mpqn >>> 16) & 255, (mpqn >>> 8) & 255, mpqn & 255] }
    ], 'Tempo');

    // Track 1: Chords (channel 0) — supports arbitrary bar counts and Strum offsets
    const chordEv = [];
    (chords || []).forEach((ch, idx) => {
        const st = idx * 4 * ppq;
        const en = st + 4 * ppq - 24;
        (ch.midiNotes || []).forEach((m, i) => {
            const pitch = Math.max(0, Math.min(127, m));
            const strumTicks = ch.strumOffsets && ch.strumOffsets[i] !== undefined
                ? Math.round(ch.strumOffsets[i] * ppq)
                : i * 6;
            const noteStart = Math.min(en - 40, st + strumTicks);
            chordEv.push({ t: noteStart, d: [0x90, pitch, 76] });
            chordEv.push({ t: en, d: [0x80, pitch, 0] });
        });
    });

    // Track 2: Melody / Chops / Arp (channel 1)
    const melEv = [];
    (melody || []).forEach(n => {
        const effStep = halfTime ? n.step * 2 : n.step;
        if (effStep >= totalBeats) return;

        const effDur = halfTime ? n.dur * 2 : n.dur;
        const effMidi = halfTime ? (n.midi >= 60 ? n.midi - 12 : n.midi) : n.midi;
        const offsetBeats = n.offset || 0;

        const st = Math.max(0, Math.min(loopTicks - 20, Math.round((effStep + offsetBeats) * ppq)));
        const rawEnd = st + Math.round(effDur * ppq) - 6;
        const en = Math.min(loopTicks, Math.max(st + 20, rawEnd));
        const vel = Math.max(20, Math.min(127, Math.round(n.velocity * 127)));

        melEv.push({ t: st, d: [0x91, effMidi, vel] });
        melEv.push({ t: en, d: [0x81, effMidi, 0] });
    });

    // Track 3: Bass (channel 2) — supports dynamic bar counts & bassHits
    const bassEv = [];
    (chords || []).forEach((ch, idx) => {
        const barStart = idx * 4 * ppq;
        const bm = Math.max(36, Math.min(47, ch.rootMidi));
        if (Array.isArray(ch.bassHits) && ch.bassHits.length) {
            ch.bassHits.forEach(hit => {
                const st = barStart + Math.round(hit.relStep * ppq);
                const en = Math.min(barStart + 4 * ppq - 16, st + Math.round(hit.dur * ppq));
                bassEv.push({ t: st, d: [0x92, bm, 98] });
                bassEv.push({ t: en, d: [0x82, bm, 0] });
            });
        } else {
            const en = barStart + 4 * ppq - 24;
            bassEv.push({ t: barStart, d: [0x92, bm, 98] });
            bassEv.push({ t: en, d: [0x82, bm, 0] });
        }
    });

    // Track 4 (Optional): Derived Layers (Octave Low + Diatonic 3rd, channel 3)
    const layerEv = [];
    if (hasLayers) {
        harmonyNotes.forEach(n => {
            const effStep = halfTime ? n.step * 2 : n.step;
            if (effStep >= totalBeats) return;
            const effDur = halfTime ? n.dur * 2 : n.dur;
            const effMidi = halfTime ? (n.midi >= 48 ? n.midi - 12 : n.midi) : n.midi;
            const offsetBeats = n.offset || 0;
            const st = Math.max(0, Math.min(loopTicks - 20, Math.round((effStep + offsetBeats) * ppq)));
            const rawEnd = st + Math.round(effDur * ppq) - 6;
            const en = Math.min(loopTicks, Math.max(st + 20, rawEnd));
            const vel = Math.max(20, Math.min(127, Math.round((n.velocity || 0.65) * 127)));
            layerEv.push({ t: st, d: [0x93, effMidi, vel] });
            layerEv.push({ t: en, d: [0x83, effMidi, 0] });
        });
    }

    const tracks = [
        ...header,
        ...tempoTrack,
        ...trackChunk(chordEv, 'heliot Chords'),
        ...trackChunk(melEv, 'heliot Melody'),
        ...trackChunk(bassEv, 'heliot Bass')
    ];
    if (hasLayers) {
        tracks.push(...trackChunk(layerEv, 'heliot Layers'));
    }
    return new Uint8Array(tracks);
}

export function getMidiFilename({ genre, vibe, key = 'C', scale = 'minor', chordsCount = 4, halfTime = false } = {}) {
    const rawTag = (vibe || genre || 'motif').toString().trim();
    const safeTag = rawTag.replace(/[^a-z0-9_-]/gi, '') || 'motif';
    const safeKey = (key || 'C').toString().trim() || 'C';
    const safeScale = (scale || 'minor').toString().trim() || 'minor';
    const barsPart = chordsCount > 4 ? `_${chordsCount}bars` : '';
    const htSuffix = halfTime ? '_halftime' : '';
    return `heliot_MOTIFLAB_${safeTag}_${safeKey}_${safeScale}${barsPart}${htSuffix}.mid`;
}
