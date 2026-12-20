[Setup]
AppId=DoToPrintFarmDesktop
AppName=DoToPrintFarm
AppVersion={#DotoVersion}
DefaultDirName={localappdata}\Programs\DoToPrintFarm
DefaultGroupName=DoToPrintFarm
UninstallDisplayIcon={app}\DoToPrintFarm.exe
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputBaseFilename=DoToPrintFarm-Windows-x64-Setup
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "{#DotoPayload}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\DoToPrintFarm"; Filename: "{app}\DoToPrintFarm.exe"
