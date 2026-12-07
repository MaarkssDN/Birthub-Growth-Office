# BGO — backup/restore no Windows (GENESIS G04). NÃO homologado em Windows real.
# Wrapper fino de scripts\bgo-backup.mjs (implementação única, sem duplicação):
# delega com caminhos citados (suporta espaços/acentos) e propaga o exit code.
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\bgo-backup.ps1 backup
#   powershell -ExecutionPolicy Bypass -File scripts\bgo-backup.ps1 restore <dir-do-backup>
#   powershell -ExecutionPolicy Bypass -File scripts\bgo-backup.ps1 list
#   powershell -ExecutionPolicy Bypass -File scripts\bgo-backup.ps1 verify <dir-do-backup>
# Regras (as mesmas do .mjs): recusa com a API viva; restore sempre preserva o
# dataDir atual num snapshot prévio; manifest SHA-256 conferido. Caminhos padrão:
# dataDir .\var\pglite, saída .\var\backups (sobrescreva com --data-dir/--out).
param(
    [Parameter(Mandatory = $true)][ValidateSet('backup', 'restore', 'list', 'verify')][string]$Command,
    [string]$Path,
    [string]$DataDir,
    [string]$Out
)
. "$PSScriptRoot\bgo-common.ps1"

$root = Get-BgoRepoRoot
Assert-BgoNode
$node = (Get-Command node).Source
$script = Join-Path $root 'scripts\bgo-backup.mjs'
$args = @($script, $Command)
if ($Path) { $args += $Path }
if ($DataDir) { $args += @('--data-dir', $DataDir) }
if ($Out) { $args += @('--out', $Out) }
& $node @args
exit $LASTEXITCODE
