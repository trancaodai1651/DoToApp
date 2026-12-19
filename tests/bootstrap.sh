#!/usr/bin/env bash
set -euo pipefail
for p in scripts/bootstrap/*.sh; do
  bash -n "$p"
  if [[ "$p" == */verify-production.sh ]]; then bash "$p" 01 --help >/dev/null; else bash "$p" --help >/dev/null; fi
done
python3 -B tests/bootstrap.py
pwsh -NoProfile -NonInteractive -Command '
$ErrorActionPreference = "Stop"
$path = (Resolve-Path "scripts/windows/DEPLOY-DOTO.ps1").Path
$errors = $null
$tokens = $null
[void][System.Management.Automation.Language.Parser]::ParseFile($path,[ref]$tokens,[ref]$errors)
if ($errors.Count) { throw $errors[0] }
foreach ($argsCase in @(@{Action="Update"},@{Action="Rollback"},@{Action="Install"; Server="02"},@{Action="Tunnel"; Server="02"},@{Action="Install"; DashboardOnly=$true},@{Action="Verify"; Server="02"; DashboardOnly=$true})) {
    try { & $path @argsCase; throw "Did not reject" } catch {
        if ($_.Exception.Message -notmatch "Specify -Tag|Supply previous|paired changes|only allowed") { throw }
    }
    Write-Host ("Guard OK: " + $argsCase.Action)
}
Write-Host "PowerShell parsed and rejected unsafe parameter combinations"
exit 0'
