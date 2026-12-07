# BGO — helpers comuns dos scripts PowerShell (GENESIS G04).
# Dot-source: . "$PSScriptRoot\bgo-common.ps1"
# Regras: tudo em loopback (127.0.0.1); caminhos via Join-Path (suporta espaços
# e acentos); nenhuma credencial é impressa; erros param a execução ($ErrorActionPreference='Stop').
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$script:BgoRepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$script:BgoVarDir = Join-Path $script:BgoRepoRoot 'var'
$script:BgoApiPid = Join-Path $script:BgoVarDir 'bgo-api.pid'
$script:BgoWebPid = Join-Path $script:BgoVarDir 'bgo-web.pid'
$script:BgoWorkerPid = Join-Path $script:BgoVarDir 'bgo-worker.pid'

function Get-BgoRepoRoot { return $script:BgoRepoRoot }

function Assert-BgoNode {
    $node = Get-Command node -ErrorAction SilentlyContinue
    if (-not $node) { throw 'Node.js não encontrado no PATH. Instale Node.js >= 20 (https://nodejs.org) e tente de novo.' }
    $ver = (& node --version) -replace '^v', ''
    $major = [int]($ver.Split('.')[0])
    if ($major -lt 20) { throw "Node.js $ver é antigo demais; o BGO exige Node.js >= 20." }
    Write-Host "Node.js v$ver OK."
}

function Assert-BgoPnpm {
    $pnpm = Get-Command pnpm -ErrorAction SilentlyContinue
    if (-not $pnpm) { throw 'pnpm não encontrado no PATH. Instale com "npm install -g pnpm" (ou "corepack enable" + "corepack prepare pnpm@12.18.0 --activate").' }
    Write-Host "pnpm $(& pnpm --version) OK."
}

function Import-BgoEnv {
    # Carrega .env (se existir) para o processo atual, SEM imprimir valores.
    $envFile = Join-Path $script:BgoRepoRoot '.env'
    if (-not (Test-Path $envFile)) { return }
    foreach ($line in (Get-Content $envFile -Encoding UTF8)) {
        if ($line -match '^\s*#' -or $line -notmatch '=') { continue }
        $k, $v = $line.Split('=', 2)
        $k = $k.Trim(); $v = $v.Trim()
        if ($k -and -not [string]::IsNullOrEmpty($v)) { Set-Item "Env:$k" $v }
    }
}

function Assert-BgoLoopback {
    # Recusa qualquer bind externo: o BGO só opera em loopback.
    $host = if ($env:BGO_API_HOST) { $env:BGO_API_HOST } else { '127.0.0.1' }
    if ($host -notin @('127.0.0.1', 'localhost', '::1')) {
        throw "BGO_API_HOST deve ser loopback (127.0.0.1/localhost); recebido: $host. Bind externo é proibido."
    }
    $apiUrl = if ($env:VITE_API_URL) { $env:VITE_API_URL } else { 'http://127.0.0.1:4181' }
    $uri = $null
    if (-not [System.Uri]::TryCreate($apiUrl, [System.UriKind]::Absolute, [ref]$uri)) {
        throw "VITE_API_URL inválida: $apiUrl"
    }
    if ($uri.Host -notin @('127.0.0.1', 'localhost', '::1')) {
        throw "VITE_API_URL deve apontar para loopback; recebido: $apiUrl"
    }
}

function Get-BgoPortListener {
    param([int]$Port)
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Where-Object { $_.LocalAddress -eq '127.0.0.1' -or $_.LocalAddress -eq '::1' }
    return $conn
}

function Assert-BgoPortFree {
    param([int]$Port, [string]$Name)
    if (Get-BgoPortListener -Port $Port) {
        throw "Porta $Port ($Name) já está em uso em loopback. Pare o processo dono antes de continuar (bgo-stop.ps1)."
    }
}

function Get-BgoProcessOwner {
    # Retorna $true só se o processo (por PID) for um Node do PRÓPRIO repo.
    param([int]$Pid, [string]$MustContain)
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $Pid" -ErrorAction SilentlyContinue
    if (-not $proc) { return $false }
    return ($proc.CommandLine -like "*$MustContain*")
}

function Start-BgoProcess {
    # Inicia um processo Node do repo e grava o PID. Caminhos sempre citados.
    param([string]$Name, [string]$PidFile, [string]$FilePath, [string[]]$Arguments, [string]$WorkDir)
    $p = Start-Process -FilePath $FilePath -ArgumentList $Arguments -WorkingDirectory $WorkDir -PassThru -WindowStyle Hidden
    New-Item -ItemType Directory -Path (Split-Path $PidFile) -Force | Out-Null
    Set-Content -Path $PidFile -Value "$($p.Id)" -Encoding ASCII
    Write-Host "$Name iniciado (PID $($p.Id))."
    return $p
}

function Stop-BgoProcess {
    # Para o processo do PID file SOMENTE se for do próprio repo; nunca mata Node alheio.
    # O PID file guarda o PID do LANÇADOR (pnpm); a parada usa taskkill /T para
    # encerrar a árvore inteira (pnpm + node filho). Sem /T o node ficaria órfão.
    param([string]$Name, [string]$PidFile, [string]$MustContain)
    if (-not (Test-Path $PidFile)) { Write-Host "$Name: sem PID file (já parado?)."; return }
    $pid = [int](Get-Content $PidFile -TotalCount 1)
    if (-not (Get-BgoProcessOwner -Pid $pid -MustContain $MustContain)) {
        Write-Host "$Name: PID $pid não é mais um processo deste repo — removendo PID file."
        Remove-Item $PidFile -Force
        return
    }
    & taskkill /PID $pid /T /F | Out-Null
    Remove-Item $PidFile -Force
    Write-Host "$Name parado (PID $pid, árvore encerrada)."
}

function Wait-BgoHealth {
    # ASCENSION S14: a porta era fixa em 4181; agora usa o parâmetro -Port
    # (o start passa $apiPort; o default segue 4181).
    param([int]$TimeoutSeconds = 30, [int]$Port = 4181)
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $h = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 2
            if ($h.ok) { return $h }
        } catch { Start-Sleep -Seconds 1 }
    }
    throw 'API não ficou pronta (health) em ' + $TimeoutSeconds + 's. Veja os logs do processo.'
}
