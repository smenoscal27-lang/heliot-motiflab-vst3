import { state, nextUid } from './state.js';
import { installAudioUnlock } from './audio.js';
import { generateCompositionData } from './theory.js';
import { initUI, renderAll } from './ui.js';

function bootstrap() {
    installAudioUnlock();
    initUI();
    const { chords, melody, baseChords, baseMelody } = generateCompositionData(state, nextUid);
    state.chords = chords;
    state.melody = melody;
    state.baseChords = baseChords;
    state.baseMelody = baseMelody;
    renderAll();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}
