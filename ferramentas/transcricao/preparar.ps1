# Passo 1 (na sua máquina): prepara a lista de músicas para transcrever na nuvem.
#
# 1. Para cada música do Jamendo ainda sem busca de letra, chama a API (GET /api/musicas/{id}/letra),
#    que tenta o LRCLIB e a letra do Jamendo e grava o resultado. Assim a transcrição só pega o que
#    essas fontes, melhores, não têm.
# 2. Exporta as músicas do Jamendo que continuam sem letra para musicas-sem-letra.csv.
#
# Precisa da API rodando em http://localhost:8080 e lê a senha do banco em backend/.env.
# Uso, a partir da raiz do projeto:  .\ferramentas\transcricao\preparar.ps1

$ErrorActionPreference = 'Stop'
$raiz = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$api = 'http://localhost:8080/api'

$config = @{}
Get-Content (Join-Path $raiz 'backend\.env') | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } | ForEach-Object {
  $config[$Matches[1]] = $Matches[2]
}
$env:PGPASSWORD = $config['DB_PASSWORD']
$env:PGCLIENTENCODING = 'UTF8'
$usuario = if ($config['DB_USER']) { $config['DB_USER'] } else { 'postgres' }
$psql = (Get-Command psql -ErrorAction SilentlyContinue).Source
if (-not $psql) { $psql = (Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' | Select-Object -Last 1).FullName }

function Invoke-Banco([string]$sql) {
  & $psql -h localhost -U $usuario -d musica -At -c $sql
  if ($LASTEXITCODE -ne 0) { throw "psql falhou: $sql" }
}

try { Invoke-RestMethod "$api/musicas/1/letra" | Out-Null } catch {
  if (-not $_.Exception.Response) { throw 'A API não respondeu em http://localhost:8080. Suba o backend (./mvnw spring-boot:run) e rode de novo.' }
}

$ids = @(Invoke-Banco "select id from musicas where origem = 'JAMENDO' and not letra_buscada order by id")
Write-Host "Buscando letra no LRCLIB e no Jamendo para $($ids.Count) músicas..."
$falhas = 0
for ($i = 0; $i -lt $ids.Count; $i++) {
  Write-Progress -Activity 'Buscando letras' -Status "$($i + 1) de $($ids.Count)" -PercentComplete (100 * $i / [math]::Max(1, $ids.Count))
  try { Invoke-RestMethod "$api/musicas/$($ids[$i])/letra" -TimeoutSec 60 | Out-Null } catch { $falhas++ }
}
Write-Progress -Activity 'Buscando letras' -Completed
if ($falhas -gt 0) { Write-Warning "$falhas buscas falharam (rede?). Essas músicas ficam fora do CSV e podem ser tentadas de novo depois." }

# Só as que a busca terminou sem achar: falha de rede não marca letra_buscada e fica para a próxima.
$csv = Join-Path $PSScriptRoot 'musicas-sem-letra.csv'
$consulta = "select id, titulo, artista, duracao_segundos, audio_url from musicas where origem = 'JAMENDO' and letra is null and letra_buscada and audio_url is not null order by id"
& $psql -h localhost -U $usuario -d musica -c "\copy ($consulta) to '$($csv -replace '\\', '/')' with csv header"
if ($LASTEXITCODE -ne 0) { throw 'Não foi possível exportar o CSV.' }

$total = (Import-Csv $csv).Count
$minutos = [math]::Round(((Import-Csv $csv | Measure-Object -Property duracao_segundos -Sum).Sum) / 60)
Write-Host "Pronto: $total músicas sem letra ($minutos min de áudio) em $csv"
Write-Host 'Próximo passo: envie esse arquivo para o Colab ou Kaggle junto com transcrever.py (veja o README).'
