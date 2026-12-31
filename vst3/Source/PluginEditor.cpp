#include "PluginProcessor.h"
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

juce::String normalizeResourcePath (const juce::String& rawPath)
{
    auto clean = rawPath.upToFirstOccurrenceOf ("?", false, false)
                        .upToFirstOccurrenceOf ("#", false, false);
    clean = clean.replaceCharacter ('\\', '/');
    if (clean.isEmpty() || clean == "/")
        return "/index.html";

    juce::StringArray parts;
    for (const auto& token : juce::StringArray::fromTokens (clean, "/", ""))
    {
        if (token.isEmpty() || token == ".")
            continue;
        if (token == "..")
        {
            if (parts.size() > 0)
                parts.remove (parts.size() - 1);
            continue;
        }
        parts.add (token);
    }

    if (parts.isEmpty())
        return "/index.html";
    return "/" + parts.joinIntoString ("/");
}

std::optional<juce::WebBrowserComponent::Resource> findBinaryResourceByFilename (const juce::String& targetFilename,
                                                                                 const juce::String& mimeType)
{
    for (int i = 0; i < BinaryData::namedResourceListSize; ++i)
    {
        const juce::String origName (BinaryData::originalFilenames[i]);
        if (origName.equalsIgnoreCase (targetFilename)
            || origName.endsWithIgnoreCase ("/" + targetFilename)
            || origName.endsWithIgnoreCase ("\\" + targetFilename))
        {
            int dataSize = 0;
            const char* data = BinaryData::getNamedResource (BinaryData::namedResourceList[i], dataSize);
            if (data != nullptr && dataSize > 0)
            {
                juce::WebBrowserComponent::Resource res;
                res.data.resize (static_cast<std::size_t> (dataSize));
                std::memcpy (res.data.data(), data, static_cast<std::size_t> (dataSize));
                res.mimeType = mimeType.toStdString();
                return res;
            }
        }
    }
    return std::nullopt;
}

const char* kBridgeBootstrapJs = R"JS(
(() => {
    if (!window.__JUCE__ || !window.__JUCE__.backend) return;

    const callNative = (name, ...args) => {
        try {
            return window.__JUCE__.backend.invoke(name, args);
        } catch (_err) {
            return Promise.resolve(null);
        }
    };

    window.heliotNative = {
        isVST3: true,
        beginGesture (paramId) {
            return callNative('beginGesture', String(paramId));
        },
        setParam (paramId, plainValue, singleShot = false) {
            return callNative('setParam', String(paramId), Number(plainValue), Boolean(singleShot));
        },
        endGesture (paramId) {
            return callNative('endGesture', String(paramId));
        },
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
        },
        requestInitialState () {
            return callNative('requestInitialState');
        }
    };

    // Sync host BPM/transport notifications emitted from C++ AudioProcessor without regenerating melody
    window.__JUCE__.backend.addEventListener?.('hostTransport', (payload) => {
        if (!payload || typeof payload.bpm !== 'number') return;
        if (typeof window.heliotSyncHostBpm === 'function') {
            window.heliotSyncHostBpm(payload.bpm);
        } else {
            const bpmEl = document.getElementById('bpm-input');
            if (bpmEl && document.activeElement !== bpmEl) {
                bpmEl.value = String(Math.round(Math.max(60, Math.min(180, payload.bpm))));
            }
        }
    });
})();
)JS";
} // namespace

HeliotMotiflabEditor::HeliotMotiflabEditor (HeliotMotiflabProcessor& p)
    : AudioProcessorEditor (&p), processorRef_ (p)
{
    // 16:9 matching assets/heliot_skin_bg.jpg (1672x941)
    constrainer_.setFixedAspectRatio (16.0 / 9.0);
    constrainer_.setSizeLimits (800, 450, 1920, 1080);
    setConstrainer (&constrainer_);
    setResizable (true, true);
    setSize (1180, 664);

    // Defer WebView2 creation asynchronously so createEditor() never blocks REAPER or FL Studio UI thread
    juce::Component::SafePointer<HeliotMotiflabEditor> safeThis (this);
    juce::MessageManager::callAsync ([safeThis]
    {
        if (safeThis != nullptr)
            safeThis->initialiseWebViewAsync();
    });
}

HeliotMotiflabEditor::~HeliotMotiflabEditor()
{
    stopTimer();

    for (const auto& id : activeGestures_)
    {
        if (auto* param = processorRef_.getAPVTS().getParameter (id))
            param->endChangeGesture();
    }
    activeGestures_.clear();

    webView_.reset();
}

juce::File HeliotMotiflabEditor::getWritableWebViewUserDataFolder() const
{
    // Always store WebView2 profile under writable user LocalAppData (never inside Program Files)
    const auto localAppData = juce::SystemStats::getEnvironmentVariable ("LOCALAPPDATA", "");
    juce::File baseDir = localAppData.isNotEmpty()
        ? juce::File (localAppData)
        : juce::File::getSpecialLocation (juce::File::tempDirectory);

    auto profileDir = baseDir.getChildFile ("HeliotMotiflab").getChildFile ("WebView2");
    if (! profileDir.exists())
        profileDir.createDirectory();

    return profileDir;
}

void HeliotMotiflabEditor::initialiseWebViewAsync()
{
    if (webViewInitialized_)
        return;
    webViewInitialized_ = true;

    const auto userDataDir = getWritableWebViewUserDataFolder();

    auto options = juce::WebBrowserComponent::Options {}
        .withBackend (juce::WebBrowserComponent::Options::Backend::webview2)
        .withNativeIntegrationEnabled()
        .withUserScript (kBridgeBootstrapJs)
        .withWinWebView2Options (
            juce::WebBrowserComponent::Options::WinWebView2 {}
                .withUserDataFolder (userDataDir)
                .withBackgroundColour (juce::Colour (0xffefeadd)))
        .withResourceProvider ([this] (const juce::String& url)
        {
            return serveResource (url);
        }, juce::URL { juce::WebBrowserComponent::getResourceProviderRoot() }.getOrigin())
        .withNativeFunction ("beginGesture", [this] (const juce::Array<juce::var>& args,
                                                     juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            if (args.size() >= 1)
                beginParameterGesture (args[0].toString());
            complete (true);
        })
        .withNativeFunction ("setParam", [this] (const juce::Array<juce::var>& args,
                                                 juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            if (args.size() >= 2)
            {
                const bool singleShot = (args.size() >= 3) ? static_cast<bool> (args[2]) : false;
                setParameterFromUI (args[0].toString(), static_cast<float> (args[1]), singleShot);
            }
            complete (true);
        })
        .withNativeFunction ("endGesture", [this] (const juce::Array<juce::var>& args,
                                                   juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            if (args.size() >= 1)
                endParameterGesture (args[0].toString());
            complete (true);
        })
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
                juce::Component::SafePointer<HeliotMotiflabEditor> safeThis (this);
                juce::MessageManager::callAsync ([safeThis, path = file.getFullPathName()]
                {
                    if (safeThis != nullptr)
                        safeThis->performExternalDragDropOfFiles (juce::StringArray { path }, false);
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
            auto* obj = new juce::DynamicObject();
            obj->setProperty ("bpm", processorRef_.getHostBpm());
            obj->setProperty ("playing", processorRef_.isHostPlaying());
            obj->setProperty ("ppq", processorRef_.getHostPpq());
            complete (juce::var (obj));
        })
        .withNativeFunction ("requestInitialState", [this] (const juce::Array<juce::var>&,
                                                            juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            complete (buildStatePayload());
        });

    webView_ = std::make_unique<juce::WebBrowserComponent> (options);
    addAndMakeVisible (*webView_);
    webView_->setBounds (getLocalBounds());
    webView_->goToURL (juce::WebBrowserComponent::getResourceProviderRoot() + "index.html");

    if (isVisible())
        startTimerHz (20);
}

void HeliotMotiflabEditor::paint (juce::Graphics& g)
{
    g.fillAll (juce::Colour (0xffefeadd));
}

void HeliotMotiflabEditor::resized()
{
    if (webView_ != nullptr)
        webView_->setBounds (getLocalBounds());
}

void HeliotMotiflabEditor::visibilityChanged()
{
    if (isVisible() && webView_ != nullptr)
        startTimerHz (20);
    else
        stopTimer();
}

void HeliotMotiflabEditor::beginParameterGesture (const juce::String& paramId)
{
    if (auto* param = processorRef_.getAPVTS().getParameter (paramId))
    {
        if (activeGestures_.find (paramId) == activeGestures_.end())
        {
            param->beginChangeGesture();
            activeGestures_.insert (paramId);
        }
        lastUiSetMs_[paramId] = juce::Time::getMillisecondCounter();
    }
}

void HeliotMotiflabEditor::setParameterFromUI (const juce::String& paramId, float plainValue, bool singleShot)
{
    if (auto* param = processorRef_.getAPVTS().getParameter (paramId))
    {
        const float norm = param->convertTo0to1 (plainValue);
        const bool inActiveGesture = (activeGestures_.find (paramId) != activeGestures_.end());

        if (singleShot && ! inActiveGesture)
            param->beginChangeGesture();

        param->setValueNotifyingHost (norm);
        lastUiSetMs_[paramId] = juce::Time::getMillisecondCounter();

        if (singleShot && ! inActiveGesture)
            param->endChangeGesture();
    }
}

void HeliotMotiflabEditor::endParameterGesture (const juce::String& paramId)
{
    const auto it = activeGestures_.find (paramId);
    if (it != activeGestures_.end())
    {
        if (auto* param = processorRef_.getAPVTS().getParameter (paramId))
            param->endChangeGesture();
        activeGestures_.erase (it);
        lastUiSetMs_[paramId] = juce::Time::getMillisecondCounter();
    }
}

juce::var HeliotMotiflabEditor::buildStatePayload() const
{
    const auto nowMs = juce::Time::getMillisecondCounter();
    auto* obj = new juce::DynamicObject();
    auto* paramsObj = new juce::DynamicObject();

    for (auto* p : processorRef_.getParameters())
    {
        if (auto* rp = dynamic_cast<juce::RangedAudioParameter*> (p))
        {
            const bool dragging = (activeGestures_.find (rp->paramID) != activeGestures_.end());
            const auto itMs = lastUiSetMs_.find (rp->paramID);
            const bool coolingDown = (itMs != lastUiSetMs_.end())
                                  && ((nowMs - itMs->second) < kAntiBounceWindowMs);

            if (! dragging && ! coolingDown)
                paramsObj->setProperty (rp->paramID, rp->convertFrom0to1 (rp->getValue()));
        }
    }

    obj->setProperty ("params", juce::var (paramsObj));
    obj->setProperty ("bpm", processorRef_.getHostBpm());
    obj->setProperty ("playing", processorRef_.isHostPlaying());
    obj->setProperty ("ppq", processorRef_.getHostPpq());
    return juce::var (obj);
}

void HeliotMotiflabEditor::timerCallback()
{
    if (webView_ == nullptr)
        return;

    const double bpm = processorRef_.getHostBpm();
    const bool playing = processorRef_.isHostPlaying();
    if (std::abs (bpm - lastSentBpm_) > 0.05 || playing != lastSentPlaying_)
    {
        lastSentBpm_ = bpm;
        lastSentPlaying_ = playing;
        webView_->emitEventIfBrowserIsVisible ("hostTransport", buildStatePayload());
    }
}

std::optional<juce::WebBrowserComponent::Resource> HeliotMotiflabEditor::serveResource (const juce::String& url)
{
    const auto rootPrefix = juce::WebBrowserComponent::getResourceProviderRoot();
    juce::String raw = url.startsWith (rootPrefix)
        ? url.substring (rootPrefix.length())
        : url;

    const auto normalized = normalizeResourcePath (raw);
    const auto filename = normalized.fromLastOccurrenceOf ("/", false, false);
    if (filename.isEmpty())
        return std::nullopt;

    return findBinaryResourceByFilename (filename, getMimeTypeForPath (filename));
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
