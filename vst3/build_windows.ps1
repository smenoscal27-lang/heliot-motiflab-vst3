param(
    [string]$JuceDir = "",
    [string]$Config = "Release",
    [switch]$Install
)

$ErrorActionPreference = "Stop"

# Locate CMake (PATH or VS 2022 BuildTools)
$CmakeExe = (Get-Command cmake -ErrorAction SilentlyContinue).Source
if (-not $CmakeExe) {
    $VsCmake = "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe"
    if (Test-Path $VsCmake) { $CmakeExe = $VsCmake }
}
if (-not $CmakeExe) {
    Write-Error "CMake not found in PATH or VS 2022 BuildTools."
    exit 1
}

$VstDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BuildDir = Join-Path $VstDir "build"

# Auto-detect local JUCE 8.0.4 checkout if available and not passed explicitly
if ($JuceDir -eq "") {
    $RefJuce = "D:\Escritorio\VST3 texture\build\_deps\juce-src"
    if (Test-Path (Join-Path $RefJuce "CMakeLists.txt")) {
        $JuceDir = $RefJuce
        Write-Host "==> Reusing local JUCE 8.0.4 checkout: $JuceDir" -ForegroundColor Cyan
    }
}

$ConfigureArgs = @("-S", $VstDir, "-B", $BuildDir, "-G", "Visual Studio 17 2022", "-A", "x64")
if ($JuceDir -ne "") {
    $ConfigureArgs += "-DJUCE_DIR=$JuceDir"
}

Write-Host "==> Configuring HeliotMotiflab (JUCE 8.0.4 + static WebView2)..." -ForegroundColor Green
& $CmakeExe @ConfigureArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> Building HeliotMotiflab_VST3 and HeliotMotiflab_Standalone ($Config)..." -ForegroundColor Green
& $CmakeExe --build $BuildDir --config $Config --target HeliotMotiflab_VST3 HeliotMotiflab_Standalone --parallel
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$BuiltVst3 = Join-Path $BuildDir "HeliotMotiflab_artefacts\$Config\VST3\Heliot Motiflab.vst3"
$WinBinDir = Join-Path $BuiltVst3 "Contents\x86_64-win"

# Ensure no stray .exp/.lib files remain inside the VST3 bundle
Get-ChildItem -Path $WinBinDir -Include *.exp,*.lib -Recurse -ErrorAction SilentlyContinue | Remove-Item -Force

# Always stage a clean test copy in D:\VST3_Test (never fails if Program Files is locked by REAPER)
$TestRoot = "D:\VST3_Test"
New-Item -ItemType Directory -Force -Path $TestRoot | Out-Null
$TestDest = Join-Path $TestRoot "Heliot Motiflab.vst3"
if (Test-Path $TestDest) { Remove-Item -Path $TestDest -Recurse -Force }
Copy-Item -Path $BuiltVst3 -Destination $TestRoot -Recurse -Force

Write-Host "==> Built bundle: $BuiltVst3" -ForegroundColor Cyan
Write-Host "==> Test copy:    $TestDest" -ForegroundColor Cyan

if ($Install) {
    $TargetDir = "C:\Program Files\Common Files\VST3"
    Write-Host "==> Copying to $TargetDir..." -ForegroundColor Yellow
    try {
        Copy-Item -Path $BuiltVst3 -Destination $TargetDir -Recurse -Force
        Write-Host "==> Installed successfully. Re-scan plugins in FL Studio / REAPER." -ForegroundColor Green
    } catch {
        Write-Warning "Could not overwrite $TargetDir (locked or requires Admin). Use $TestDest to test without restarting."
    }
}
