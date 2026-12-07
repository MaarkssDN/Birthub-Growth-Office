# bgo-gates.ps1 — Gates automatizados de qualidade (LOCAL e MANUAL, Windows).
#
# Espelho do scripts/bgo-gates.sh: typecheck, lint (com limite de warnings),
# testes, build, audit e cobertura; exit code agregado e relatório JSON +
# Markdown em var/gates/. Sem CI externo (bloqueio B5).
#
# Uso: .\scripts\bgo-gates.ps1 [-SkipCoverage] [-MaxWarnings N] [-ReportDir DIR]
# Exit: 0 somente se TODAS as verificações bloqueantes passarem.
#
# ATENÇÃO — NÃO TESTADO: PowerShell não existe no ambiente Linux onde este
# script foi escrito (registrado na ABS06-T07). Antes de confiar no gate no
# Windows, rodar com -SkipCoverage uma vez e conferir cada passo na saída.
# O .sh é a referência canônica; qualquer divergência de comportamento entre
# os dois deve ser resolvida a favor do .sh até homologação Windows (B-WIN).
param(
  [switch]$SkipCoverage,
  [int]$MaxWarnings = 95,          # baseline ABS05/ABS06-T05: 0 erros / 95 warnings
  [string]$ReportDir = ""
)
$ErrorActionPreference = "Continue"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RepoRoot

# pnpm no PATH (instalação via Corepack/standalone); Redis real p/ suítes BullMQ.
if (-not $env:REDISMS_SYSTEM_BINARY) {
  $cand = Join-Path $env:USERPROFILE "workspace\Birthub-Growth-Office\redis-linux\redis-server"
  if (Test-Path $cand) { $env:REDISMS_SYSTEM_BINARY = $cand }
}
if (-not $ReportDir) { $ReportDir = Join-Path $RepoRoot "var\gates" }
New-Item -ItemType Directory -Force -Path $ReportDir | Out-Null
$Stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$Log = Join-Path $ReportDir "gates-$Stamp.log"
$Json = Join-Path $ReportDir "gates-$Stamp.json"
$Md = Join-Path $ReportDir "gates-$Stamp.md"
"" | Out-File -FilePath $Log -Encoding utf8
$Results = [ordered]@{}
$Details = [ordered]@{}
function Say($msg) { $msg | Tee-Object -FilePath $Log -Append | Out-Host }
function Run-Step($Name, [scriptblock]$Block) {
  $t0 = Get-Date
  Say "### $Name — início $((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))"
  & $Block 2>&1 | Tee-Object -FilePath $Log -Append | Out-Host
  $rc = $LASTEXITCODE
  $dur = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
  $Results[$Name] = $rc
  $Details[$Name] = "${dur}s"
  if ($rc -eq 0) { Say "### $Name — PASS (${dur}s)" } else { Say "### $Name — FAIL (exit $rc, ${dur}s)" }
}

# ---- Pré-requisito: Redis real 6387 ----
try {
  $tcp = New-Object System.Net.Sockets.TcpClient
  $tcp.Connect("127.0.0.1", 6387); $tcp.Close()
  Say "pré-requisito: Redis 127.0.0.1:6387 acessível"
  $Results["pré-requisito"] = 0
} catch {
  Say "pré-requisito FALHOU: Redis 127.0.0.1:6387 inacessível — suba o Redis antes do gate"
  $Results["pré-requisito"] = 1
}
if (-not $env:REDISMS_SYSTEM_BINARY) { Say "AVISO: REDISMS_SYSTEM_BINARY não resolvido — suítes BullMQ podem falhar no beforeAll (B-ABS02-03)" }

# ---- 1. typecheck ----
Run-Step "typecheck" { pnpm typecheck }

# ---- 2. lint (0 erros; warnings <= MaxWarnings) ----
$LintLog = Join-Path $ReportDir "lint-$Stamp.log"
$t0 = Get-Date
pnpm lint 2>&1 | Tee-Object -FilePath $LintLog | Out-Host
$rc = $LASTEXITCODE
$LintErrors = 0; $LintWarnings = 0
foreach ($m in Select-String -Path $LintLog -Pattern '(\d+) problems \((\d+) errors, (\d+) warnings\)') {
  $LintErrors += [int]$m.Matches.Groups[2].Value
  $LintWarnings += [int]$m.Matches.Groups[3].Value
}
$dur = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
Say "### lint — exit $rc, errors=$LintErrors warnings=$LintWarnings (limite $MaxWarnings) (${dur}s)"
if (($rc -ne 0) -or ($LintErrors -gt 0) -or ($LintWarnings -gt $MaxWarnings)) { $Results["lint"] = 1; Say "### lint — FAIL" } else { $Results["lint"] = 0; Say "### lint — PASS" }
$Details["lint"] = "${dur}s"
Get-Content $LintLog | Add-Content $Log

# ---- 3. testes ----
Run-Step "testes" { pnpm test }

# ---- 4. build ----
Run-Step "build" { pnpm build }

# ---- 5. audit (0 vulnerabilidades em qualquer severidade) ----
$AuditLog = Join-Path $ReportDir "audit-$Stamp.log"
$t0 = Get-Date
pnpm audit 2>&1 | Tee-Object -FilePath $AuditLog | Out-Host
$rc = $LASTEXITCODE
$dur = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
$AuditSummary = if (Select-String -Path $AuditLog -Pattern "No known vulnerabilities found" -Quiet) { "0 vulnerabilities" } else { "ver audit-$Stamp.log" }
Say "### audit — exit $rc, $AuditSummary (${dur}s)"
if ($rc -ne 0) { $Results["audit"] = 1; Say "### audit — FAIL" } else { $Results["audit"] = 0; Say "### audit — PASS" }
$Details["audit"] = "${dur}s"
Get-Content $AuditLog | Add-Content $Log

# ---- 6. cobertura (pisos bloqueiam; meta 90/80 só é relatada) ----
if ($SkipCoverage) {
  Say "### cobertura — PULADA (-SkipCoverage)"
  $Results["cobertura"] = "skip"
} else {
  $CovLog = Join-Path $ReportDir "coverage-$Stamp.log"
  $t0 = Get-Date
  pnpm coverage 2>&1 | Tee-Object -FilePath $CovLog | Out-Host
  $rc = $LASTEXITCODE
  $dur = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
  Get-Content $CovLog | Add-Content $Log
  if ($rc -ne 0) {
    $Results["cobertura"] = 1
    Say "### cobertura — FAIL (a execução falhou, exit $rc)"
  } else {
    $summary = Get-Content (Join-Path $RepoRoot "coverage\coverage-summary.json") -Raw | ConvertFrom-Json
    $CovLines = $summary.total.lines.pct
    $CovBranches = $summary.total.branches.pct
    Say "### cobertura — linhas ${CovLines}% (piso 80%, meta 90%) | branches ${CovBranches}% (piso 61%, meta 80%)"
    if (($CovLines -ge 80) -and ($CovBranches -ge 61)) {
      $Results["cobertura"] = 0
      Say "### cobertura — PASS (pisos mantidos; distância p/ meta: linhas $(90 - $CovLines) p.p., branches $(80 - $CovBranches) p.p.)"
    } else {
      $Results["cobertura"] = 1
      Say "### cobertura — FAIL (abaixo do piso)"
    }
  }
  $Details["cobertura"] = "${dur}s"
}

# ---- Agregação ----
$Overall = 0
foreach ($v in $Results.Values) { if (($v -ne 0) -and ($v -ne "skip")) { $Overall = 1 } }
$mdLines = @("# Gates BGO — $Stamp (UTC)", "", "| verificação | resultado | detalhe |", "|---|---|---|")
foreach ($k in $Results.Keys) {
  $s = switch ($Results[$k]) { 0 { "PASS" } 1 { "FAIL" } "skip" { "SKIP" } default { "$($Results[$k])" } }
  $mdLines += "| $k | $s | $($Details[$k]) |"
}
$mdLines += "", "OVERALL: $(if ($Overall -eq 0) { 'PASS' } else { 'FAIL' })"
$mdLines | Out-File -FilePath $Md -Encoding utf8
Get-Content $Md | Out-Host
$jsonObj = [ordered]@{ stamp = $Stamp; overall = if ($Overall -eq 0) { "PASS" } else { "FAIL" } }
foreach ($k in $Results.Keys) { $jsonObj[$k] = "$($Results[$k])" }
$jsonObj | ConvertTo-Json | Out-File -FilePath $Json -Encoding utf8

Say "relatório: $Md"
Say "json: $Json"
Say "log: $Log"
if ($Overall -eq 0) { Say "GATES: PASS" } else { Say "GATES: FAIL" }
exit $Overall
