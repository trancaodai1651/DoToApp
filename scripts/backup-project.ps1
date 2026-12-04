# Sao lưu mã nguồn DoToApp (kèm lịch sử Git) trên Windows.
#
# Đích lấy theo thứ tự: tham số -Destination, biến môi trường DOTO_BACKUP_DIR, hoặc khóa "backupDir"
# trong .doto-local.json (file nằm trong .gitignore). Ví dụ:
#   powershell -ExecutionPolicy Bypass -File scripts/backup-project.ps1 -Destination "E:\_TRAN CAO DAI\CODE\DotoApp"
#
# An toàn: chỉ dùng git clone/fetch (không node_modules, target, dist, .doto-data, file bị ignore);
# không xóa hay mirror đè; đích có thay đổi chưa commit, không phải repo Git, hoặc trùng workspace
# thì tạo snapshot mới có timestamp bên cạnh. Kết thúc bằng việc so commit SHA.
param([string]$Destination)
$ErrorActionPreference = 'Stop'

$Src = (git rev-parse --show-toplevel).Trim()
Set-Location $Src

if (-not $Destination) { $Destination = $env:DOTO_BACKUP_DIR }
if (-not $Destination -and (Test-Path '.doto-local.json')) {
  $Destination = (Get-Content '.doto-local.json' -Raw | ConvertFrom-Json).backupDir
}
if (-not $Destination) {
  Write-Error '[BACKUP] Chưa cấu hình thư mục đích. Dùng -Destination hoặc DOTO_BACKUP_DIR.'
  exit 2
}

$Qualifier = Split-Path -Qualifier $Destination -ErrorAction SilentlyContinue
if ($Qualifier -and -not (Test-Path "$Qualifier\")) {
  Write-Error "[BACKUP] Ổ $Qualifier không khả dụng. Backup BLOCKED."
  exit 3
}

$Branch = (git rev-parse --abbrev-ref HEAD).Trim()
$Sha = (git rev-parse HEAD).Trim()
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if (git status --porcelain) {
  Write-Warning "[BACKUP] Nguồn có thay đổi chưa commit; bản sao chỉ chứa commit $Sha."
}

function Get-SnapshotDir {
  $parent = Split-Path -Parent $Destination
  $base = Split-Path -Leaf $Destination
  return (Join-Path $parent "$($base)_snapshots\$Stamp")
}

$Target = $Destination
$Mode = 'clone'
if (Test-Path $Destination) {
  $destFull = (Resolve-Path $Destination).Path.TrimEnd('\')
  $srcFull = (Resolve-Path $Src).Path.TrimEnd('\')
  $isRepo = $false
  git -C $Destination rev-parse --is-inside-work-tree 2>$null | Out-Null
  if ($LASTEXITCODE -eq 0) { $isRepo = $true }
  if ($destFull -ieq $srcFull) {
    $Target = Get-SnapshotDir; $Mode = 'snapshot (đích trùng workspace)'
  } elseif ($isRepo) {
    if (git -C $Destination status --porcelain) {
      $Target = Get-SnapshotDir; $Mode = 'snapshot (đích có thay đổi chưa commit)'
    } else { $Mode = 'update' }
  } elseif (Get-ChildItem -Force $Destination | Select-Object -First 1) {
    $Target = Get-SnapshotDir; $Mode = 'snapshot (đích không phải repo Git)'
  }
}

Write-Host "[BACKUP] Nguồn: $Src ($Branch @ $Sha)"
Write-Host "[BACKUP] Đích: $Target — chế độ: $Mode"

if ($Mode -eq 'update') {
  git -C $Target fetch --quiet $Src '+refs/heads/*:refs/remotes/doto-source/*' '+refs/tags/*:refs/tags/*'
  git -C $Target checkout --quiet -B $Branch "refs/remotes/doto-source/$Branch"
} else {
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Target) | Out-Null
  git clone --quiet --no-hardlinks $Src $Target
  git -C $Target checkout --quiet -B $Branch "origin/$Branch" 2>$null
  if ($LASTEXITCODE -ne 0) { git -C $Target checkout --quiet $Sha }
}
if ($LASTEXITCODE -ne 0) { Write-Error '[BACKUP] Git thất bại.'; exit 1 }

node (Join-Path $Src 'scripts/verify-backup.mjs') "--source=$Src" "--backup=$Target"
exit $LASTEXITCODE
