[CmdletBinding()]
param(
    [ValidateSet('Audit','Install','Status','Update','Verify','Backup','Rollback','Logs','TunnelStatus','Tunnel')]
    [string]$Action = 'Status',
    [ValidateSet('All','01','02')][string]$Server = 'All',
    [ValidatePattern('^v\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$')][string]$Tag = 'v0.1.1-rc.1',
    [ValidatePattern('^[a-f0-9]{40}$')][string]$Sha = '85e43f4bd0838bfa07903f9e594ebb666db834b4',
    [ValidateRange(1024,65535)][int]$ProxyPort = 8770,
    [ValidateRange(1024,65535)][int]$EdgePort = 8771,
    [switch]$SchemaCompatible
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$repo = 'https://github.com/trancaodai1651/DoToApp.git'
$pin = '85e43f4bd0838bfa07903f9e594ebb666db834b4'
if ($ProxyPort -eq $EdgePort) { throw 'Ports must differ' }
if ($Action -eq 'Install' -and ($Sha -cne $pin -or $Tag -cne 'v0.1.1-rc.1')) { throw 'Install is pinned' }
if ($Action -in 'Update','Rollback','Install' -and $Server -ne 'All') { throw 'Use -Server All for paired changes' }
if ($Action -eq 'Update' -and !($PSBoundParameters.ContainsKey('Tag') -and $PSBoundParameters.ContainsKey('Sha'))) { throw 'Specify -Tag and -Sha for a published, tested update' }
if ($Action -eq 'Rollback' -and (!$SchemaCompatible -or !$PSBoundParameters.ContainsKey('Sha'))) { throw 'Supply previous -Sha and -SchemaCompatible after schema review' }
if ($Action -like 'Tunnel*' -and $Server -eq '02') { throw 'Tunnel is only allowed on 01' }
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$tools = git -C $root rev-parse --verify HEAD
if ($LASTEXITCODE -ne 0 -or $tools -cnotmatch '^[0-9a-f]{40}$') { throw 'Run from a Git checkout of the bootstrap commit' }
$remote = git -C $root remote get-url origin
if ($LASTEXITCODE -ne 0 -or $remote -cne $repo) { throw 'Wrong Git origin' }
$changed = git -C $root status --porcelain -- scripts/bootstrap scripts/windows
if ($LASTEXITCODE -ne 0 -or $changed) { throw 'Use clean bootstrap files' }
$sshPath = (Get-Command ssh.exe -CommandType Application).Source
$tsPath = (Get-Command tailscale.exe -CommandType Application).Source
$state = & $tsPath status --json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $state.BackendState -ne 'Running') { throw 'Start Tailscale first' }
# Use single-quoted format strings for Bash substitutions. PowerShell must
# preserve the literal $(...) until the command reaches the remote shell.
function New-DotoHostProbe {
    param([string]$Name)
    'test x$(hostname -s) = x{0} && hostname && uptime' -f $Name
}
function New-DotoBootstrapCommand {
    param([string]$Role,[string]$Operation,[string]$ToolsSha,[string]$Repository,[string]$Flags)
    $dir = "/opt/doto-print-farm-tools/$ToolsSha"
    $script = "scripts/bootstrap/install-doto$Role.sh"
    $command = @(
        'set -eu',
        'umask 077',
        ('test x$(hostname -s) = xdotoaicloud{0}' -f $Role),
        "if ! command -v git >/dev/null; then apt-get update && apt-get install --no-remove -y git ca-certificates; fi",
        "if ! test -d $dir; then git clone -q --no-checkout $Repository $dir && git -C $dir checkout -q --detach $ToolsSha; fi",
        "cd $dir",
        ('test x$(git remote get-url origin) = x{0}' -f $Repository),
        ('test x$(git rev-parse HEAD) = x{0}' -f $ToolsSha),
        'test 0 = $(git status --porcelain --ignored | wc -l)',
        "exec bash $script $Operation $Flags"
    ) -join '; '
    return "sudo -H bash -c '$command'"
}

$targets = @{}
$roles = @('01','02')
if ($Server -ne 'All') { $roles = @($Server) }
if ($Action -like 'Tunnel*') { $roles = @('01') }
foreach ($id in $roles) {
    $name = "dotoaicloud$id"
    $peers = @($state.Peer.PSObject.Properties | ForEach-Object { $_.Value } | Where-Object { $_.HostName -ceq $name })
    if ($peers.Count -ne 1 -or !$peers[0].Online) { throw "Missing, ambiguous or offline peer $name" }
    $addresses = @($peers[0].TailscaleIPs | Where-Object { $_ -match '^100\.\d{1,3}\.\d{1,3}\.\d{1,3}$' })
    if ($addresses.Count -ne 1) { throw "No Tailscale IPv4 for $name" }
    $targets[$id] = @('-o','ConnectTimeout=12','-o','StrictHostKeyChecking=yes','-o',"HostKeyAlias=$name","trancaodai@$($addresses[0])")
    $arguments = $targets[$id]
    $probe = New-DotoHostProbe -Name $name
    & $sshPath @arguments $probe
    if ($LASTEXITCODE -ne 0) { throw "SSH or hostname failed for $name. Check the host key and login." }
}
function Invoke-DotoFarm {
    param([string]$Role,[string]$Operation)
    $arguments = $targets[$Role]
    $flags = "--sha $Sha --tag $Tag --proxy $ProxyPort --edge $EdgePort"
    if ($Operation -eq 'rollback') { $flags += ' --schema-compatible' }
    if ($Operation -eq 'verify-public') { $Operation = 'verify'; $flags += ' --public' }
    $command = New-DotoBootstrapCommand -Role $Role -Operation $Operation -ToolsSha $tools -Repository $repo -Flags $flags
    Write-Host "[$Role] $Operation"
    & $sshPath -tt @arguments $command
    if ($LASTEXITCODE -ne 0) { throw "Stopped on $Role during $Operation. Review health and deployment history." }
}
function Test-DotoAccess {
    Resolve-DnsName '3d.cloud09.id.vn' -ErrorAction Stop | Select-Object Name,Type
    foreach ($path in @('/','/health/','/api/printers','/camera/check')) {
        $result = & curl.exe -sS --max-time 18 --proto '=https' -o NUL -w '%{http_code} %{redirect_url}' "https://3d.cloud09.id.vn$path"
        if ($LASTEXITCODE -ne 0 -or $result -notmatch '^30[237] https://[a-z0-9-]+\.cloudflareaccess\.com/cdn-cgi/access/login/') { throw "Check DNS, TLS and Access for $path" }
        Write-Host "$path Access redirect verified. Authorized browser verification still required."
    }
}
if ($Action -in 'Install','Update') {
    foreach ($id in $roles) { Invoke-DotoFarm $id 'audit' }
    foreach ($id in $roles) { Invoke-DotoFarm $id 'prepare' }
    foreach ($id in $roles) { Invoke-DotoFarm $id 'apply' }
    Invoke-DotoFarm '02' 'verify'
    if ($Action -eq 'Install') {
        Invoke-DotoFarm '01' 'verify'
        Write-Host 'Private deployment verified. Use -Action Tunnel with scoped Cloudflare credentials.'
    } else {
        Invoke-DotoFarm '01' 'verify-public'
        Test-DotoAccess
    }
} elseif ($Action -eq 'Rollback') {
    foreach ($id in $roles) { Invoke-DotoFarm $id 'backup' }
    foreach ($id in $roles) { Invoke-DotoFarm $id 'rollback' }
    Invoke-DotoFarm '02' 'verify'
    Invoke-DotoFarm '01' 'verify-public'
    Test-DotoAccess
} else {
    $operation = $Action.ToLowerInvariant()
    if ($Action -eq 'TunnelStatus') { $operation = 'tunnel-status' }
    foreach ($id in $roles) { Invoke-DotoFarm $id $operation }
    if ($Action -like 'Tunnel*' -or ($Action -eq 'Verify' -and '01' -in $roles)) { Test-DotoAccess }
}
