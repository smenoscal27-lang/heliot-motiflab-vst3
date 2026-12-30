// Web MIDI API controller: physical MIDI IN keyboards/pads + Live MIDI OUT (e.g. loopMIDI -> FL Studio)

let midiAccess = null;
let selectedInputId = 'all';
let selectedOutputId = 'none';

let statusCallback = null;
let noteOnCallback = null;
let noteOffCallback = null;

const pendingTimers = new Set();
const activeOutNotes = new Set(); // "ch:midi"

function clearTimersAndActiveNotes() {
    pendingTimers.forEach(id => clearTimeout(id));
    pendingTimers.clear();

    const out = getSelectedOutput();
    if (out) {
        activeOutNotes.forEach(key => {
            const [chStr, midiStr] = key.split(':');
            try {
                out.send([0x80 | Number(chStr), Number(midiStr), 0]);
            } catch {}
        });
        [0, 1, 2].forEach(ch => {
            try {
                out.send([0xb0 | ch, 123, 0]); // CC 123 All Notes Off
            } catch {}
        });
    }
    activeOutNotes.clear();
}

function getSelectedOutput() {
    if (!midiAccess || selectedOutputId === 'none') return null;
    return midiAccess.outputs.get(selectedOutputId) || null;
}

function handleMidiMessage(event) {
    const data = event.data;
    if (!data || data.length < 2) return;
    const status = data[0] & 0xf0;
    const midi = data[1];
    const vel = data.length > 2 ? data[2] : 0;

    if (status === 0x90 && vel > 0) {
        if (noteOnCallback) noteOnCallback(midi, vel / 127);
    } else if (status === 0x80 || (status === 0x90 && vel === 0)) {
        if (noteOffCallback) noteOffCallback(midi);
    }
}

function bindInputListeners() {
    if (!midiAccess) return;
    for (const input of midiAccess.inputs.values()) {
        const shouldListen = selectedInputId === 'all' || input.id === selectedInputId;
        input.onmidimessage = shouldListen ? handleMidiMessage : null;
    }
}

export function getWebMidiStatus() {
    if (!midiAccess) {
        return {
            supported: typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function',
            inputs: [],
            outputs: [],
            selectedInputId: 'none',
            selectedOutputId: 'none',
            summaryText: 'Sin dispositivos MIDI'
        };
    }

    const inputs = Array.from(midiAccess.inputs.values()).map(i => ({
        id: i.id,
        name: i.name || 'MIDI Input'
    }));
    const outputs = Array.from(midiAccess.outputs.values()).map(o => ({
        id: o.id,
        name: o.name || 'MIDI Output'
    }));

    if (selectedInputId !== 'none' && selectedInputId !== 'all' && !inputs.some(i => i.id === selectedInputId)) {
        selectedInputId = inputs.length ? 'all' : 'none';
    }
    if (selectedOutputId !== 'none' && !outputs.some(o => o.id === selectedOutputId)) {
        selectedOutputId = 'none';
    }

    const activeOut = outputs.find(o => o.id === selectedOutputId);
    let summaryText = 'Sin dispositivos MIDI';
    if (inputs.length || outputs.length) {
        const inPart = inputs.length ? `${inputs.length} IN` : '0 IN';
        const outPart = activeOut ? activeOut.name : `${outputs.length} OUT`;
        summaryText = `MIDI: ${inPart} • ${outPart}`;
    }

    return {
        supported: true,
        inputs,
        outputs,
        selectedInputId,
        selectedOutputId,
        summaryText
    };
}

function notifyStatus() {
    bindInputListeners();
    if (statusCallback) statusCallback(getWebMidiStatus());
}

export function setSelectedMidiInput(id) {
    selectedInputId = id || 'none';
    notifyStatus();
}

export function setSelectedMidiOutput(id) {
    clearTimersAndActiveNotes();
    selectedOutputId = id || 'none';
    notifyStatus();
}

export function sendLiveMidiNote({ channel = 1, midi, velocity = 96, delayMs = 0, durationMs = 250 }) {
    const out = getSelectedOutput();
    if (!out) return;

    const ch = Math.max(0, Math.min(15, channel));
    const note = Math.max(0, Math.min(127, Math.round(midi)));
    const vel = Math.max(1, Math.min(127, Math.round(velocity)));
    const key = `${ch}:${note}`;

    const triggerOn = () => {
        const target = getSelectedOutput();
        if (!target) return;
        try {
            target.send([0x90 | ch, note, vel]);
            activeOutNotes.add(key);
        } catch {}
    };

    const triggerOff = () => {
        const target = getSelectedOutput();
        activeOutNotes.delete(key);
        if (!target) return;
        try {
            target.send([0x80 | ch, note, 0]);
        } catch {}
    };

    if (delayMs <= 4) {
        triggerOn();
    } else {
        const onTimer = setTimeout(() => {
            pendingTimers.delete(onTimer);
            triggerOn();
        }, delayMs);
        pendingTimers.add(onTimer);
    }

    const offTimer = setTimeout(() => {
        pendingTimers.delete(offTimer);
        triggerOff();
    }, delayMs + Math.max(25, durationMs));
    pendingTimers.add(offTimer);
}

export function stopAllLiveMidi() {
    clearTimersAndActiveNotes();
}

export async function refreshWebMIDI() {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
        midiAccess = null;
        notifyStatus();
        return getWebMidiStatus();
    }

    try {
        midiAccess = await navigator.requestMIDIAccess({ sysex: false });
        midiAccess.onstatechange = () => notifyStatus();
        if (midiAccess.inputs.size > 0 && selectedInputId === 'none') {
            selectedInputId = 'all';
        } else if (midiAccess.inputs.size === 0) {
            selectedInputId = 'none';
        }
    } catch {
        midiAccess = null;
    }

    notifyStatus();
    return getWebMidiStatus();
}

export async function initWebMIDI({ onDevicesChange, onNoteOn, onNoteOff } = {}) {
    statusCallback = onDevicesChange || null;
    noteOnCallback = onNoteOn || null;
    noteOffCallback = onNoteOff || null;
    return refreshWebMIDI();
}
