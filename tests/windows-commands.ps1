# Test command generation without SSH, Tailscale, sudo, or a real server.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$path = Join-Path $PSScriptRoot '../scripts/windows/DEPLOY-DOTO.ps1'
$tokens = $null
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($path,[ref]$tokens,[ref]$errors)
if (@($errors).Count) { throw $errors[0] }
foreach ($name in @('New-DotoHostProbe','New-DotoBootstrapCommand','Get-DotoVaultSecret','New-DotoSecretStageCommand')) {
    $definition = $ast.Find({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name },$true)
    if (!$definition) { throw "Missing command generator $name" }
    . ([scriptblock]::Create($definition.Extent.Text))
}
function Assert-Equal {
    param([string]$Actual,[string]$Expected)
    if ($Actual -cne $Expected) { throw "Actual: $Actual; expected: $Expected" }
}
$repo = 'https://github.com/example/farm.git'
$sha = '0123456789abcdef0123456789abcdef01234567'
$flags = "--sha $sha --tag v0.1.1-rc.1 --proxy 8770 --edge 8771"
foreach ($role in @('01','02')) {
    $hostName = "dotoaicloud$role"
    $stageCommand = New-DotoSecretStageCommand -Role $role
    if (!$stageCommand.Contains('stage=$(mktemp /dev/shm/doto-farm-secret.XXXXXXXX)') -or !$stageCommand.Contains('cat > $stage')) { throw 'Missing secure pairing stdin staging' }
    if ($env:OS -ne 'Windows_NT') {
        & bash -n -c $stageCommand
        if ($LASTEXITCODE -ne 0) { throw 'Invalid pairing Bash command' }
    }
    $probe = New-DotoHostProbe -Name $hostName
    Assert-Equal $probe ('test x$(hostname -s) = x{0} && hostname && uptime' -f $hostName)
    $nativeProbe = & git -c "doto.probe=$probe" config --get doto.probe
    if ($LASTEXITCODE -ne 0) { throw 'Native argument roundtrip failed' }
    Assert-Equal $nativeProbe $probe
    foreach ($operation in @('audit','prepare','apply','rollback','verify','logs')) {
        $command = New-DotoBootstrapCommand -Role $role -Operation $operation -ToolsSha $sha -Repository $repo -Flags $flags
        $parts = @(
            ('test x$(hostname -s) = x{0}' -f $hostName),
            ('test x$(git remote get-url origin) = x{0}' -f $repo),
            ('test x$(git rev-parse HEAD) = x{0}' -f $sha),
            'test 0 = $(git status --porcelain --ignored | wc -l)',
            "exec bash scripts/bootstrap/install-doto$role.sh $operation $flags"
        )
        foreach ($part in $parts) {
            if (!$command.Contains($part)) { throw "Bash command missing $part" }
        }
        if (!$command.StartsWith("sudo -H bash -c 'set -eu; umask 077; ") -or !$command.EndsWith("'")) { throw 'Remote wrapper lost' }
        $nativeCommand = & git -c "doto.command=$command" config --get doto.command
        if ($LASTEXITCODE -ne 0) { throw 'Native argument roundtrip failed' }
        Assert-Equal $nativeCommand $command
        if ($env:OS -ne 'Windows_NT') {
            & bash -n -c $command
            if ($LASTEXITCODE -ne 0) { throw 'Invalid outer Bash command' }
            $inner = $command.Substring("sudo -H bash -c '".Length, $command.Length - "sudo -H bash -c '".Length - 1)
            & bash -n -c $inner
            if ($LASTEXITCODE -ne 0) { throw 'Invalid inner Bash command' }
        }
    }
    if ($env:OS -ne 'Windows_NT') {
        # Only execute the host probe with shell functions replacing hostname and uptime.
        $stub = 'hostname() { printf "%s\n" "$FAKE_HOST"; }; uptime() { printf "mock uptime\n"; }; '
        $env:FAKE_HOST = $hostName
        $observed = & bash -c ($stub + $probe)
        if ($LASTEXITCODE -ne 0) { throw 'Matching hostname was rejected' }
        Assert-Equal ($observed -join '|') "$hostName|mock uptime"
        $env:FAKE_HOST = 'unexpected-host'
        & bash -c ($stub + $probe)
        if ($LASTEXITCODE -eq 0) { throw 'Wrong hostname was accepted' }
        Remove-Item Env:FAKE_HOST
    }
    Write-Host "Role ${role}: literal Bash substitutions and native argument roundtrip OK"
}
if ($env:OS -eq 'Windows_NT') {
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
    $vault = Join-Path $dir 'pairing.xml'
    $dashboard = $null
    try {
        $one = Get-DotoVaultSecret -VaultPath $vault
        $two = Get-DotoVaultSecret -VaultPath $vault
        if ($one -cnotmatch '^[a-f0-9]{64}$' -or $one -cne $two) { throw 'Vault roundtrip failed' }
        if ((Get-Content -LiteralPath $vault -Raw).Contains($one)) { throw 'Vault contains plaintext' }
        $dashboard = Join-Path $dir 'dashboard.xml'
        $other = Get-DotoVaultSecret -VaultPath $dashboard
        if ($one -ceq $other -or $other -cnotmatch '^[a-f0-9]{64}$') { throw 'Secrets must be distinct' }
        if ((Get-Content -LiteralPath $dashboard -Raw).Contains($other)) { throw 'Dashboard vault contains plaintext' }
        Write-Host 'DPAPI pairing and dashboard secrets persisted without plaintext'
    } finally {
        if (Test-Path -LiteralPath $vault) { Remove-Item -LiteralPath $vault -Force }
        if ($dashboard -and (Test-Path -LiteralPath $dashboard)) { Remove-Item -LiteralPath $dashboard -Force }
        if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir }
    }
}
$global:LASTEXITCODE = 0
