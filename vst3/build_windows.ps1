param(
    [string]$JuceDir = "",
    [string]$Config = "Release",
    [switch]$Install
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command cmake -ErrorAction SilentlyContinue)) {
    Write-Error "CMake not found in PATH. Install 'Desktop development with C++' in Visual Studio Installer plus CMake 3.22+."
    exit 1
}

$VstDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BuildDir = Join-Path $VstDir "build"

$ConfigureArgs = @("-S", $VstDir, "-B", $BuildDir, "-A", "x64")
if ($JuceDir -ne "") {
    $ConfigureArgs += "-DJUCE_DIR=$JuceDir"
}

Write-Host "==> Configuring HeliotMotiflab (JUCE 8.0.4 + WebView2)..." -ForegroundColor Green
cmake @ConfigureArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> Building HeliotMotiflab_VST3 and HeliotMotiflab_Standalone ($Config)..." -ForegroundColor Green
cmake --build $BuildDir --config $Config --target HeliotMotiflab_VST3 HeliotMotiflab_Standalone --parallel
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$BuiltVst3 = Join-Path $BuildDir "HeliotMotiflab_artefacts\$Config\VST3\Heliot Motiflab.vst3"
Write-Host "==> Built bundle: $BuiltVst3" -ForegroundColor Cyan

if ($Install) {
    $TargetDir = "C:\Program Files\Common Files\VST3"
    Write-Host "==> Installing to $TargetDir (requires Administrator)..." -ForegroundColor Yellow
    Copy-Item -Path $BuiltVst3 -Destination $TargetDir -Recurse -Force
    Write-Host "==> Installed successfully. Re-scan plugins in FL Studio." -ForegroundColor Green
}
