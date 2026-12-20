param(
    [Parameter(Mandatory = $true)][string] $OutputDirectory,
    [string] $OrcaArchive,
    [switch] $BuildInstaller
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$version = '45.8.2'
$checksum = '995589212D0DACEB6E37E828DCC565765C343ABA9BF2B7ACBC4F912C8B1BE3B3'
$orcaVersion = '2.5.4'
$orcaChecksum = '8378DC73F1915DD7BB7DAE8FCB6C660E6E8AA875E47CDC4BA5340D344BEBCF2D'
$work = Join-Path ([IO.Path]::GetTempPath()) ('doto-win-' + [guid]::NewGuid())
$out = [IO.Path]::GetFullPath($OutputDirectory)
$assetName = 'DoToPrintFarm-Windows-x64.zip'

New-Item -ItemType Directory -Path $work,$out -Force | Out-Null
try {
    $archive = Join-Path $work 'electron.zip'
    $payload = Join-Path $work 'DoToPrintFarm'
    $uri = "https://github.com/electron/electron/releases/download/v$version/electron-v$version-win32-x64.zip"
    Invoke-WebRequest -Uri $uri -OutFile $archive
    if ((Get-FileHash -LiteralPath $archive).Hash -ne $checksum) { throw 'Electron SHA-256 mismatch' }
    Expand-Archive -LiteralPath $archive -DestinationPath $payload
    Move-Item -LiteralPath (Join-Path $payload 'electron.exe') -Destination (Join-Path $payload 'DoToPrintFarm.exe')
    $appDirectory = Join-Path $payload 'resources/app'
    New-Item -ItemType Directory -Path $appDirectory | Out-Null
    $appFiles = 'package.json','main.cjs','device-monitor.cjs','device-monitor.html','device-monitor.js'
    foreach ($file in $appFiles) {
        Copy-Item -LiteralPath (Join-Path $root ('apps/desktop/' + $file)) -Destination $appDirectory
    }
    Copy-Item -LiteralPath (Join-Path $root 'modules/printers/model.js') -Destination (Join-Path $appDirectory 'printer-model.mjs')
    if (!$OrcaArchive) {
        $OrcaArchive = Join-Path $work 'orca.zip'
        $orcaUri = "https://github.com/OrcaSlicer/OrcaSlicer/releases/download/v$orcaVersion/OrcaSlicer_Windows_V${orcaVersion}_x64_portable.zip"
        Invoke-WebRequest -Uri $orcaUri -OutFile $OrcaArchive
    }
    if ((Get-FileHash -LiteralPath $OrcaArchive).Hash -ne $orcaChecksum) { throw 'OrcaSlicer SHA-256 mismatch' }
    $orcaDirectory = Join-Path $payload 'resources/OrcaSlicer'
    Expand-Archive -LiteralPath $OrcaArchive -DestinationPath $orcaDirectory
    foreach ($file in 'orca-slicer.exe','OrcaSlicer.dll','LICENSE.txt','resources') {
        if (!(Test-Path -LiteralPath (Join-Path $orcaDirectory $file))) { throw "Missing OrcaSlicer file: $file" }
    }
    Copy-Item -LiteralPath (Join-Path $root 'docs/deployment/ORCA_BINARY_NOTICE.txt') -Destination $payload
    $compiler = Join-Path $env:windir 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    $nativeHost = Join-Path $payload 'resources/OrcaHost.exe'
    $hostSource = Join-Path $root 'apps/windows/OrcaHost.cs'
    & $compiler /nologo /target:exe /platform:x64 /optimize+ "/out:$nativeHost" $hostSource
    if ($LASTEXITCODE -ne 0) { throw 'Windows native host compilation failed' }
    $testProfile = Join-Path $work 'SmokeProfile'
    $testMachine = Join-Path $testProfile 'OrcaSlicer/user/default/machine'
    New-Item -ItemType Directory -Path $testMachine | Out-Null
    $testPreset = Join-Path $testMachine 'Creator Lab.json'
    @{
        name = 'Creator Lab'
        inherits = 'Flashforge Creator 5 Pro 0.4 nozzle'
        host_type = 'flashforge'
        print_host = '192.168.88.12'
        flashforge_serial_number = 'LAB-SERIAL'
        printhost_apikey = 'LAB-CODE'
    } | ConvertTo-Json | Set-Content -LiteralPath $testPreset -Encoding utf8
    $process = Start-Process -FilePath (Join-Path $payload 'DoToPrintFarm.exe') -WindowStyle Hidden -PassThru `
        -ArgumentList @('--smoke-test', ('--user-data-dir="' + $testProfile + '"'))
    if (!$process.WaitForExit(90000)) { $process.Kill(); throw 'Windows app smoke test timed out' }
    if ($process.ExitCode -ne 0) { throw "Windows app smoke test failed ($($process.ExitCode))" }
    $testedUrl = (Get-Content -LiteralPath $testPreset -Raw | ConvertFrom-Json).print_host_webui
    if ($testedUrl -notmatch '^http://127\.0\.0\.1:\d+/device/[0-9a-f-]{36}/$') {
        throw 'Packaged app did not prepare the Flashforge Device tab'
    }
    $asset = Join-Path $out $assetName
    if (Test-Path -LiteralPath $asset) { throw "Artifact already exists: $asset" }
    Compress-Archive -LiteralPath $payload -DestinationPath $asset
    $digest = (Get-FileHash -LiteralPath $asset).Hash.ToLowerInvariant()
    $sums = @("$digest  $assetName")
    if ($BuildInstaller) {
        $iscc = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6/ISCC.exe'
        if (!(Test-Path -LiteralPath $iscc)) { throw 'Inno Setup 6 not found on the build host' }
        $releaseVersion = (Get-Content -LiteralPath (Join-Path $appDirectory 'package.json') -Raw | ConvertFrom-Json).version
        & $iscc "/DDotoVersion=$releaseVersion" "/DDotoPayload=$payload" "/O$out" (Join-Path $PSScriptRoot 'SETUP.iss')
        if ($LASTEXITCODE -ne 0) { throw 'Windows installer build failed' }
        $setupName = 'DoToPrintFarm-Windows-x64-Setup.exe'
        $setup = Join-Path $out $setupName
        $installTest = Join-Path $work 'Installed'
        $setupProcess = Start-Process -FilePath $setup -WindowStyle Hidden -PassThru -ArgumentList @(
            '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/NOCLOSEAPPLICATIONS',("/DIR=`"$installTest`"")
        )
        if (!$setupProcess.WaitForExit(120000)) { $setupProcess.Kill(); throw 'Windows installer test timed out' }
        if ($setupProcess.ExitCode -ne 0) { throw "Windows installer test failed ($($setupProcess.ExitCode))" }
        $installed = Start-Process -FilePath (Join-Path $installTest 'DoToPrintFarm.exe') -WindowStyle Hidden -PassThru -ArgumentList @(
            '--smoke-test', ('--user-data-dir="' + $testProfile + '"')
        )
        if (!$installed.WaitForExit(90000)) { $installed.Kill(); throw 'Installed app smoke test timed out' }
        if ($installed.ExitCode -ne 0) { throw "Installed app smoke test failed ($($installed.ExitCode))" }
        $installedUrl = (Get-Content -LiteralPath $testPreset -Raw | ConvertFrom-Json).print_host_webui
        if ($installedUrl -eq $testedUrl -or $installedUrl -notmatch '^http://127\.0\.0\.1:\d+/device/[0-9a-f-]{36}/$') {
            throw 'Installed app did not renew the Flashforge Device URL'
        }
        $uninstaller = Start-Process -FilePath (Join-Path $installTest 'unins000.exe') -WindowStyle Hidden -PassThru -ArgumentList @(
            '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART'
        )
        if (!$uninstaller.WaitForExit(90000)) { $uninstaller.Kill(); throw 'Windows uninstall test timed out' }
        if ($uninstaller.ExitCode -ne 0) { throw "Windows uninstall test failed ($($uninstaller.ExitCode))" }
        $sums += "$((Get-FileHash -LiteralPath $setup).Hash.ToLowerInvariant())  $setupName"
    }
    Set-Content -LiteralPath (Join-Path $out 'SHA256SUMS.txt') -Encoding ascii -Value $sums
    Write-Output $asset
} finally {
    $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
    $resolved = (Resolve-Path -LiteralPath $work -ErrorAction SilentlyContinue).Path
    if ($resolved -and $resolved.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path -Leaf $resolved) -match '^doto-win-[0-9a-f-]{36}$') {
        try {
            Remove-Item -LiteralPath $resolved -Recurse -Force -ErrorAction Stop
        } catch {
            if (Test-Path -LiteralPath $resolved) {
                Write-Warning 'The temporary build directory could not be fully cleaned.'
            }
        }
    }
}
