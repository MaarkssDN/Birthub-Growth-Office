# BGO — stop no Windows (GENESIS G04). NÃO homologado em Windows real.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\bgo-stop.ps1 [-Worker]
# Para API, Web (e Worker com -Worker) pelo PID file em var\, verificando que o
# processo pertence a este repo antes de encerrar (nunca mata Node alheio).
# A parada usa taskkill /T (árvore: pnpm + node filho).
param([switch]$Worker)
. "$PSScriptRoot\bgo-common.ps1"

Stop-BgoProcess -Name 'API' -PidFile $script:BgoApiPid -MustContain 'bgo/api'
Stop-BgoProcess -Name 'Web' -PidFile $script:BgoWebPid -MustContain 'bgo/web'
if ($Worker) {
    Stop-BgoProcess -Name 'Worker' -PidFile $script:BgoWorkerPid -MustContain 'bgo/worker'
}
Write-Host 'Stop concluído.'
