#pragma once

#include <JuceHeader.h>
#include "PluginProcessor.h"
#include <cstdint>
#include <map>
#include <optional>
#include <set>

class HeliotMotiflabEditor final : public juce::AudioProcessorEditor,
                                   public juce::DragAndDropContainer,
                                   private juce::Timer
{
public:
    explicit HeliotMotiflabEditor (HeliotMotiflabProcessor&);
    ~HeliotMotiflabEditor() override;

    void paint (juce::Graphics&) override;
    void resized() override;
    void visibilityChanged() override;

private:
    void initialiseWebViewAsync();
    void timerCallback() override;

    std::optional<juce::WebBrowserComponent::Resource> serveResource (const juce::String& url);
    juce::File getWritableWebViewUserDataFolder() const;
    juce::File writeTempMidiFile (const juce::String& base64Bytes, const juce::String& filename);

    // Parameter & gesture bridge (anti-bounce + singleShot support)
    void beginParameterGesture (const juce::String& paramId);
    void setParameterFromUI (const juce::String& paramId, float plainValue, bool singleShot);
    void endParameterGesture (const juce::String& paramId);
    juce::var buildStatePayload() const;

    HeliotMotiflabProcessor& processorRef_;
    std::unique_ptr<juce::WebBrowserComponent> webView_;
    std::unique_ptr<juce::FileChooser> fileChooser_;
    juce::ComponentBoundsConstrainer constrainer_;

    std::set<juce::String> activeGestures_;
    std::map<juce::String, std::uint32_t> lastUiSetMs_;

    double lastSentBpm_ { -1.0 };
    bool lastSentPlaying_ { false };
    bool webViewInitialized_ { false };

    static constexpr std::uint32_t kAntiBounceWindowMs = 200;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (HeliotMotiflabEditor)
};
