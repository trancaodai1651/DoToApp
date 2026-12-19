# Test command generation without SSH, Tailscale, sudo, or a real server.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$path = Join-Path $PSScriptRoot '../scripts/windows/DEPLOY-DOTO.ps1'
$tokens = $null
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($path,[ref]$tokens,[ref]$errors)
if (@($errors).Count) { throw $errors[0] }
foreach ($name in @('New-DotoHostProbe','New-DotoBootstrapCommand')) {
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
$global:LASTEXITCODE = 0
