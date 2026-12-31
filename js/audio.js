import { state } from './state.js';
import { getVibeSwing } from './theory.js';

function getTotalBars() {
    return Math.max(1, state.chords?.length || state.barCount || 4);
}

function getLoopBeats() {
    return getTotalBars() * 4;
}

function getLoopSubsteps() {
    return getTotalBars() * 16;
}

const LOOKAHEAD_SEC = 0.12;
const SCHED_INTERVAL_MS = 25;
const MAX_ACTIVE_VOICES = 24;

const SOUND_PRESETS = {
    guitar:  { type: 'sawtooth', subType: 'triangle', subRatio: 0.5, subAmp: 0.35, detune: 0, atk: 0.008, dec: 0.14, sus: 0.48, rel: 0.22, fHz: 2600, gain: 0.16 },
    keys:    { type: 'triangle', subType: 'sine',     subRatio: 2.0, subAmp: 0.24, detune: 4, atk: 0.012, dec: 0.22, sus: 0.52, rel: 0.28, fHz: 2400, gain: 0.20 },
    pluck:   { type: 'sawtooth', subType: null,       subRatio: 1.0, subAmp: 0,    detune: 0, atk: 0.006, dec: 0.12, sus: 0.26, rel: 0.15, fHz: 3200, gain: 0.18, pluckEnv: true },
    bell:    { type: 'sine',     subType: 'sine',     subRatio: 2.0, subAmp: 0.28, detune: 0, atk: 0.008, dec: 0.34, sus: 0.28, rel: 0.42, fHz: 5400, gain: 0.19 },
    pad:     { type: 'triangle', subType: 'triangle', subRatio: 1.0, subAmp: 0.85, detune: 6, atk: 0.075, dec: 0.25, sus: 0.72, rel: 0.50, fHz: 1650, gain: 0.16 },
    strings: { type: 'sawtooth', subType: 'sawtooth', subRatio: 1.0, subAmp: 0.85, detune: 8, atk: 0.060, dec: 0.20, sus: 0.74, rel: 0.42, fHz: 2100, gain: 0.13 }
};

// Precomputed MIDI -> Hz lookup table (MIDI 0..127)
const MIDI_FREQ = Float64Array.from({ length: 128 }, (_, m) => 440 * Math.pow(2, (m - 69) / 12));

let audioCtx = null;
let masterGain = null;
let masterFilter = null;
let masterComp = null;

const activeVoices = [];
const liveVoices = new Map();
let schedTimer = null;
let rafId = null;
let nextTime = 0;
let curSubStep = 0;
let pausedSubStep = 0;
let stepTimeline = [];
let frameListener = null;
let midiOutHook = null;
let midiStopHook = null;

export function setAudioFrameListener(fn) {
    frameListener = fn;
}

export function setMidiOutputHooks({ onNote, onStop }) {
    midiOutHook = onNote || null;
    midiStopHook = onStop || null;
}

export function ensureAudio() {
    if (!audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioCtx({ latencyHint: 'interactive' });

        masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(0.66, audioCtx.currentTime);

        masterFilter = audioCtx.createBiquadFilter();
        masterFilter.type = 'lowpass';
        masterFilter.Q.setValueAtTime(0.6, audioCtx.currentTime);

        masterComp = audioCtx.createDynamicsCompressor();
        masterComp.threshold.setValueAtTime(-12, audioCtx.currentTime);
        masterComp.knee.setValueAtTime(12, audioCtx.currentTime);
        masterComp.ratio.setValueAtTime(6, audioCtx.currentTime);
        masterComp.attack.setValueAtTime(0.002, audioCtx.currentTime);
        masterComp.release.setValueAtTime(0.16, audioCtx.currentTime);

        masterGain.connect(masterFilter);
        masterFilter.connect(masterComp);
        masterComp.connect(audioCtx.destination);
        updateMasterTone();
    }
    return audioCtx;
}

export async function unlockAudio() {
    const ctx = ensureAudio();
    if (ctx.state === 'suspended') {
        try {
            await ctx.resume();
        } catch {
            // Retries on next user gesture
        }
    }
    return ctx;
}

export function installAudioUnlock() {
    const unlock = () => {
        unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
}

export function updateMasterTone() {
    if (!audioCtx || !masterFilter) return;
    const isWarm = state.vibe === 'dreamy';
    const minHz = isWarm ? 360 : 550;
    const spanHz = isWarm ? 8600 : 12500;
    const freq = minHz + Math.pow(state.tone / 100, 1.85) * spanHz;
    masterFilter.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.02);
}

function buildVoiceNodes(midi, start, peak, cfg) {
    const safeMidi = Math.max(0, Math.min(127, Math.round(midi)));
    const baseFreq = MIDI_FREQ[safeMidi];
    const flt = audioCtx.createBiquadFilter();
    const env = audioCtx.createGain();
    const oscs = [];

    const osc1 = audioCtx.createOscillator();
    osc1.type = cfg.type;
    osc1.frequency.setValueAtTime(baseFreq, start);
    if (cfg.detune) osc1.detune.setValueAtTime(-cfg.detune, start);
    osc1.connect(flt);
    oscs.push(osc1);

    if (cfg.subType) {
        const osc2 = audioCtx.createOscillator();
        const subGain = audioCtx.createGain();
        osc2.type = cfg.subType;
        osc2.frequency.setValueAtTime(baseFreq * (cfg.subRatio || 1), start);
        if (cfg.detune) osc2.detune.setValueAtTime(cfg.detune, start);
        subGain.gain.setValueAtTime(cfg.subAmp ?? 0.35, start);
        osc2.connect(subGain);
        subGain.connect(flt);
        oscs.push(osc2);
    }

    flt.type = 'lowpass';
    flt.Q.setValueAtTime(0.7, start);
    flt.frequency.setValueAtTime(cfg.fHz, start);
    flt.connect(env);
    env.connect(masterGain);

    return { oscs, flt, env, peak: Math.max(0.0001, peak) };
}

function stealOldestVoiceIfNeeded(now) {
    if (activeVoices.length < MAX_ACTIVE_VOICES) return;
    const oldest = activeVoices.shift();
    if (!oldest) return;
    try {
        oldest.env.gain.cancelScheduledValues(now);
        if (oldest.start > now) {
            oldest.env.gain.setValueAtTime(0, now);
            oldest.oscs.forEach(o => { try { o.stop(oldest.start + 0.001); } catch {} });
        } else {
            oldest.env.gain.setValueAtTime(Math.max(0.00001, oldest.env.gain.value), now);
            oldest.env.gain.linearRampToValueAtTime(0, now + 0.012);
            oldest.oscs.forEach(o => { try { o.stop(now + 0.016); } catch {} });
        }
    } catch {}
}

function playSynthVoice(midi, time, durSec, peak, cfg) {
    const ctx = ensureAudio();
    const start = Math.max(ctx.currentTime, time);
    stealOldestVoiceIfNeeded(ctx.currentTime);

    const atk = Math.max(0.006, cfg.atk);
    const dec = Math.min(cfg.dec ?? 0.16, Math.max(0.02, durSec - atk));
    const susRatio = cfg.sus ?? 0.5;
    const rel = Math.max(0.04, cfg.rel);

    const { oscs, flt, env, peak: safePeak } = buildVoiceNodes(midi, start, peak, cfg);

    if (cfg.pluckEnv) {
        flt.frequency.setValueAtTime(Math.min(12000, cfg.fHz * 1.4), start);
        flt.frequency.exponentialRampToValueAtTime(Math.max(400, cfg.fHz * 0.32), start + atk + dec);
    }

    const endSus = Math.max(start + atk + dec + 0.005, start + durSec);
    const stopAt = endSus + rel;
    const sustainLevel = Math.max(0.00005, safePeak * susRatio);

    env.gain.setValueAtTime(0.00001, start);
    env.gain.linearRampToValueAtTime(safePeak, start + atk);
    env.gain.exponentialRampToValueAtTime(sustainLevel, start + atk + dec);
    env.gain.setValueAtTime(sustainLevel, endSus);
    env.gain.exponentialRampToValueAtTime(0.00005, stopAt - 0.008);
    env.gain.linearRampToValueAtTime(0, stopAt);

    const voice = { oscs, flt, env, start };
    activeVoices.push(voice);

    oscs[0].onended = () => {
        const idx = activeVoices.indexOf(voice);
        if (idx > -1) activeVoices.splice(idx, 1);
        oscs.forEach(o => { try { o.disconnect(); } catch {} });
        try { flt.disconnect(); env.disconnect(); } catch {}
    };

    oscs.forEach(o => {
        o.start(start);
        o.stop(stopAt + 0.015);
    });
}

export async function startLiveNote(midi, vel = 0.8) {
    const ctx = await unlockAudio();
    stopLiveNote(midi);

    const cfg = SOUND_PRESETS[state.sound] || SOUND_PRESETS.keys;
    const start = ctx.currentTime;
    const atk = Math.max(0.006, cfg.atk);
    const dec = cfg.dec ?? 0.16;
    const susRatio = cfg.sus ?? 0.5;
    const rel = Math.max(0.04, cfg.rel);
    const peak = cfg.gain * Math.max(0.1, Math.min(1, vel));

    const { oscs, flt, env, peak: safePeak } = buildVoiceNodes(midi, start, peak, cfg);
    const sustainLevel = Math.max(0.00005, safePeak * susRatio);

    env.gain.setValueAtTime(0.00001, start);
    env.gain.linearRampToValueAtTime(safePeak, start + atk);
    env.gain.exponentialRampToValueAtTime(sustainLevel, start + atk + dec);

    oscs.forEach(o => o.start(start));
    liveVoices.set(midi, { oscs, flt, env, rel });
}

export function stopLiveNote(midi) {
    const v = liveVoices.get(midi);
    if (!v || !audioCtx) return;
    liveVoices.delete(midi);

    const now = audioCtx.currentTime;
    const stopAt = now + Math.max(0.04, v.rel);
    try {
        v.env.gain.cancelScheduledValues(now);
        v.env.gain.setValueAtTime(Math.max(0.00001, v.env.gain.value), now);
        v.env.gain.exponentialRampToValueAtTime(0.00005, stopAt - 0.008);
        v.env.gain.linearRampToValueAtTime(0, stopAt);
        v.oscs[0].onended = () => {
            v.oscs.forEach(o => { try { o.disconnect(); } catch {} });
            try { v.flt.disconnect(); v.env.disconnect(); } catch {}
        };
        v.oscs.forEach(o => o.stop(stopAt + 0.015));
    } catch {}
}

export function killVoices() {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;

    // Also silence any sustained USB MIDI keyboard voices on panic/stop
    for (const midiKey of Array.from(liveVoices.keys())) {
        stopLiveNote(midiKey);
    }

    activeVoices.splice(0).forEach(({ oscs, flt, env, start }) => {
        try {
            env.gain.cancelScheduledValues(now);
            oscs[0].onended = () => {
                oscs.forEach(o => { try { o.disconnect(); } catch {} });
                try { flt.disconnect(); env.disconnect(); } catch {}
            };
            if (start > now) {
                env.gain.setValueAtTime(0, now);
                oscs.forEach(o => {
                    try { o.stop(start + 0.001); } catch {}
                });
            } else {
                env.gain.setValueAtTime(Math.max(0.00001, env.gain.value), now);
                env.gain.linearRampToValueAtTime(0, now + 0.018);
                oscs.forEach(o => {
                    try { o.stop(now + 0.024); } catch {}
                });
            }
        } catch {}
    });
}

export async function auditionChord(idx) {
    const ctx = await unlockAudio();
    const ch = state.chords[idx];
    if (!ch) return;

    const chordCfg = { type: 'triangle', atk: 0.018, dec: 0.25, sus: 0.6, rel: 0.32, fHz: 1800 };
    const bassCfg = { type: 'sine', atk: 0.010, dec: 0.18, sus: 0.65, rel: 0.18, fHz: 420 };
    ch.midiNotes.forEach((m, i) => {
        const strumSec = ch.strumOffsets && ch.strumOffsets[i] !== undefined
            ? ch.strumOffsets[i] * 0.5
            : i * 0.008;
        playSynthVoice(m, ctx.currentTime + strumSec, 0.72, 0.10, chordCfg);
    });
    playSynthVoice(Math.max(36, ch.rootMidi), ctx.currentTime, 0.7, 0.19, bassCfg);
}

export async function auditionNote(midi, vel = 0.8) {
    const ctx = await unlockAudio();
    const cfg = SOUND_PRESETS[state.sound] || SOUND_PRESETS.keys;
    playSynthVoice(midi, ctx.currentTime, 0.32, cfg.gain * vel, cfg);
}

function emitLiveMidi(channel, midi, velocityNorm, audioStartTime, durSec) {
    if (!midiOutHook || !audioCtx) return;
    const delayMs = Math.max(0, (audioStartTime - audioCtx.currentTime) * 1000);
    midiOutHook({
        channel,
        midi,
        velocity: Math.max(1, Math.min(127, Math.round(velocityNorm * 127))),
        delayMs,
        durationMs: Math.max(30, durSec * 1000)
    });
}

function scheduleSubStep(subIdx, t) {
    const totalBeats = getLoopBeats();
    const beatDur = 60 / state.bpm;
    const stepStart = subIdx * 0.25;
    const stepEnd = stepStart + 0.25;
    const swing = getVibeSwing(state.vibe, state.genre) * (state.humanize / 100);
    const barIdx = Math.floor(subIdx / 16);
    const relBarStep = stepStart - barIdx * 4;
    const ch = state.chords[barIdx];

    if (ch && state.tab !== 'melody') {
        if (subIdx % 16 === 0) {
            const chordCfg = { type: 'triangle', atk: 0.025, dec: 0.35, sus: 0.62, rel: 0.30, fHz: 1750 };
            const chordDur = beatDur * 3.85;
            ch.midiNotes.forEach((m, i) => {
                const strumDelay = ch.strumOffsets && ch.strumOffsets[i] !== undefined
                    ? ch.strumOffsets[i] * beatDur
                    : i * 0.005;
                const startAt = t + strumDelay;
                playSynthVoice(m, startAt, chordDur, 0.095, chordCfg);
                emitLiveMidi(0, m, 0.6, startAt, chordDur);
            });

            if (!Array.isArray(ch.bassHits) || !ch.bassHits.length) {
                const bassCfg = { type: 'sine', atk: 0.012, dec: 0.22, sus: 0.70, rel: 0.18, fHz: 420 };
                const bassDur = beatDur * 3.6;
                const bassMidi = Math.max(36, Math.min(47, ch.rootMidi));
                playSynthVoice(bassMidi, t, bassDur, 0.20, bassCfg);
                emitLiveMidi(2, bassMidi, 0.78, t, bassDur);
            }
        }

        if (Array.isArray(ch.bassHits) && ch.bassHits.length) {
            const bassCfg = { type: 'sine', atk: 0.010, dec: 0.16, sus: 0.68, rel: 0.16, fHz: 420 };
            const bassMidi = Math.max(36, Math.min(47, ch.rootMidi));
            ch.bassHits.forEach(hit => {
                if (hit.relStep >= relBarStep - 0.0001 && hit.relStep < relBarStep + 0.2499) {
                    const frac = Math.max(0, hit.relStep - relBarStep) * beatDur;
                    const at = Math.max(audioCtx.currentTime, t + frac);
                    const durSec = hit.dur * beatDur;
                    playSynthVoice(bassMidi, at, durSec, 0.21, bassCfg);
                    emitLiveMidi(2, bassMidi, 0.80, at, durSec);
                }
            });
        }
    }

    if (state.tab !== 'chords') {
        const cfg = SOUND_PRESETS[state.sound] || SOUND_PRESETS.keys;
        const mel = state.melody;
        const ht = state.halfTime;

        for (let i = 0; i < mel.length; i++) {
            const n = mel[i];
            const effStep = ht ? n.step * 2 : n.step;
            if (effStep >= totalBeats) continue;
            if (effStep < stepStart - 0.0001 || effStep >= stepEnd - 0.0001) continue;

            const isStraight16Off = Math.abs((effStep * 4) % 2 - 1) < 0.01 && Math.abs(effStep % 0.5 - 0.25) < 0.01;
            const swOff = isStraight16Off ? swing * beatDur * 0.04 : 0;
            const fracOffset = Math.max(0, effStep - stepStart) * beatDur;
            const clampedHuman = Math.max(-0.018, Math.min(0.018, n.offset || 0));
            const humanOffset = clampedHuman * beatDur;
            const at = Math.max(audioCtx.currentTime, t + swOff + fracOffset + humanOffset);
            const effMidi = ht ? (n.midi >= 60 ? n.midi - 12 : n.midi) : n.midi;
            const effDur = ht
                ? Math.max(0.14, n.dur * beatDur * 1.75)
                : Math.max(0.08, n.dur * beatDur * 0.88);
            playSynthVoice(effMidi, at, effDur, cfg.gain * n.velocity, cfg);
            emitLiveMidi(1, effMidi, n.velocity, at, effDur);
        }

        const layers = state.derivedHarmony || [];
        for (let i = 0; i < layers.length; i++) {
            const ln = layers[i];
            const effStep = ht ? ln.step * 2 : ln.step;
            if (effStep >= totalBeats) continue;
            if (effStep < stepStart - 0.0001 || effStep >= stepEnd - 0.0001) continue;

            const fracOffset = Math.max(0, effStep - stepStart) * beatDur;
            const clampedHuman = Math.max(-0.018, Math.min(0.018, ln.offset || 0));
            const humanOffset = clampedHuman * beatDur;
            const at = Math.max(audioCtx.currentTime, t + fracOffset + humanOffset);
            const effMidi = ht ? (ln.midi >= 48 ? ln.midi - 12 : ln.midi) : ln.midi;
            const effDur = ht
                ? Math.max(0.14, ln.dur * beatDur * 1.75)
                : Math.max(0.08, ln.dur * beatDur * 0.88);
            playSynthVoice(effMidi, at, effDur, cfg.gain * ln.velocity * 0.78, cfg);
            emitLiveMidi(3, effMidi, ln.velocity, at, effDur);
        }
    }
}

function runScheduler() {
    if (!state.isPlaying || !audioCtx) return;

    const totalSubsteps = getLoopSubsteps();
    curSubStep = curSubStep % totalSubsteps;

    if (nextTime < audioCtx.currentTime - 0.08) {
        nextTime = audioCtx.currentTime + 0.01;
    }

    while (nextTime < audioCtx.currentTime + LOOKAHEAD_SEC) {
        const subDur = (60 / state.bpm) * 0.25;
        stepTimeline.push({ subStep: curSubStep, time: nextTime, dur: subDur });
        if (stepTimeline.length > 48) stepTimeline.shift();

        scheduleSubStep(curSubStep, nextTime);
        nextTime += subDur;
        curSubStep = (curSubStep + 1) % totalSubsteps;
    }
}

function getCurrentPlayheadInfo() {
    const totalSubsteps = getLoopSubsteps();
    const clampedPaused = pausedSubStep % totalSubsteps;
    if (!audioCtx || !stepTimeline.length) {
        return { pct: (clampedPaused / totalSubsteps) * 100, subStep: clampedPaused };
    }
    const now = audioCtx.currentTime;
    let active = stepTimeline[0];
    for (let i = 0; i < stepTimeline.length; i++) {
        if (stepTimeline[i].time <= now) {
            active = stepTimeline[i];
        } else {
            break;
        }
    }
    const frac = Math.max(0, Math.min(1, (now - active.time) / Math.max(0.001, active.dur)));
    const exactStep = ((active.subStep % totalSubsteps) + frac) % totalSubsteps;
    return {
        pct: (exactStep / totalSubsteps) * 100,
        subStep: active.subStep % totalSubsteps
    };
}

function animateLoop() {
    if (!state.isPlaying || !audioCtx) return;
    const totalBars = getTotalBars();
    const { pct, subStep } = getCurrentPlayheadInfo();
    pausedSubStep = subStep;

    if (frameListener) {
        frameListener({
            playing: true,
            pct,
            bar: Math.min(totalBars - 1, Math.floor((pct / 100) * totalBars)),
            totalBars,
            time: audioCtx.currentTime
        });
    }
    rafId = requestAnimationFrame(animateLoop);
}

export async function startPlayback() {
    const ctx = await unlockAudio();
    killVoices();
    state.isPlaying = true;
    curSubStep = pausedSubStep % getLoopSubsteps();
    stepTimeline = [];
    nextTime = ctx.currentTime + 0.03;

    runScheduler();
    clearInterval(schedTimer);
    schedTimer = setInterval(runScheduler, SCHED_INTERVAL_MS);
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(animateLoop);
}

export function pausePlayback() {
    if (!state.isPlaying) return;
    const totalBars = getTotalBars();
    const totalSubsteps = totalBars * 16;
    if (audioCtx && stepTimeline.length) {
        pausedSubStep = getCurrentPlayheadInfo().subStep;
    }
    state.isPlaying = false;
    clearInterval(schedTimer);
    cancelAnimationFrame(rafId);
    killVoices();
    if (midiStopHook) midiStopHook();

    if (frameListener) {
        const clampedPaused = pausedSubStep % totalSubsteps;
        frameListener({
            playing: false,
            paused: true,
            pct: (clampedPaused / totalSubsteps) * 100,
            bar: Math.min(totalBars - 1, Math.floor((clampedPaused / totalSubsteps) * totalBars)),
            totalBars,
            time: audioCtx ? audioCtx.currentTime : 0
        });
    }
}

export function stopPlayback() {
    state.isPlaying = false;
    clearInterval(schedTimer);
    cancelAnimationFrame(rafId);
    killVoices();
    if (midiStopHook) midiStopHook();
    curSubStep = 0;
    pausedSubStep = 0;
    stepTimeline = [];

    if (frameListener) {
        frameListener({
            playing: false,
            paused: false,
            pct: 0,
            bar: -1,
            time: 0
        });
    }
}

export async function togglePlay() {
    if (state.isPlaying) {
        pausePlayback();
        return false;
    }
    await startPlayback();
    return true;
}

export function resetPlayheadPosition() {
    if (!state.isPlaying) {
        pausedSubStep = 0;
        curSubStep = 0;
        stepTimeline = [];
    }
}
