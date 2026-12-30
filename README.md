# heliot — MOTIFLAB Melody Generator

Generador modular de progresiones de acordes y melodías con estética VST3 grunge/collage, motor **Web Audio API**, **Web MIDI API** (IN/OUT en vivo hacia FL Studio vía `loopMIDI`), buscador de texturas con **Freesound API v2** y exportación multipista `.mid` Tipo 1.

## Demo en vivo (GitHub Pages)
- **URL:** https://smenoscal27-lang.github.io/heliot-motiflab-vst3/

## Características principales
- **16 géneros con ADN rítmico y armónico** (Reggaetón Tainy/Sky, Dembow, Trap, UK/NY Drill, Pluggnb, Afrobeats 3-3-2, R&B/Trapsoul *underwater*, Lo-Fi, House, Synthwave, Rock, Pop, Blues, Jazz, Bolero).
- **12 presets integrados** (incluyendo 6 presets con `fxAction` automático de `Chop` o `Arp`).
- **Piano Roll interactivo y Velocity:** herramientas Select, Draw, Erase, Quantize, `Alt+U` Chop (`1/8`–`1/32` + Gate), `Alt+A` Arpegiador, `Alt+Y` Flip/Reverse, `Alt+S` Strum, `Alt+R` Randomize, `Half-Time (0.5x)` y `Undo`/`Redo`.
- **Web MIDI IN/OUT en vivo** y **exportación `.mid` Tipo 1** (`Tempo`, `heliot Chords`, `heliot Melody`, `heliot Bass`).
- **Freesound API v2 (`SAMPLES`)** con token guardado en `localStorage`, preescucha MP3 y capa de textura sincronizada.

## Ejecutar en local
Por usar ES Modules (`<script type="module">`), sírvelo desde HTTP local:

```powershell
python -m http.server 8080
```

Luego abre `http://localhost:8080` en Chrome o Edge.

## Futuro plugin nativo `.vst3`
Consulta [ROADMAP_VST3.md](ROADMAP_VST3.md) para la arquitectura de portado del motor puro (`js/theory.js`, `js/midi.js`) a **C++20 / JUCE 8 + CMake**.
