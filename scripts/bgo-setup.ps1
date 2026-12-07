# BGO — setup inicial no Windows (GENESIS G04).
# NÃO homologado em Windows real (revisado apenas; ver evidencias/genesis/g04/).
# Uso: powershell -ExecutionPolicy Bypass -File scripts\bgo-setup.ps1
# O que faz: verifica Node >= 20 e pnpm; cria .env a partir de .env.example
# (NUNCA sobrescreve um .env existente nem dados em var/); instala deps;
# gera o Prisma Client; roda o build. Não inicia serviços.
. "$PSScriptRoot\bgo-common.ps1"

$root = Get-BgoRepoRoot
Set-Location $root
Assert-BgoNode
Assert-BgoPnpm

$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $root '.env.example') $envFile
    Write-Host '.env criado a partir de .env.example — EDITE as senhas antes de subir a API.'
    Write-Host '  BGO_ADMIN_PASSWORD (Postgres/PGlite) e BGO_SEED_OWNER_PASSWORD (modo memória).'
} else {
    Write-Host '.env existente preservado (nunca sobrescrito pelo setup).'
}

Import-BgoEnv
Assert-BgoLoopback

Write-Host 'Instalando dependências (pnpm install)...'
& pnpm install
if ($LASTEXITCODE -ne 0) {
    # ABS06-T07 (S14-O01): a mensagem anterior era circular — dizia para
    # rodar "pnpm db:generate" quando o generate falhava pelo mesmo motivo
    # (download dos engines do CDN). Repetir o comando não resolve; o
    # operador precisa resolver o download dos engines.
    Write-Host 'pnpm install falhou no postinstall do Prisma (download dos engines do CDN bloqueado ou com falha).'
    Write-Host 'Tentando com --ignore-scripts (sem postinstall) e gerando o client em seguida...'
    & pnpm install --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw 'pnpm install --ignore-scripts falhou.' }
    Write-Host 'Se o "pnpm db:generate" abaixo falhar pelo mesmo motivo, NÃO adianta repeti-lo: o problema é o download dos engines.'
    Write-Host '  1) Libere o acesso a https://binaries.prisma.sh no proxy/firewall; ou'
    Write-Host '  2) Defina PRISMA_ENGINES_MIRROR para um espelho acessível e rode "pnpm db:generate" novamente; ou'
    Write-Host '  3) Copie engines pré-baixados para o cache local do Prisma e rode "pnpm db:generate" novamente.'
}

Write-Host 'Gerando Prisma Client (pnpm db:generate)...'
& pnpm db:generate
if ($LASTEXITCODE -ne 0) { throw 'pnpm db:generate falhou. Verifique a rede e rode novamente.' }

Write-Host 'Build (pnpm build)...'
& pnpm build
if ($LASTEXITCODE -ne 0) { throw 'pnpm build falhou.' }

Write-Host 'Aplicando migrations ao PGlite embutido (pnpm db:migrate:pglite)...'
Write-Host '  (Para Postgres externo, use "pnpm db:migrate" em vez deste passo.)'
& pnpm db:migrate:pglite
if ($LASTEXITCODE -ne 0) { throw 'pnpm db:migrate:pglite falhou.' }

Write-Host ''
Write-Host 'Setup concluído. Próximos passos:'
Write-Host '  powershell -ExecutionPolicy Bypass -File scripts\bgo-start.ps1    # sobe API + Web (produção)'
Write-Host '  powershell -ExecutionPolicy Bypass -File scripts\bgo-status.ps1   # health + processos'
Write-Host '  powershell -ExecutionPolicy Bypass -File scripts\bgo-stop.ps1     # para tudo'
