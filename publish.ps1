$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    $env:DOTNET_CLI_HOME = "$PWD\build"
    $env:NUGET_PACKAGES = "$PWD\build\packages"
    dotnet publish desktop -c Release -o dist/Scholarium
    if ($LASTEXITCODE) { throw "WinUI publish failed" }
    python desktop/bundle.py
    if ($LASTEXITCODE) { throw "Python bundle failed" }
    python desktop/smoke.py
    if ($LASTEXITCODE) { throw "Smoke test failed" }
} finally {
    Pop-Location
}
