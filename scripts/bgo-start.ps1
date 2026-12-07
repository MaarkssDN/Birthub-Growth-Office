# BGO — start no Windows (GENESIS G04). NÃO homologado em Windows real.
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\bgo-start.ps1 [-Dev] [-Worker]
# Padrão (produção): usa o BUILD — exige `pnpm build` prévio e sobe
#   API:  pnpm --filter @bgo/api run start:prod   (node dist, 127.0.0.1:4181)
#   Web:  pnpm --filter @bgo/web run preview      (dist, 127.0.0.1:4180)
# -Dev: usa tsx/vite (pnpm dev:api / dev:web). -Worker: sobe também o worker
#   (start:prod em produção, dev em -Dev).
# Grava PID files em var\ (bgo-api.pid, bgo-web.pid, bgo-worker.pid) e aguarda
# o health da API. Recusa porta ocupada e bind não-loopback. Não imprime segredos.
param(
    [switch]$Dev,
    [switch]$Worker
)
. "$PSScriptRoot\bgo-common.ps1"

$root = Get-BgoRepoRoot
Set-Location $root
Assert-BgoNode
Assert-BgoPnpm
Import-BgoEnv
Assert-BgoLoopback

$apiPort = if ($env:BGO_API_PORT) { [int]$env:BGO_API_PORT } else { 4181 }
$webPort = if ($env:BGO_WEB_PORT) { [int]$env:BGO_WEB_PORT } else { 4180 }
Assert-BgoPortFree -Port $apiPort -Name 'API'
Assert-BgoPortFree -Port $webPort -Name 'Web'

# ASCENSION S14 (A-S14-01): topologia do Redis embutido — o WORKER é o dono
# do Redis embutido (BGO_REDIS_EMBEDDED=1). Espelho do bgo-start.sh: se o
# usuário pediu o embutido e ainda não há BGO_REDIS_URL, a API/Web passam a
# apontar para o Redis do worker (127.0.0.1:6387) e o worker é lançado SEM
# BGO_REDIS_URL no ambiente (senão a API tentaria subir um SEGUNDO Redis
# embutido na mesma porta 6387 e /api/missions/enqueue cairia para 503).
# Quando o usuário já definiu BGO_REDIS_URL (Redis externo), nada muda.
$workerOwnsEmbeddedRedis = $false
if ($Worker -and $env:BGO_REDIS_EMBEDDED -eq '1' -and -not $env:BGO_REDIS_URL) {
    $env:BGO_REDIS_URL = 'redis://127.0.0.1:6387'
    $workerOwnsEmbeddedRedis = $true
}

if (-not $Dev) {
    foreach ($dist in @('apps\api\dist\index.cjs', 'apps\web\dist\index.html')) {
        if (-not (Test-Path (Join-Path $root $dist))) {
            throw "Build ausente ($dist). Rode primeiro: pnpm build  (ou use -Dev)"
        }
    }
    if ($Worker -and -not (Test-Path (Join-Path $root 'apps\worker\dist\index.cjs'))) {
        throw 'Build do worker ausente (apps\worker\dist\index.cjs). Rode: pnpm build'
    }
}

$pnpm = (Get-Command pnpm).Source
# ABS06-T07: o Web NÃO honra BGO_WEB_PORT sozinho — o vite.config.ts e os
# scripts "dev"/"preview" fixam --port 4180. Sem repassar a porta, um
# BGO_WEB_PORT customizado faria o start checar a porta errada e o Web
# subir na 4180 de qualquer jeito.
# ABS08-T01 (B-WIN): o "--" usado aqui era o MESMO padrão do bug do
# bgo-start.sh corrigido na ABS07-T06(b) — verificado no Linux: com "--" o
# "--" chega ao vite, que ignora tudo depois dele (o vite subiu na 4180
# mesmo com "-- --port 4182"). O comentário original desta seção afirmava
# "verificado: vite preview --port 4180 --port 4185 sobe na 4185" — mas esse
# comando NÃO contém "--", ou seja, a evidência citada não cobria a forma
# com "--" que o código usava. Por leitura, o .ps1 tinha o mesmo defeito:
# `pnpm run preview -- --port 4185` => `vite preview --port 4180 ... --
# --port 4185` => vite ignora o --port 4185 e fica na 4180, enquanto o
# script checaria a 4185. Corrigido por leitura (removido o "--", espelho do
# fix do .sh): os flags vão SEM "--" e o último --port vence. NÃO EXECUTADO
# em Windows real (sem Windows aqui; B-WIN) — verificar na homologação
# Windows do Marcelo antes de confiar no comportamento no Windows.
if ($Dev) {
    Start-BgoProcess -Name 'API (dev)' -PidFile $script:BgoApiPid -FilePath $pnpm `
        -Arguments @('--filter', '@bgo/api', 'run', 'dev') -WorkDir $root
    Start-BgoProcess -Name 'Web (dev)' -PidFile $script:BgoWebPid -FilePath $pnpm `
        -Arguments @('--filter', '@bgo/web', 'run', 'dev', '--port', "$webPort", '--host', '127.0.0.1') -WorkDir $root
} else {
    Start-BgoProcess -Name 'API' -PidFile $script:BgoApiPid -FilePath $pnpm `
        -Arguments @('--filter', '@bgo/api', 'run', 'start:prod') -WorkDir $root
    Start-BgoProcess -Name 'Web' -PidFile $script:BgoWebPid -FilePath $pnpm `
        -Arguments @('--filter', '@bgo/web', 'run', 'preview', '--port', "$webPort", '--host', '127.0.0.1') -WorkDir $root
}
if ($Worker) {
    $workerScript = if ($Dev) { 'dev' } else { 'start:prod' }
    if ($workerOwnsEmbeddedRedis) {
        # Worker dono do embutido: remove BGO_REDIS_URL só do ambiente dele.
        Remove-Item Env:BGO_REDIS_URL -ErrorAction SilentlyContinue
    }
    Start-BgoProcess -Name 'Worker' -PidFile $script:BgoWorkerPid -FilePath $pnpm `
        -Arguments @('--filter', '@bgo/worker', 'run', $workerScript) -WorkDir $root
    if ($workerOwnsEmbeddedRedis) { $env:BGO_REDIS_URL = 'redis://127.0.0.1:6387' }
}

$health = Wait-BgoHealth -TimeoutSeconds 30 -Port $apiPort
Write-Host ("API pronta: mode={0} aiMode={1} simulated={2} persistence={3}" -f $health.mode, $health.aiMode, $health.simulated, $health.persistence)
Write-Host "Web: http://127.0.0.1:$webPort  |  API: http://127.0.0.1:$apiPort/api/health"
