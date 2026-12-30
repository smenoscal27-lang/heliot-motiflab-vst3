# Heliot Motiflab — Build nativo VST3 (JUCE 8.0.4 + WebView2)

Este directorio empaqueta la interfaz web retro floral (`index.html`, `css/`, `js/`, `assets/heliot_skin_bg.jpg` y `assets/heliot_intro_muted.mp4`) como un plugin nativo **`.vst3`** y app **Standalone** sin depender de `localhost:8080`.

## Requisitos en Windows (x64)
1. **Visual Studio 2022** con la carga de trabajo **Desarrollo para el escritorio con C++** (`MSVC x64`, `Windows SDK`).
2. **CMake 3.22+** en el `PATH` (incluido con Visual Studio o desde `cmake.org`).
3. **Microsoft Edge WebView2 Runtime** (ya instalado en Windows 11 / verificado en este equipo).
4. Acceso a Git/internet la primera vez para descargar **JUCE 8.0.4** vía `FetchContent`, o pasar `-JuceDir C:\ruta\a\JUCE`.

## Compilar e instalar en FL Studio
Abre **Developer PowerShell for VS 2022** (como Administrador si vas a instalar con `-Install`) en la raíz del proyecto:

```powershell
# Compilar VST3 + Standalone
.\vst3\build_windows.ps1

# Compilar e instalar directamente en C:\Program Files\Common Files\VST3
.\vst3\build_windows.ps1 -Install
```

O manualmente con CMake:

```powershell
cmake -S vst3 -B vst3/build -A x64
cmake --build vst3/build --config Release --target HeliotMotiflab_VST3 HeliotMotiflab_Standalone --parallel
Copy-Item -Recurse -Force "vst3\build\HeliotMotiflab_artefacts\Release\VST3\Heliot Motiflab.vst3" "C:\Program Files\Common Files\VST3\"
```

Luego abre **FL Studio → Options → Manage plugins → Find installed plugins** para escanear `Heliot Motiflab.vst3`.

## Qué incluye el puente nativo
- **`processBlock` real-time-safe:** cola lock-free `juce::AbstractFifo` (sin allocations ni locks en el hilo de audio).
- **Transporte del DAW:** sincroniza `BPM` / estado de reproducción del host hacia la interfaz (`hostTransport`).
- **MIDI en vivo (`MidiBuffer`):** `window.heliotNative.sendMidiNote(...)` envía notas al host.
- **Drag-out real de `.mid` (`Alt + Q`):** intercepta el chip `#drag-midi-chip`, escribe el `.mid` Tipo 1 temporal y dispara `performExternalDragDropOfFiles` hacia FL Studio o el Escritorio (con diálogo de guardado de respaldo `saveMidiDialog`).
- **Recursos embebidos offline:** `HeliotWebAssets` (`BinaryData`) servido desde `withResourceProvider(...)` sin servidor externo.
