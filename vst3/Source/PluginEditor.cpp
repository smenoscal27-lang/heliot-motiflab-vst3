#include "PluginEditor.h"
#include "BinaryData.h"

namespace
{
juce::String getMimeTypeForPath (const juce::String& path)
{
    const auto lower = path.toLowerCase();
    if (lower.endsWith (".html")) return "text/html; charset=utf-8";
    if (lower.endsWith (".css"))  return "text/css; charset=utf-8";
    if (lower.endsWith (".js"))   return "text/javascript; charset=utf-8";
    if (lower.endsWith (".json")) return "application/json; charset=utf-8";
    if (lower.endsWith (".jpg") || lower.endsWith (".jpeg")) return "image/jpeg";
    if (lower.endsWith (".png"))  return "image/png";
    if (lower.endsWith (".svg"))  return "image/svg+xml";
    if (lower.endsWith (".mp4"))  return "video/mp4";
    return "application/octet-stream";
}

const char* findBinaryResource (const juce::String& cleanPath, int& dataSize)
{
    struct Entry { const char* url; const char* symbol; };
    static constexpr Entry kTable[] = {
        { "/index.html",                    "index_html" },
        { "/css/styles.css",                "styles_css" },
        { "/js/app.js",                     "app_js" },
        { "/js/audio.js",                   "audio_js" },
        { "/js/i18n.js",                    "i18n_js" },
        { "/js/idea_fuel.js",               "idea_fuel_js" },
        { "/js/midi.js",                    "midi_js" },
        { "/js/state.js",                   "state_js" },
        { "/js/theory.js",                  "theory_js" },
        { "/js/ui.js",                      "ui_js" },
        { "/js/webmidi.js",                 "webmidi_js" },
        { "/assets/heliot_skin_bg.jpg",     "heliot_skin_bg_jpg" },
        { "/assets/heliot_intro_muted.mp4", "heliot_intro_muted_mp4" }
    };

    for (const auto& entry : kTable)
    {
        if (cleanPath == entry.url)
            return BinaryData::getNamedResource (entry.symbol, dataSize);
    }

    dataSize = 0;
    return nullptr;
}

std::vector<std::byte> toByteVector (const char* data, int size)
{
    std::vector<std::byte> out (static_cast<std::size_t> (size));
    std::memcpy (out.data(), data, static_cast<std::size_t> (size));
    return out;
}

const char* kBridgeBootstrapJs = R"JS(
(() => {
    if (!window.__JUCE__ || !window.__JUCE__.backend) return;
    const callNative = (name, ...args) => {
        try {
            return window.__JUCE__.backend.invoke(name, args);
        } catch (e) {
            return Promise.resolve(null);
        }
    };

    window.heliotNative = {
        isVST3: true,
        sendMidiNote (note, velocity = 100, isNoteOn = true, channel = 1) {
            return callNative('sendMidiNote', Number(note), Number(velocity), Boolean(isNoteOn), Number(channel));
        },
        dragMidiBase64 (base64, filename = 'heliot_MOTIFLAB.mid') {
            return callNative('exportAndDragMidi', String(base64 || ''), String(filename));
        },
        saveMidiBase64 (base64, filename = 'heliot_MOTIFLAB.mid') {
            return callNative('saveMidiDialog', String(base64 || ''), String(filename));
        },
        getHostTransport () {
            return callNative('getHostTransport');
        }
    };

    // Intercept drag-out chip from Alt+Q to trigger real OS drag-and-drop into FL Studio
    document.addEventListener('dragstart', (ev) => {
        const chip = ev.target?.closest?.('#drag-midi-chip');
        if (!chip) return;
        const dl = ev.dataTransfer?.getData?.('DownloadURL') || '';
        const match = /^audio\/midi:([^:]+):data:audio\/midi;base64,(.+)$/.exec(dl);
        if (match) {
            ev.preventDefault();
            window.heliotNative.dragMidiBase64(match[2], match[1]);
        }
    }, true);

    // Sync host BPM/transport notifications emitted from C++ AudioProcessor
    window.__JUCE__.backend.addEventListener?.('hostTransport', (payload) => {
        if (!payload || typeof payload.bpm !== 'number') return;
        const bpmEl = document.getElementById('bpm-input');
        if (bpmEl && document.activeElement !== bpmEl) {
            const rounded = Math.round(Math.max(60, Math.min(180, payload.bpm)));
            if (Number(bpmEl.value) !== rounded) {
                bpmEl.value = String(rounded);
                bpmEl.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
    });
})();
)JS";
} // namespace

HeliotMotiflabEditor::HeliotMotiflabEditor (HeliotMotiflabProcessor& p)
    : AudioProcessorEditor (&p), processorRef_ (p)
{
    auto options = juce::WebBrowserComponent::Options {}
        .withBackend (juce::WebBrowserComponent::Options::Backend::webview2)
        .withNativeIntegrationEnabled()
        .withUserScript (kBridgeBootstrapJs)
        .withWinWebView2Options (
            juce::WebBrowserComponent::Options::WinWebView2 {}
                .withUserDataFolder (juce::File::getSpecialLocation (juce::File::tempDirectory)
                                        .getChildFile ("HeliotMotiflabWebView2"))
                .withBackgroundColour (juce::Colour (0xffefeadd)))
        .withResourceProvider ([this] (const juce::String& url)
        {
            return serveResource (url);
        }, juce::URL { juce::WebBrowserComponent::getResourceProviderRoot() }.getOrigin())
        .withNativeFunction ("sendMidiNote", [this] (const juce::Array<juce::var>& args,
                                                     juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            if (args.size() >= 3)
            {
                const auto note = static_cast<std::uint8_t> (static_cast<int> (args[0]));
                const auto vel  = static_cast<std::uint8_t> (static_cast<int> (args[1]));
                const bool on   = static_cast<bool> (args[2]);
                const auto ch   = args.size() >= 4
                                    ? static_cast<std::uint8_t> (static_cast<int> (args[3]))
                                    : static_cast<std::uint8_t> (1);
                processorRef_.pushMidiEvent (ch, note, vel, on);
            }
            complete (true);
        })
        .withNativeFunction ("exportAndDragMidi", [this] (const juce::Array<juce::var>& args,
                                                          juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            const auto base64 = args.size() >= 1 ? args[0].toString() : juce::String();
            const auto fname  = args.size() >= 2 ? args[1].toString() : juce::String ("heliot_MOTIFLAB.mid");
            const auto file   = writeTempMidiFile (base64, fname);
            if (file.existsAsFile())
            {
                juce::MessageManager::callAsync ([this, path = file.getFullPathName()]
                {
                    performExternalDragDropOfFiles (juce::StringArray { path }, false);
                });
                complete (file.getFullPathName());
                return;
            }
            complete (false);
        })
        .withNativeFunction ("saveMidiDialog", [this] (const juce::Array<juce::var>& args,
                                                       juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            const auto base64 = args.size() >= 1 ? args[0].toString() : juce::String();
            const auto fname  = args.size() >= 2 ? args[1].toString() : juce::String ("heliot_MOTIFLAB.mid");
            const auto temp   = writeTempMidiFile (base64, fname);
            if (! temp.existsAsFile())
            {
                complete (false);
                return;
            }

            fileChooser_ = std::make_unique<juce::FileChooser> (
                "Save Heliot Motiflab MIDI",
                juce::File::getSpecialLocation (juce::File::userDocumentsDirectory).getChildFile (fname),
                "*.mid");

            fileChooser_->launchAsync (juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::canSelectFiles,
                [temp] (const juce::FileChooser& chooser)
                {
                    const auto dest = chooser.getResult();
                    if (dest != juce::File())
                        temp.copyFileTo (dest);
                });
            complete (true);
        })
        .withNativeFunction ("getHostTransport", [this] (const juce::Array<juce::var>&,
                                                         juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            auto obj = std::make_unique<juce::DynamicObject>();
            obj->setProperty ("bpm", processorRef_.getHostBpm());
            obj->setProperty ("playing", processorRef_.isHostPlaying());
            obj->setProperty ("ppq", processorRef_.getHostPpq());
            complete (juce::var (obj.release()));
        });

    webView_ = std::make_unique<juce::WebBrowserComponent> (options);
    addAndMakeVisible (*webView_);
    webView_->goToURL (juce::WebBrowserComponent::getResourceProviderRoot() + "index.html");

    // 16:9 matching assets/heliot_skin_bg.jpg (1672x941)
    setResizable (true, true);
    setResizeLimits (800, 450, 1920, 1080);
    setSize (1180, 664);

    startTimerHz (20);
}

HeliotMotiflabEditor::~HeliotMotiflabEditor()
{
    stopTimer();
    webView_.reset();
}

void HeliotMotiflabEditor::paint (juce::Graphics& g)
{
    g.fillAll (juce::Colour (0xffefeadd));
}

void HeliotMotiflabEditor::resized()
{
    if (webView_)
        webView_->setBounds (getLocalBounds());
}

void HeliotMotiflabEditor::visibilityChanged()
{
    if (isVisible())
        startTimerHz (20);
    else
        stopTimer();
}

void HeliotMotiflabEditor::timerCallback()
{
    if (! webView_)
        return;

    const double bpm = processorRef_.getHostBpm();
    const bool playing = processorRef_.isHostPlaying();
    if (std::abs (bpm - lastSentBpm_) > 0.05 || playing != lastSentPlaying_)
    {
        lastSentBpm_ = bpm;
        lastSentPlaying_ = playing;
        auto obj = std::make_unique<juce::DynamicObject>();
        obj->setProperty ("bpm", bpm);
        obj->setProperty ("playing", playing);
        obj->setProperty ("ppq", processorRef_.getHostPpq());
        webView_->emitEventIfBrowserIsVisible ("hostTransport", juce::var (obj.release()));
    }
}

std::optional<juce::WebBrowserComponent::Resource> HeliotMotiflabEditor::serveResource (const juce::String& url)
{
    juce::String path = url.fromFirstOccurrenceOf (juce::WebBrowserComponent::getResourceProviderRoot(), false, false);
    if (path.isEmpty() || path == "/")
        path = "/index.html";
    if (! path.startsWithChar ('/'))
        path = "/" + path;
    path = path.upToFirstOccurrenceOf ("?", false, false).upToFirstOccurrenceOf ("#", false, false);

    int size = 0;
    if (const auto* data = findBinaryResource (path, size); data != nullptr && size > 0)
    {
        return juce::WebBrowserComponent::Resource {
            toByteVector (data, size),
            getMimeTypeForPath (path).toStdString()
        };
    }

    return std::nullopt;
}

juce::File HeliotMotiflabEditor::writeTempMidiFile (const juce::String& base64Bytes, const juce::String& filename)
{
    const auto safeName = juce::File::createLegalFileName (filename.isNotEmpty() ? filename : "heliot_MOTIFLAB.mid");
    const auto outDir = juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("HeliotMotiflabMidi");
    outDir.createDirectory();

    const auto outFile = outDir.getChildFile (safeName);
    juce::MemoryBlock decoded;
    juce::MemoryOutputStream stream (decoded, false);
    if (! juce::Base64::convertFromBase64 (stream, base64Bytes))
        return {};

    if (! outFile.replaceWithData (decoded.getData(), decoded.getSize()))
        return {};

    return outFile;
}
