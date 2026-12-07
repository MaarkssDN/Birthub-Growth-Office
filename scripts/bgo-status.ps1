# BGO — status/health no Windows (GENESIS G04). NÃO homologado em Windows real.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\bgo-status.ps1
# Mostra: processos (via PID files em var\), portas 4180/4181 em loopback e
# o /api/health (ok, mode, aiMode, simulated, persistence). Exit 1 se a API
# não responder ou se algum processo esperado estiver morto.
. "$PSScriptRoot\bgo-common.ps1"

$exit = 0
function Show-BgoProc {
    param([string]$Name, [string]$PidFile)
    if (-not (Test-Path $PidFile)) { Write-Host "$Name`: parado (sem PID file)"; return }
    $pid = [int](Get-Content $PidFile -TotalCount 1)
    $proc = Get-Process -Id $pid -ErrorAction SilentlyContinue
    if ($proc) { Write-Host "$Name`: rodando (PID $pid, $($proc.ProcessName))" }
    else { Write-Host "$Name`: PID file órfão (PID $pid morto)"; $script:exit = 1 }
}
Show-BgoProc -Name 'API' -PidFile $script:BgoApiPid
Show-BgoProc -Name 'Web' -PidFile $script:BgoWebPid
Show-BgoProc -Name 'Worker' -PidFile $script:BgoWorkerPid

# ASCENSION S14: as portas eram fixas em 4180/4181; agora respeitam
# BGO_WEB_PORT/BGO_API_PORT quando definidas (default 4180/4181).
$apiPort = if ($env:BGO_API_PORT) { [int]$env:BGO_API_PORT } else { 4181 }
$webPort = if ($env:BGO_WEB_PORT) { [int]$env:BGO_WEB_PORT } else { 4180 }
foreach ($port in @($webPort, $apiPort)) {
    $listening = Get-BgoPortListener -Port $port
    if ($listening) { Write-Host "Porta $port`: escutando em loopback (PID $($listening.OwningProcess))" }
    else { Write-Host "Porta $port`: livre" }
}

try {
    $h = Invoke-RestMethod -Uri "http://127.0.0.1:$apiPort/api/health" -TimeoutSec 3
    Write-Host ("Health: ok={0} mode={1} aiMode={2} simulated={3} persistence={4} workspace={5}" -f $h.ok, $h.mode, $h.aiMode, $h.simulated, $h.persistence, $h.workspace)
    if (-not $h.ok) { $exit = 1 }
} catch {
    Write-Host "Health: API NÃO responde em http://127.0.0.1:$apiPort/api/health"
    $exit = 1
}
exit $exit
