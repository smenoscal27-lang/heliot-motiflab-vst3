# ROADMAP_VST3 — Port de `heliot — MOTIFLAB` a Plugin VST3 Nativo (C++20 / JUCE 8)

## 1. Por qué FL Studio requiere un `.vst3` compilado
FL Studio escanea `C:\Program Files\Common Files\VST3` buscando paquetes nativos **VST3** (en Windows x64, una carpeta `heliot MOTIFLAB.vst3\Contents\x86_64-win\heliot MOTIFLAB.vst3`, que es una DLL nativa compilada con el SDK VST3 y ABI de C++). Los archivos web (`index.html`, `css/`, `js/`) no pueden cargarse directamente como plugin VST3 dentro del rack de FL Studio; mientras tanto, la versión web actual se comunica en vivo con FL Studio mediante **Web MIDI API** (`loopMIDI`) o exportación `.mid` Tipo 1.

La arquitectura web actual mantiene la lógica pura de música y MIDI completamente aislada del navegador (`js/theory.js` y `js/midi.js` sin DOM, `window` ni `localStorage`) para portarla 1:1 a **C++20 con JUCE 8 y CMake**.

---

## 2. Mapeo directo: Módulos Web → C++20 / JUCE 8

| Módulo Web Actual | Equivalente C++ / JUCE | Responsabilidad |
|---|---|---|
| [js/state.js](file:///d:/Escritorio/vst3%20melodias/js/state.js) | `juce::AudioProcessorValueTreeState` (APVTS) + `PatternState` | Parámetros automatizables en FL Studio (`tone`, `humanize`, `density`, `space`, `halfTime`, `genre`, `key`, `scale`, `vibe`, `structure`, `sound`) y pila `Undo`/`Redo` (`juce::UndoManager`). |
| [js/theory.js](file:///d:/Escritorio/vst3%20melodias/js/theory.js) | `heliot::TheoryEngine` (`TheoryEngine.hpp/.cpp`) | Motor puro con ADN urbano de FL Studio (Reggaetón `minor add2`/`VI–i`/`1-7-4`, Dembow, Trap, UK/NY Drill sin 3ª / `sus4`, Pluggnb 7ª/9ª, Afrobeats `3-3-2`, Trapsoul), los 12 presets (`PRESETS` + `NEW_PRESETS` con `fxAction`) y herramientas del Piano Roll: `Alt+U` Chop (`1/8`–`1/32` + Gate), `Alt+A` Arpegiador, `Alt+Y` Flip/Reverse, `Alt+S` Strum, `Alt+R` Randomize y `Quantize`. |
| [js/midi.js](file:///d:/Escritorio/vst3%20melodias/js/midi.js) | `heliot::MidiExporter` (`MidiExporter.hpp/.cpp`) | Exportación `.mid` Tipo 1 (`Tempo` 4/4, `heliot Chords` con `strumOffsets`, `heliot Melody` listo para SliceX, `heliot Bass` evolutivo) + *Drag & Drop* directo hacia FL Studio con `juce::DragAndDropContainer::performExternalDragDropOfFiles`. |
| [js/audio.js](file:///d:/Escritorio/vst3%20melodias/js/audio.js) | `heliot::SynthEngine` (`juce::Synthesiser` + `juce::dsp`) | Síntesis polifónica de los 6 timbres (`Guitar Lead`, `Keys`, `Pluck`, `Bell`, `Pad`, `Strings`), envolventes `juce::ADSR` sin clics, filtro paso bajo ligado a `TONE` (curva *underwater* para Trapsoul/R&B) y compresor master. |
| [js/webmidi.js](file:///d:/Escritorio/vst3%20melodias/js/webmidi.js) | `AudioProcessor::processBlock` (`juce::MidiBuffer`) + `juce::MidiInput` | En VST3 nativo, la entrada de teclado USB y la salida MIDI en vivo hacia otros plugins de FL Studio pasan directamente por `juce::MidiBuffer` dentro de `processBlock` (sin necesidad de `loopMIDI`). |
| [js/freesound.js](file:///d:/Escritorio/vst3%20melodias/js/freesound.js) | `heliot::SampleBrowser` (`juce::URL` + `juce::AudioFormatManager`) | Buscador asíncrono en Freesound API v2 con caché local, preescucha mediante `juce::AudioTransportSource` y capa de textura/one-shot mezclada en el motor DSP. |
| [js/ui.js](file:///d:/Escritorio/vst3%20melodias/js/ui.js) + [css/styles.css](file:///d:/Escritorio/vst3%20melodias/css/styles.css) | `HeliotEditor` (`juce::AudioProcessorEditor`) | Interfaz nativa con `juce::LookAndFeel_V4` (carbón `#0f1012`, lima `#cbe05e`, púrpura `#9d75f0`, marfil `#f0efe9` y collage) o `juce::WebBrowserComponent` (WebView2) conectado a APVTS. |

---

## 3. Estructura de proyecto recomendada (CMake + JUCE 8)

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
    │   ├── TheoryTypes.hpp         # NoteEvent, ChordData, GenreDNA, FxAction
    │   ├── TheoryEngine.hpp/.cpp   # Port directo 1:1 de js/theory.js
    │   └── MidiExporter.hpp/.cpp   # Port directo 1:1 de js/midi.js (Type 1 + Drag&Drop)
    ├── audio/
    │   ├── SynthVoice.hpp/.cpp     # Osciladores + ADSR por preset
    │   ├── TexturePlayer.hpp/.cpp  # Capa de texturas / one-shots (Freesound)
    │   └── MasterChain.hpp/.cpp    # Tone LowPass + Limiter/Compressor
    ├── samples/
    │   └── FreesoundClient.hpp/.cpp# Cliente REST async fuera del hilo de audio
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

## 4. Requisitos clave en tiempo real (FL Studio / Audio Thread)

1. **Sincronía con el transporte de FL Studio (`AudioPlayHead`)**:
   - En `PluginProcessor::processBlock`, leer `getPlayHead()->getPosition()` para obtener BPM del host, `isPlaying` y `ppqPosition` (posición exacta en *beats* de `0` a `16` en bucle), logrando precisión *sample-accurate*.
2. **MIDI Out en tiempo real al wrapper de FL Studio**:
   - Habilitar `IS_SYNTH TRUE`, `NEEDS_MIDI_INPUT TRUE` y `NEEDS_MIDI_OUTPUT TRUE` en `juce_add_plugin` para enrutar `Chords`, `Melody` y `Bass` por puerto MIDI virtual a Serum, Omnisphere o FL Keys.
3. **Seguridad de hilos (*Lock-Free*)**:
   - `TheoryEngine` genera `std::vector<NoteEvent>` en el hilo de UI; se publica hacia `processBlock` mediante doble búfer atómico sin asignaciones ni mutex bloqueantes en el hilo de audio.
4. **Drag & Drop directo al Channel Rack / Piano Roll**:
   - `MidiExporter` escribe temporalmente el `.mid` Tipo 1 en `File::getSpecialLocation(File::tempDirectory)` y ejecuta `performExternalDragDropOfFiles(...)`.

---

## 5. `CMakeLists.txt` base

```cmake
cmake_minimum_required(VERSION 3.22)
project(heliot_motiflab VERSION 1.2.0)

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
    src/audio/TexturePlayer.cpp
    src/audio/MasterChain.cpp
    src/samples/FreesoundClient.cpp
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

---

## 6. Compilación e instalación en Windows (FL Studio)

1. **Requisitos**: Visual Studio 2022 (Desktop development with C++), CMake >= 3.22 y JUCE 8.
2. **Compilar en Release (x64)**:
   ```powershell
   cmake -B build -G "Visual Studio 17 2022" -A x64
   cmake --build build --config Release --target heliot_VST3
   ```
3. **Instalar el binario `.vst3`**:
   Copiar `build\heliot_artefacts\Release\VST3\heliot MOTIFLAB.vst3` a:
   ```text
   C:\Program Files\Common Files\VST3\heliot MOTIFLAB.vst3
   ```
4. **Escanear en FL Studio**:
   Abrir `Options → Manage Plugins → Find installed plugins` y marcar `heliot MOTIFLAB`.
