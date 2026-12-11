# Install the PostgreSQL write-lease witness on the Windows witness PC (duketran-pc).
# Run in an elevated PowerShell: .\install-witness.ps1 -Config C:\path\to\lease.json
# The witness only votes; it never touches PostgreSQL. See docs/runbooks/postgres-lease.md.
param([Parameter(Mandatory = $true)][string]$Config)
$ErrorActionPreference = 'Stop'

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Run as administrator.' }

$python = (Get-Command py -ErrorAction SilentlyContinue).Source
$pythonArgs = @('-3', '-I')
if (-not $python) { $python = (Get-Command python -ErrorAction Stop).Source; $pythonArgs = @('-I') }

$root = Join-Path $env:ProgramData 'DotoHA'
New-Item -ItemType Directory -Force (Join-Path $root 'state') | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'ha_lease.py') (Join-Path $root 'ha_lease.py') -Force

$settings = Get-Content $Config -Raw | ConvertFrom-Json
if ($settings.node -ne 'duketran-pc') { Write-Warning "Config node is $($settings.node)" }
$settings | Add-Member -NotePropertyName state -NotePropertyValue (Join-Path $root 'state') -Force
$target = Join-Path $root 'lease.json'
$settings | ConvertTo-Json -Depth 4 | Set-Content -Encoding utf8 $target
& $python @pythonArgs -c "import sys; sys.path.insert(0, r'$root'); import ha_lease; ha_lease.load_config(r'$target')"
if ($LASTEXITCODE -ne 0) { throw 'Invalid lease config.' }

# Only SYSTEM and administrators may read the shared key or change the witness.
icacls $root /inheritance:r /grant:r 'SYSTEM:(OI)(CI)F' 'Administrators:(OI)(CI)F' | Out-Null

$port = [int]($settings.listen -split ':')[-1]
Get-NetFirewallRule -DisplayName 'DotoHA witness' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName 'DotoHA witness' -Direction Inbound -Protocol TCP -LocalPort $port `
  -RemoteAddress 100.64.0.0/10 -Action Allow -Profile Any | Out-Null

$argument = (($pythonArgs + @("`"$root\ha_lease.py`"", 'witness', "`"$target`"")) -join ' ')
$action = New-ScheduledTaskAction -Execute $python -Argument $argument -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtStartup
$taskSettings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName 'DotoHA Witness' -Action $action -Trigger $trigger -Settings $taskSettings `
  -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
Stop-ScheduledTask -TaskName 'DotoHA Witness' -ErrorAction SilentlyContinue
Start-ScheduledTask -TaskName 'DotoHA Witness'
Start-Sleep -Seconds 3
Get-ScheduledTask -TaskName 'DotoHA Witness' | Select-Object TaskName, State
Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object LocalAddress, LocalPort
