<#
Build, sign and package a Windows release on your own PC (code signing needs your
certificate, which never goes to GitHub).

Before the first run:
  1. Install the Windows SDK (for signtool.exe) and Inno Setup 6.
  2. Install your certificate's tool (for Certum: SimplySign Desktop) and log in to it.
     The script tells Inno Setup how to sign, so nothing needs configuring inside Inno Setup.

Run from the repo folder:
  powershell -ExecutionPolicy Bypass -File scripts\sign_release.ps1 -CertName "Your Name"
#>
param(
    [Parameter(Mandatory = $true)][string]$CertName,
    [string]$TimestampUrl = "http://time.certum.pl"
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

function Find-Tool($name, $searchRoots) {
    $found = Get-Command $name -ErrorAction SilentlyContinue
    if ($found) { return $found.Source }
    foreach ($root in $searchRoots) {
        if (Test-Path $root) {
            $match = Get-ChildItem $root -Recurse -Filter $name -ErrorAction SilentlyContinue |
                Where-Object { $_.FullName -match "x64" -or $name -ne "signtool.exe" } |
                Sort-Object FullName -Descending | Select-Object -First 1
            if ($match) { return $match.FullName }
        }
    }
    throw "$name not found. Install it first (see the notes at the top of this script)."
}

$signtool = Find-Tool "signtool.exe" @("${env:ProgramFiles(x86)}\Windows Kits\10\bin")
$iscc = Find-Tool "ISCC.exe" @("${env:ProgramFiles(x86)}\Inno Setup 6", "$env:ProgramFiles\Inno Setup 6")

Write-Host "1/5 Checking launch settings..."
python scripts\check_launch_ready.py
if ($LASTEXITCODE -ne 0) {
    $answer = Read-Host "Some launch items are still TODO. Build anyway? (y/N)"
    if ($answer -ne "y") { exit 1 }
}

Write-Host "2/5 Running tests..."
python -m unittest discover -s tests
if ($LASTEXITCODE -ne 0) { throw "Tests failed." }

Write-Host "3/5 Building dist\VoiceFlow.exe..."
python build.py
if ($LASTEXITCODE -ne 0) { throw "Build failed." }

Write-Host "4/5 Signing VoiceFlow.exe and building the signed installer..."
& $signtool sign /fd sha256 /tr $TimestampUrl /td sha256 /n $CertName dist\VoiceFlow.exe
if ($LASTEXITCODE -ne 0) { throw "Signing VoiceFlow.exe failed. Is SimplySign Desktop logged in?" }
# $q and $f are Inno Setup's own placeholders (a quote and the file to sign).
& $iscc /DSIGN "/Scertum=`$q$signtool`$q sign /fd sha256 /tr $TimestampUrl /td sha256 /n `$q$CertName`$q `$f" VoiceFlow.iss
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed." }

Write-Host "5/5 Verifying signatures and writing checksums..."
& $signtool verify /pa dist\VoiceFlow.exe
& $signtool verify /pa dist\VoiceFlow_Setup.exe
if ($LASTEXITCODE -ne 0) { throw "Signature check failed." }
$hash = (Get-FileHash dist\VoiceFlow_Setup.exe -Algorithm SHA256).Hash.ToLower()
"$hash  VoiceFlow_Setup.exe" | Out-File -Encoding ascii dist\SHA256SUMS.txt

Write-Host ""
Write-Host "Done. Upload dist\VoiceFlow_Setup.exe and dist\SHA256SUMS.txt to the GitHub release,"
Write-Host "replacing the unsigned installer that GitHub Actions created (keep the same file name)."
