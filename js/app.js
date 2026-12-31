import { state, nextUid, loadSessionSnapshot, saveSessionSnapshot } from './state.js';
import { installAudioUnlock } from './audio.js';
import { generateCompositionData } from './theory.js';
import { initUI, renderAll, syncControlsFromState, syncDerivedLayersState } from './ui.js';

function bootstrap() {
    installAudioUnlock();
    initUI();
    if (loadSessionSnapshot()) {
        syncControlsFromState();
        syncDerivedLayersState();
        renderAll();
        return;
    }
    const { chords, melody, baseChords, baseMelody } = generateCompositionData(state, nextUid);
    state.chords = chords;
    state.melody = melody;
    state.baseChords = baseChords;
    state.baseMelody = baseMelody;
    saveSessionSnapshot();
    renderAll();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}
