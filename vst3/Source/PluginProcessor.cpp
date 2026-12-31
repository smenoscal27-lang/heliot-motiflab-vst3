#include "PluginProcessor.h"
#include "PluginEditor.h"

HeliotMotiflabProcessor::HeliotMotiflabProcessor()
    : AudioProcessor (BusesProperties()
        .withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
      apvts_ (*this, nullptr, "PARAMETERS", createParameterLayout())
{
}

juce::AudioProcessorValueTreeState::ParameterLayout HeliotMotiflabProcessor::createParameterLayout()
{
    std::vector<std::unique_ptr<juce::RangedAudioParameter>> params;

    params.push_back (std::make_unique<juce::AudioParameterFloat> (
        juce::ParameterID { "tone", 1 }, "Tone",
        juce::NormalisableRange<float> (0.0f, 100.0f, 0.1f), 68.0f));

    params.push_back (std::make_unique<juce::AudioParameterFloat> (
        juce::ParameterID { "humanize", 1 }, "Humanize",
        juce::NormalisableRange<float> (0.0f, 100.0f, 0.1f), 35.0f));

    params.push_back (std::make_unique<juce::AudioParameterFloat> (
        juce::ParameterID { "density", 1 }, "Density",
        juce::NormalisableRange<float> (0.0f, 100.0f, 0.1f), 60.0f));

    params.push_back (std::make_unique<juce::AudioParameterFloat> (
        juce::ParameterID { "space", 1 }, "Space",
        juce::NormalisableRange<float> (0.0f, 100.0f, 0.1f), 45.0f));

    params.push_back (std::make_unique<juce::AudioParameterBool> (
        juce::ParameterID { "halfTime", 1 }, "Half-Time", false));

    return { params.begin(), params.end() };
}

void HeliotMotiflabProcessor::prepareToPlay (double /*sampleRate*/, int /*samplesPerBlock*/)
{
    midiFifo_.reset();
}

void HeliotMotiflabProcessor::releaseResources()
{
    midiFifo_.reset();
}

bool HeliotMotiflabProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    const auto& mainOut = layouts.getMainOutputChannelSet();
    return mainOut == juce::AudioChannelSet::stereo()
        || mainOut == juce::AudioChannelSet::mono();
}

bool HeliotMotiflabProcessor::pushMidiEvent (std::uint8_t channel,
                                             std::uint8_t note,
                                             std::uint8_t velocity,
                                             bool isNoteOn) noexcept
{
    const auto scope = midiFifo_.write (1);
    if (scope.blockSize1 < 1)
        return false;

    auto& evt = midiQueue_[static_cast<std::size_t> (scope.startIndex1)];
    evt.channel = static_cast<std::uint8_t> (juce::jlimit (1, 16, static_cast<int> (channel)));
    evt.note = static_cast<std::uint8_t> (juce::jlimit (0, 127, static_cast<int> (note)));
    evt.velocity = static_cast<std::uint8_t> (juce::jlimit (0, 127, static_cast<int> (velocity)));
    evt.isNoteOn = isNoteOn;
    return true;
}

void HeliotMotiflabProcessor::processBlock (juce::AudioBuffer<float>& buffer,
                                            juce::MidiBuffer& midiMessages)
{
    juce::ScopedNoDenormals noDenormals;

    // Clear audio output cleanly (zero allocations, zero locks)
    for (int ch = 0; ch < buffer.getNumChannels(); ++ch)
        buffer.clear (ch, 0, buffer.getNumSamples());

    // Read host transport atomically
    if (auto* playHead = getPlayHead())
    {
        if (const auto pos = playHead->getPosition())
        {
            if (const auto bpm = pos->getBpm())
                hostBpm_.store (*bpm, std::memory_order_relaxed);
            if (const auto ppq = pos->getPpqPosition())
                hostPpq_.store (*ppq, std::memory_order_relaxed);
            hostPlaying_.store (pos->getIsPlaying(), std::memory_order_relaxed);
        }
    }

    // Drain lock-free MIDI events from WebView UI into host MidiBuffer
    const int available = midiFifo_.getNumReady();
    if (available > 0)
    {
        const auto scope = midiFifo_.read (available);
        auto emitBlock = [&] (int start, int count)
        {
            for (int i = 0; i < count; ++i)
            {
                const auto& evt = midiQueue_[static_cast<std::size_t> (start + i)];
                if (evt.isNoteOn && evt.velocity > 0)
                    midiMessages.addEvent (juce::MidiMessage::noteOn (evt.channel, evt.note, evt.velocity), 0);
                else
                    midiMessages.addEvent (juce::MidiMessage::noteOff (evt.channel, evt.note), 0);
            }
        };
        emitBlock (scope.startIndex1, scope.blockSize1);
        if (scope.blockSize2 > 0)
            emitBlock (scope.startIndex2, scope.blockSize2);
    }
}

juce::AudioProcessorEditor* HeliotMotiflabProcessor::createEditor()
{
    return new HeliotMotiflabEditor (*this);
}

void HeliotMotiflabProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    const auto state = apvts_.copyState();
    if (const auto xml = state.createXml())
        copyXmlToBinary (*xml, destData);
}

void HeliotMotiflabProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    if (data == nullptr || sizeInBytes <= 0)
        return;

    if (const auto xml = getXmlFromBinary (data, sizeInBytes))
    {
        if (xml->hasTagName (apvts_.state.getType()))
            apvts_.replaceState (juce::ValueTree::fromXml (*xml));
    }
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new HeliotMotiflabProcessor();
}
