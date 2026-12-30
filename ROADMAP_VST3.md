# ROADMAP_VST3 — Port de `heliot — MOTIFLAB` a Plugin VST3 Nativo (C++20 / JUCE 8)

## 1. Por qué FL Studio requiere un `.vst3` compilado
FL Studio escanea `C:\Program Files\Common Files\VST3` buscando paquetes nativos **VST3** (en Windows x64, una carpeta `heliot MOTIFLAB.vst3\Contents\x86_64-win\heliot MOTIFLAB.vst3`, que es una DLL nativa compilada con el SDK VST3 y ABI de C++). Los archivos web (`index.html`, `css/`, `js/`) no pueden cargarse directamente como plugin VST3 dentro del rack de FL Studio; mientras tanto, la versión web actual se comunica en vivo con FL Studio mediante **Web MIDI API** (`loopMIDI`) o exportación/arrastre `.mid` Tipo 1 (`Alt+Q` Drag-Out).

La arquitectura web mantiene la lógica pura de teoría, gramática rítmica urbana y codificación MIDI completamente aislada del navegador ([js/theory.js](file:///d:/Escritorio/vst3%20melodias/js/theory.js) y [js/midi.js](file:///d:/Escritorio/vst3%20melodias/js/midi.js) sin DOM, `window` ni `localStorage`) para portarla 1:1 a **C++20 con JUCE 8 y CMake**.

---

## 2. Mapeo directo: Módulos Web → C++20 / JUCE 8

| Módulo Web Actual | Equivalente C++ / JUCE | Responsabilidad |
|---|---|---|
| [js/state.js](file:///d:/Escritorio/vst3%20melodias/js/state.js) | `juce::AudioProcessorValueTreeState` (APVTS) + `PatternState` | Parámetros automatizables (`key`, `scale`, `vibe`, `sound`, `structure`, `sectionMode`, `barCount`, `tone`, `humanize`, `density`, `space`, `halfTime`, `layers`) y pila `Undo`/`Redo` (`juce::UndoManager`). |
| [js/theory.js](file:///d:/Escritorio/vst3%20melodias/js/theory.js) | `heliot::TheoryEngine` (`TheoryEngine.hpp/.cpp`) | Motor puro sin IA: reglas deterministas de la *Guía Maestra de Melodías del Género Urbano*, gramática rítmica en 16 semicorcheas, separación pitch/ritmo (`RHYTHM_PRESETS`), contraste de secciones, capas derivadas (`-8va`, `+3ª`, `808 GAP`), progresiones largas (> 10 acordes) y edición (`Alt+U` Chop, `Alt+A` Arp, `Alt+Y` Flip, `Alt+S` Strum, `Quantize`). |
| [js/midi.js](file:///d:/Escritorio/vst3%20melodias/js/midi.js) | `heliot::MidiExporter` (`MidiExporter.hpp/.cpp`) | Exportación `.mid` Tipo 1 multipista (`Tempo` 4/4, `heliot Chords` con `strumOffsets`, `heliot Melody`, `heliot Bass` con huecos `808 GAP`, y pista opcional `heliot Layers`) + *Drag & Drop* hacia FL Studio con `juce::DragAndDropContainer::performExternalDragDropOfFiles`. |
| [js/audio.js](file:///d:/Escritorio/vst3%20melodias/js/audio.js) | `heliot::SynthEngine` (`juce::Synthesiser` + `juce::dsp`) | Síntesis polifónica de los 6 timbres (`Guitar Lead`, `Keys`, `Pluck`, `Bell`, `Pad`, `Strings`), envolventes `juce::ADSR` sin clics, filtro paso bajo ligado a `TONE` y compresor master. |
| [js/webmidi.js](file:///d:/Escritorio/vst3%20melodias/js/webmidi.js) + [js/idea_fuel.js](file:///d:/Escritorio/vst3%20melodias/js/idea_fuel.js) | `AudioProcessor::processBlock` (`juce::MidiBuffer`) + `IdeaSeedAnalyzer` | Captura de notas MIDI en vivo, análisis local de audio de referencia (autocorrelación BPM + cromagrama Key) y enrutamiento MIDI en tiempo real por `juce::MidiBuffer`. |
| [js/ui.js](file:///d:/Escritorio/vst3%20melodias/js/ui.js) + [js/i18n.js](file:///d:/Escritorio/vst3%20melodias/js/i18n.js) + [css/styles.css](file:///d:/Escritorio/vst3%20melodias/css/styles.css) | `HeliotEditor` (`juce::AudioProcessorEditor`) | Interfaz ES/EN con paleta `#0f1012` / `#cbe05e` / `#9d75f0` / `#f0efe9`, atajos reasignables, carril de acordes horizontal (> 10 compases) y Piano Roll con zoom sincronizado. |

---

## 3. Espejo C++20 / JUCE de las Reglas de la Guía Maestra Urbana

Las reglas deterministas implementadas en [js/theory.js](file:///d:/Escritorio/vst3%20melodias/js/theory.js) se portan directamente a structs y funciones puras sin memoria dinámica en el hilo de audio:

1. **Rango Cantable y Contorno (`heliot::UrbanRangeRules`)**:
   - `spanLimit`: 7–12 semitonos (5ª justa a 1 octava según sección).
   - Penalización de saltos consecutivos `>= 5` semitonos (recuperación por grado conjunto contrario).
   - Anclaje de notas guía en tiempos fuertes (`3ª`, `5ª`, `7ª`/`9ª`) y roces de 2ª menor estrictamente dentro de la escala activa (`scalePCs`).
2. **Gramática Rítmica en 16 Semicorcheas (`heliot::UrbanRhythmGrammar`)**:
   - `std::array<bool, 16>` para células `3-3-2 / Dembow`, `Anacrusa sincopada`, `Chanteo`, `Pre-Coro espaciado`, `Post-Coro hipnótico`, `Silencio estratégico` y `Triplet Flow`.
   - Separación pitch/ritmo (`applyRhythmPreset`, `randomizeMelodyRhythm`) operando sobre `std::vector<NoteEvent>` sin perder contorno armónico.
3. **Secciones y Capas Derivadas (`heliot::SectionEngine` & `heliot::LayerBuilder`)**:
   - `SectionProfile` (`Intro`, `Verse`, `PreChorus`, `Chorus A-A'-B-A`, `PostChorus`) modulando registro, `densityMul`, `monotoneBias` y `sustainMul`.
   - `DerivedLayers`: `-8va` (`midi - 12`), `+3ª` diatónica (+2 grados de escala) y `808 GAP` (silencio de bajo antes del drop).

---

## 4. Estructura de proyecto recomendada (CMake + JUCE 8)

```text
heliot-vst3/
├── CMakeLists.txt
├── third_party/
│   └── JUCE/                       # Submódulo oficial JUCE 8
├── assets/
│   ├── fonts/                      # SpaceGrotesk, JetBrainsMono, PermanentMarker
│   └── collage/                    # SVGs (busto, códigos de barras, globo, florales)
└── src/
    ├── core/
    │   ├── TheoryTypes.hpp         # NoteEvent, ChordData, SectionProfile, UrbanGrammar16
    │   ├── TheoryEngine.hpp/.cpp   # Port directo 1:1 de js/theory.js
    │   └── MidiExporter.hpp/.cpp   # Port directo 1:1 de js/midi.js (Type 1 + Drag&Drop)
    ├── audio/
    │   ├── SynthVoice.hpp/.cpp     # Osciladores + ADSR por preset
    │   └── MasterChain.hpp/.cpp    # Tone LowPass + Limiter/Compressor
    ├── plugin/
    │   ├── PluginProcessor.hpp/.cpp
    │   └── PluginEditor.hpp/.cpp
    └── ui/
        ├── HeliotLookAndFeel.hpp/.cpp
        ├── RotaryKnob.hpp/.cpp
        ├── PianoRollComponent.hpp/.cpp
        └── VelocityLane.hpp/.cpp
```

---

## 5. Requisitos clave en tiempo real (FL Studio / Audio Thread)

1. **Sincronía con el transporte de FL Studio (`AudioPlayHead`)**:
   - Leer `getPlayHead()->getPosition()` en `processBlock` para obtener BPM del host, `isPlaying` y `ppqPosition` en bucle dinámico (`totalBars * 4` beats).
2. **MIDI Out en tiempo real al wrapper de FL Studio**:
   - Habilitar `IS_SYNTH TRUE`, `NEEDS_MIDI_INPUT TRUE` y `NEEDS_MIDI_OUTPUT TRUE` en `juce_add_plugin` para enviar `Chords`, `Melody`, `Bass` y `Layers` directamente por `juce::MidiBuffer`.
3. **Seguridad de hilos (*Lock-Free*)**:
   - `TheoryEngine` genera notas en el hilo de UI y las publica hacia `processBlock` mediante doble búfer atómico sin asignaciones ni mutex bloqueantes.
4. **Drag & Drop directo al Channel Rack / Piano Roll**:
   - `MidiExporter` escribe temporalmente el `.mid` Tipo 1 en `File::getSpecialLocation(File::tempDirectory)` y ejecuta `performExternalDragDropOfFiles(...)`.

---

## 6. `CMakeLists.txt` base e instalación en Windows

```cmake
cmake_minimum_required(VERSION 3.22)
project(heliot_motiflab VERSION 1.3.0)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_subdirectory(third_party/JUCE)

juce_add_plugin(heliot
    COMPANY_NAME "heliot"
    PLUGIN_MANUFACTURER_CODE Hlio
    PLUGIN_CODE Hml1
    FORMATS VST3 Standalone
    PRODUCT_NAME "heliot MOTIFLAB"
    IS_SYNTH TRUE
    NEEDS_MIDI_INPUT TRUE
    NEEDS_MIDI_OUTPUT TRUE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    COPY_PLUGIN_AFTER_BUILD FALSE
)

target_sources(heliot PRIVATE
    src/core/TheoryEngine.cpp
    src/core/MidiExporter.cpp
    src/audio/SynthVoice.cpp
    src/audio/MasterChain.cpp
    src/plugin/PluginProcessor.cpp
    src/plugin/PluginEditor.cpp
)

target_link_libraries(heliot PRIVATE
    juce::juce_audio_utils
    juce::juce_dsp
    juce::juce_gui_extra
PUBLIC
    juce::juce_recommended_config_flags
    juce::juce_recommended_lto_flags
    juce::juce_recommended_warning_flags
)
```

```powershell
cmake -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target heliot_VST3
# Copiar build\heliot_artefacts\Release\VST3\heliot MOTIFLAB.vst3 a:
# C:\Program Files\Common Files\VST3\heliot MOTIFLAB.vst3
```
