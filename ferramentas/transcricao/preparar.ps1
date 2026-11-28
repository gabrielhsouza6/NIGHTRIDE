# Passo 1 (na sua máquina): prepara os arquivos para transcrever na nuvem e para mesclar depois.
#
# 1. Para cada música do Jamendo ainda sem busca de letra, chama a API (GET /api/musicas/{id}/letra),
#    que tenta o LRCLIB e a letra do Jamendo e grava o resultado.
# 2. Exporta TODAS as músicas do Jamendo para musicas-jamendo.csv (vão para o Colab, onde o
#    transcrever.py e o reconhecer.py geram as letras com tempo por palavra).
# 3. Exporta as letras atuais dessas músicas para letras-atuais.csv, com um hash (atualizado) de cada
#    letra. O aplicar.py usa esse arquivo na mescla local e recusa gravar se a letra mudou no banco
#    desde esta exportação.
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
if ($falhas -gt 0) { Write-Warning "$falhas buscas falharam (rede?). Essas músicas ficam fora dos CSVs e podem ser tentadas de novo depois." }

function Export-Consulta([string]$consulta, [string]$arquivo) {
  & $psql -h localhost -U $usuario -d musica -c "\copy ($consulta) to '$($arquivo -replace '\\', '/')' with csv header"
  if ($LASTEXITCODE -ne 0) { throw "Não foi possível exportar $arquivo." }
}

$musicas = Join-Path $PSScriptRoot 'musicas-jamendo.csv'
$letras = Join-Path $PSScriptRoot 'letras-atuais.csv'
Export-Consulta "select id, titulo, artista, duracao_segundos, audio_url from musicas where origem = 'JAMENDO' and letra_buscada and audio_url is not null order by id" $musicas
Export-Consulta "select id, letra, letra_sincronizada, letra_origem, audio_url, md5(coalesce(letra,'') || chr(31) || coalesce(letra_sincronizada,'') || chr(31) || coalesce(letra_origem,'')) as atualizado from musicas where origem = 'JAMENDO' and letra_buscada and audio_url is not null order by id" $letras

# Só musicas-jamendo.csv é lido aqui: letras-atuais.csv tem letras com quebras de linha.
$lista = @(Import-Csv $musicas -Encoding UTF8)
$minutos = [math]::Round((($lista | Measure-Object -Property duracao_segundos -Sum).Sum) / 60)
Write-Host "Pronto: $($lista.Count) músicas do Jamendo ($minutos min de áudio) em $musicas"
Write-Host "Letras atuais em $letras"
Write-Host 'Próximo passo: envie musicas-jamendo.csv para o Colab junto com transcrever.py e reconhecer.py (veja o README).'
