// Decoupled Local "Idea Fuel" Module (Zero external API / Zero network dependencies):
// 1. Live Web MIDI capture ring buffer (USB keyboard / loopMIDI)
// 2. Local Offline Audio Reference Analyzer (BPM + Key chromagram)

import { detectScaleFromPitchClasses } from './theory.js';

const MAX_SEED_NOTES = 16;
const midiSeedBuffer = [];

export function recordMidiSeedNote(midi, velocity = 0.8) {
    if (!Number.isFinite(midi)) return;
    midiSeedBuffer.push({
        midi: Math.max(24, Math.min(108, Math.round(midi))),
        velocity: Math.max(0.2, Math.min(1, velocity)),
        ts: Date.now()
    });
    if (midiSeedBuffer.length > MAX_SEED_NOTES) {
        midiSeedBuffer.shift();
    }
}

export function getMidiSeedNotes() {
    return midiSeedBuffer.map(n => ({ ...n }));
}

export function clearMidiSeedNotes() {
    midiSeedBuffer.length = 0;
}

// ================================================================
// LOCAL REFERENCE AUDIO ANALYSIS (BPM + Chromagram Key Detection)
// ================================================================
export async function analyzeReferenceAudioFile(file, audioCtx) {
    if (!file || !audioCtx) throw new Error('Audio input unavailable');
    const arrayBuf = await file.arrayBuffer();
    const audioBuf = await audioCtx.decodeAudioData(arrayBuf.slice(0));
    const sr = audioBuf.sampleRate;
    const ch0 = audioBuf.getChannelData(0);

    const maxSamples = Math.min(ch0.length, Math.floor(sr * 20));
    const hop = Math.max(256, Math.floor(sr * 0.02));
    const env = [];
    for (let i = 0; i < maxSamples; i += hop) {
        let sum = 0;
        const end = Math.min(maxSamples, i + hop);
        for (let j = i; j < end; j++) {
            const v = ch0[j];
            sum += v * v;
        }
        env.push(Math.sqrt(sum / Math.max(1, end - i)));
    }

    const flux = env.map((v, i) => (i > 0 ? Math.max(0, v - env[i - 1]) : 0));
    const fps = sr / hop;
    const minLag = Math.max(1, Math.round((60 / 172) * fps));
    const maxLag = Math.min(flux.length - 1, Math.round((60 / 70) * fps));

    let bestLag = Math.round((60 / 120) * fps);
    let bestCorr = -1;
    for (let lag = minLag; lag <= maxLag; lag++) {
        let corr = 0;
        for (let i = 0; i < flux.length - lag; i++) {
            corr += flux[i] * flux[i + lag];
        }
        if (corr > bestCorr) {
            bestCorr = corr;
            bestLag = lag;
        }
    }
    let bpm = Math.round((60 * fps) / Math.max(1, bestLag));
    while (bpm < 72) bpm *= 2;
    while (bpm > 172) bpm = Math.round(bpm / 2);

    const winLen = Math.min(maxSamples, Math.floor(sr * 2.5));
    const pcEnergy = new Array(12).fill(0);
    for (let m = 48; m <= 71; m++) {
        const freq = 440 * Math.pow(2, (m - 69) / 12);
        const omega = (2 * Math.PI * freq) / sr;
        let re = 0;
        let im = 0;
        const step = 4;
        for (let n = 0; n < winLen; n += step) {
            const s = ch0[n];
            re += s * Math.cos(omega * n);
            im -= s * Math.sin(omega * n);
        }
        pcEnergy[m % 12] += Math.hypot(re, im);
    }

    const weightedPCs = [];
    const maxE = Math.max(...pcEnergy, 0.0001);
    pcEnergy.forEach((e, pc) => {
        const count = Math.round((e / maxE) * 6);
        for (let k = 0; k < count; k++) weightedPCs.push(pc);
    });
    const detected = detectScaleFromPitchClasses(weightedPCs.length ? weightedPCs : [4, 7, 11]);

    return {
        fileName: file.name,
        bpm: Math.max(60, Math.min(180, bpm)),
        key: detected.key,
        scale: detected.scale
    };
}
