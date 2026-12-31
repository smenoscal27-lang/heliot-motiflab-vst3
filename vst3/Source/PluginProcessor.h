#pragma once

#include <JuceHeader.h>
#include <array>
#include <atomic>
#include <cstdint>

struct QueuedMidiEvent
{
    std::uint8_t channel { 1 };     // 1..16
    std::uint8_t note { 60 };       // 0..127
    std::uint8_t velocity { 100 };  // 0..127
    bool isNoteOn { false };
};

class HeliotMotiflabProcessor final : public juce::AudioProcessor
{
public:
    HeliotMotiflabProcessor();
    ~HeliotMotiflabProcessor() override = default;

    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override;

    bool isBusesLayoutSupported (const BusesLayout& layouts) const override;
    void processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midiMessages) override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return JucePlugin_Name; }

    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }

    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}

    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;

    juce::AudioProcessorValueTreeState& getAPVTS() noexcept { return apvts_; }
    const juce::AudioProcessorValueTreeState& getAPVTS() const noexcept { return apvts_; }

    // Thread-safe (message thread -> audio thread) lock-free MIDI queue
    bool pushMidiEvent (std::uint8_t channel, std::uint8_t note, std::uint8_t velocity, bool isNoteOn) noexcept;

    // Host transport snapshot updated in processBlock (relaxed atomics)
    double getHostBpm() const noexcept { return hostBpm_.load (std::memory_order_relaxed); }
    bool isHostPlaying() const noexcept { return hostPlaying_.load (std::memory_order_relaxed); }
    double getHostPpq() const noexcept { return hostPpq_.load (std::memory_order_relaxed); }

private:
    static juce::AudioProcessorValueTreeState::ParameterLayout createParameterLayout();

    static constexpr int kMidiQueueCapacity = 512;

    juce::AudioProcessorValueTreeState apvts_;

    juce::AbstractFifo midiFifo_ { kMidiQueueCapacity };
    std::array<QueuedMidiEvent, kMidiQueueCapacity> midiQueue_ {};

    std::atomic<double> hostBpm_ { 128.0 };
    std::atomic<bool> hostPlaying_ { false };
    std::atomic<double> hostPpq_ { 0.0 };

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (HeliotMotiflabProcessor)
};
