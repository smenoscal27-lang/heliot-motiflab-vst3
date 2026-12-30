#pragma once

#include <juce_gui_extra/juce_gui_extra.h>
#include "PluginProcessor.h"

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
    void timerCallback() override;

    std::optional<juce::WebBrowserComponent::Resource> serveResource (const juce::String& url);
    juce::File writeTempMidiFile (const juce::String& base64Bytes, const juce::String& filename);

    HeliotMotiflabProcessor& processorRef_;
    std::unique_ptr<juce::WebBrowserComponent> webView_;
    std::unique_ptr<juce::FileChooser> fileChooser_;

    double lastSentBpm_ { -1.0 };
    bool lastSentPlaying_ { false };

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (HeliotMotiflabEditor)
};
