[Setup]
; Keep the original ID and install directory so upgrades reuse existing installs.
AppId=VoiceFlow
AppName=VoiceFlow Desk
; Keep in sync with voiceflow_core/version.py (CI fails if they differ).
AppVersion=3.3.0
AppPublisher=Hafiz Muhammad
AppPublisherURL=https://hafizmuhammadshah42895.github.io/hafizmuhammad.dev/
AppSupportURL=https://hafizmuhammadshah42895.github.io/VoiceFlow/help.html
DefaultDirName={autopf}\VoiceFlow
DefaultGroupName=VoiceFlow Desk
OutputDir=dist
OutputBaseFilename=VoiceFlow_Setup
Compression=lzma2
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=app.ico
; Signed builds: scripts\sign_release.ps1 runs "ISCC /DSIGN /Scertum=..." (see that script).
#ifdef SIGN
SignTool=certum
SignedUninstaller=yes
#endif

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
; Notice the source is the onefile executable. We'll change the pyinstaller script to make a onefile build.
Source: "dist\VoiceFlow.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\VoiceFlow Desk"; Filename: "{app}\VoiceFlow.exe"
Name: "{autodesktop}\VoiceFlow Desk"; Filename: "{app}\VoiceFlow.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\VoiceFlow.exe"; Description: "{cm:LaunchProgram,VoiceFlow Desk}"; Flags: nowait postinstall skipifsilent
