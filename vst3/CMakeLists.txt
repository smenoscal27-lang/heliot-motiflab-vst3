cmake_minimum_required(VERSION 3.22)
project(HeliotMotiflab VERSION 1.3.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# Resolve JUCE 8.0.4 (pass -DJUCE_DIR=C:/path/to/JUCE for offline builds)
if (DEFINED JUCE_DIR AND EXISTS "${JUCE_DIR}/CMakeLists.txt")
    add_subdirectory("${JUCE_DIR}" "${CMAKE_BINARY_DIR}/juce")
else()
    include(FetchContent)
    FetchContent_Declare(
        JUCE
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        GIT_TAG        8.0.4
        GIT_SHALLOW    TRUE
    )
    FetchContent_MakeAvailable(JUCE)
endif()

# Web root is the parent directory containing index.html, css/, js/, assets/
get_filename_component(HELIOT_WEB_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/.." ABSOLUTE)

# Embed all web UI assets cleanly into BinaryData (zero localhost dependency)
juce_add_binary_data(HeliotWebAssets
    SOURCES
        "${HELIOT_WEB_ROOT}/index.html"
        "${HELIOT_WEB_ROOT}/css/styles.css"
        "${HELIOT_WEB_ROOT}/js/app.js"
        "${HELIOT_WEB_ROOT}/js/audio.js"
        "${HELIOT_WEB_ROOT}/js/i18n.js"
        "${HELIOT_WEB_ROOT}/js/idea_fuel.js"
        "${HELIOT_WEB_ROOT}/js/midi.js"
        "${HELIOT_WEB_ROOT}/js/state.js"
        "${HELIOT_WEB_ROOT}/js/theory.js"
        "${HELIOT_WEB_ROOT}/js/ui.js"
        "${HELIOT_WEB_ROOT}/js/webmidi.js"
        "${HELIOT_WEB_ROOT}/assets/heliot_skin_bg.jpg"
        "${HELIOT_WEB_ROOT}/assets/heliot_intro_muted.mp4"
)

juce_add_plugin(HeliotMotiflab
    COMPANY_NAME                "Medios Pro / Heliot"
    BUNDLE_ID                   "com.mediospro.heliotmotiflab"
    IS_SYNTH                    TRUE
    NEEDS_MIDI_INPUT            TRUE
    NEEDS_MIDI_OUTPUT           TRUE
    IS_MIDI_EFFECT              FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    NEEDS_WEB_BROWSER           TRUE
    COPY_PLUGIN_AFTER_BUILD     FALSE
    PLUGIN_MANUFACTURER_CODE    Helt
    PLUGIN_CODE                 Hml1
    FORMATS                     VST3 Standalone
    PRODUCT_NAME                "Heliot Motiflab"
)

target_sources(HeliotMotiflab
    PRIVATE
        Source/PluginProcessor.cpp
        Source/PluginProcessor.h
        Source/PluginEditor.cpp
        Source/PluginEditor.h
)

target_compile_definitions(HeliotMotiflab
    PUBLIC
        JUCE_WEB_BROWSER=1
        JUCE_USE_WIN_WEBVIEW2=1
        JUCE_USE_CURL=0
        JUCE_VST3_CAN_REPLACE_VST2=0
        JUCE_STRICT_REFCOUNTEDPOINTER=1
)

target_link_libraries(HeliotMotiflab
    PRIVATE
        HeliotWebAssets
        juce::juce_audio_utils
        juce::juce_gui_extra
    PUBLIC
        juce::juce_recommended_config_flags
        juce::juce_recommended_lto_flags
        juce::juce_recommended_warning_flags
)

if (MSVC)
    target_compile_options(HeliotMotiflab PRIVATE /utf-8 /permissive-)
endif()
