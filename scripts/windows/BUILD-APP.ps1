param(
    [Parameter(Mandatory = $true)][string] $OutputDirectory
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$version = '45.8.2'
$checksum = '995589212D0DACEB6E37E828DCC565765C343ABA9BF2B7ACBC4F912C8B1BE3B3'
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
    Copy-Item -LiteralPath @((Join-Path $root 'apps/windows/package.json'),(Join-Path $root 'apps/windows/main.cjs')) -Destination $appDirectory
    $testProfile = Join-Path $work 'SmokeProfile'
    $process = Start-Process -FilePath (Join-Path $payload 'DoToPrintFarm.exe') -WindowStyle Hidden -PassThru `
        -ArgumentList @('--smoke-test', ('--user-data-dir="' + $testProfile + '"'))
    if (!$process.WaitForExit(30000)) { $process.Kill(); throw 'Windows app smoke test timed out' }
    if ($process.ExitCode -ne 0) { throw "Windows app smoke test failed ($($process.ExitCode))" }
    $asset = Join-Path $out $assetName
    if (Test-Path -LiteralPath $asset) { throw "Artifact already exists: $asset" }
    Compress-Archive -LiteralPath $payload -DestinationPath $asset
    $digest = (Get-FileHash -LiteralPath $asset).Hash.ToLowerInvariant()
    Set-Content -LiteralPath (Join-Path $out 'SHA256SUMS.txt') -Encoding ascii -Value "$digest  $assetName"
    Write-Output $asset
} finally {
    $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
    $resolved = (Resolve-Path -LiteralPath $work).Path
    if ($resolved.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path -Leaf $resolved) -match '^doto-win-[0-9a-f-]{36}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
