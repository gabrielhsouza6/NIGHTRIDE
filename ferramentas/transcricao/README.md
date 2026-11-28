# Transcrição de letras na nuvem

Reconhece com o Whisper a letra, com o tempo de cada palavra, das músicas do Jamendo, e grava no banco o que for aprovado. A transcrição roda numa GPU T4 gratuita (Google Colab ou Kaggle), com o modelo `large-v3`, o mais preciso. Na máquina local (i5-1235U, só CPU) o `large-v3` seria lento demais; o modelo `small` roda em cerca de 40 s por música, com qualidade menor (veja `--dispositivo cpu`).

O fluxo tem 4 passos, e só o 2 roda na nuvem:

| Passo | Onde | O que faz | Sai |
|---|---|---|---|
| 1. `preparar.ps1` | sua máquina | busca as letras pela API e exporta a lista de músicas e as letras atuais | `musicas-jamendo.csv`, `letras-atuais.csv` |
| 2. `transcrever.py` | Colab ou Kaggle | transcreve as músicas, com tempo por palavra | `transcricoes-palavras.jsonl` |
| 3. `mesclar.py` | sua máquina | compara a transcrição com a letra atual e propõe o que fazer em cada música | `PASTA/relatorio.html`, `PASTA/decisoes.csv`, `PASTA/resultado.jsonl` |
| 4. `aplicar.py` | sua máquina | grava no banco só o que você aprovou | letras com origem `TRANSCRICAO` (ou a origem já existente, nos casos de tempos) |

Nada é gravado no banco antes do passo 4, e o passo 4 só grava com `--confirmar`.

## 1. Preparar a lista (na sua máquina)

Com o PostgreSQL e a API rodando (`./mvnw spring-boot:run` em `backend/`), a partir da raiz do projeto:

```powershell
.\ferramentas\transcricao\preparar.ps1
```

O script pede a letra de cada música do Jamendo ainda não buscada (a API tenta o LRCLIB e o Jamendo e guarda o que achar) e exporta, em `ferramentas\transcricao\`:

- `musicas-jamendo.csv`: as músicas do Jamendo que já tiveram a letra buscada (`letra_buscada`) e têm `audio_url`, com ou sem letra, para enviar ao Colab. As que falharam na busca (rede) ficam de fora;
- `letras-atuais.csv`: a letra atual das mesmas músicas, com um hash (`atualizado`) que o passo 4 usa para saber se a letra mudou depois, e o `audio_url` de cada uma (o relatório do passo 3 mostra um link "ouvir").

Na primeira vez, com cerca de 280 músicas, leva uns 10 minutos. Em rede com inspeção de HTTPS (Fortinet), as buscas falham e as músicas ficam de fora: rode em outra rede.

## 2. Transcrever (Colab ou Kaggle)

### Google Colab

1. Novo notebook. Em **Ambiente de execução → Alterar o tipo de ambiente de execução**, escolha **GPU T4**.
2. Envie `transcrever.py`, `reconhecer.py` (ele guarda os limites de qualidade que o `transcrever.py` importa) e `musicas-jamendo.csv` pelo painel de arquivos (ícone de pasta, à esquerda).
3. Rode as células:

Tempo estimado: ~40 min para ~280 músicas numa T4 (estimativa, não medida).

```python
!pip install -q faster-whisper "av<16" "ctranslate2==4.5.0" nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*"

# O driver do Colab é mais antigo que o CUDA das versões novas do CTranslate2 ("CUDA driver version is
# insufficient"). A 4.5.0 usa CUDA 12, cujas bibliotecas (libcublas.so.12, cuDNN 9) vêm destes pacotes.
import os, nvidia.cublas.lib, nvidia.cudnn.lib
os.environ['LD_LIBRARY_PATH'] = ':'.join([
    nvidia.cublas.lib.__path__[0], nvidia.cudnn.lib.__path__[0], os.environ.get('LD_LIBRARY_PATH', ''),
])
```

```python
# Guarda o progresso no Drive: se o Colab desconectar, rodar de novo continua de onde parou.
from google.colab import drive
drive.mount('/content/drive')
```

```python
!python transcrever.py --entrada musicas-jamendo.csv --saida /content/drive/MyDrive/nightride/transcricoes-palavras.jsonl
```

4. Baixe `MyDrive/nightride/transcricoes-palavras.jsonl` do Drive.

### Kaggle

1. Novo notebook. No painel **Settings**: **Accelerator → GPU T4 x2** e **Internet → On** (precisa de telefone verificado na conta).
2. **Add Input → Upload** com `transcrever.py`, `reconhecer.py` e `musicas-jamendo.csv` (vão para `/kaggle/input/<nome-do-dataset>/`).
3. Rode:

```python
!pip install -q faster-whisper "av<16"
!python /kaggle/input/<nome-do-dataset>/transcrever.py \
    --entrada /kaggle/input/<nome-do-dataset>/musicas-jamendo.csv \
    --saida /kaggle/working/transcricoes-palavras.jsonl
```

4. Baixe `transcricoes-palavras.jsonl` em **Output** (`/kaggle/working`). O Kaggle apaga `/kaggle/working` quando a sessão termina: baixe antes de fechar.

### Opções

| Opção | Efeito |
|---|---|
| `--limite 5` | Só as 5 primeiras. Bom para conferir a qualidade antes de rodar tudo |
| `--modelo turbo` | `large-v3-turbo`: cerca de 2× mais rápido, um pouco pior fora do inglês. Padrão: `large-v3` |
| `--separar-voz` | Isola a voz com o Demucs antes de transcrever (instale antes: `!pip install -q demucs`). Mais lento, bem mais preciso em músicas com instrumental pesado |
| `--lote 8` | Lote menor na GPU, se aparecer erro de memória (padrão 16) |
| `--dispositivo cpu --modelo small` | Roda sem GPU (na máquina local, por exemplo). Instale com `pip install faster-whisper "av<16"` |

## Por que sem detector de voz

O detector de voz que acompanha o faster-whisper (Silero VAD) é treinado com fala: numa música cantada ele marcou tudo como silêncio e a transcrição saiu vazia. O script manda a música em janelas fixas de 30 s e decide depois, trecho a trecho, pela confiança do próprio Whisper. Num teste com 4 faixas do acervo, a cantada ("She Told me", Antarhes) saiu com a letra certa e as 3 instrumentais foram recusadas (`sem_voz` ou `descartada`).

## O que sai

Uma linha JSON por música, com o tempo de cada palavra (`word_timestamps=True`), por exemplo:

```json
{"id": 186, "titulo": "She Told me", "artista": "Antarhes", "modelo": "large-v3", "situacao": "ok",
 "idioma": "en", "duracao": 185.2, "palavras": [{"texto": "night", "inicio": 12.4, "fim": 12.7}],
 "segundos_gastos": 21.3}
```

`palavras` só vem preenchida em `ok`. O `mesclar.py` (passo 3) lê `situacao`, `duracao` e `palavras`.

| `situacao` | Significado |
|---|---|
| `ok` | Letra aproveitável, com palavras e tempos |
| `sem_voz` | Instrumental ou só ruído (nenhum trecho com texto) |
| `descartada` | O Whisper produziu texto, mas curto, repetitivo ou de baixa confiança (alucinação comum em trechos instrumentais) |
| `erro` | Download ou transcrição falhou; rodar de novo tenta outra vez |

Rodar de novo com o mesmo `--saida` pula as músicas já feitas (menos as com `erro`).

Os arquivos `.csv`, `.jsonl`, `.html`, `.sql` e a pasta de revisão (`revisao/`) desta pasta ficam fora do git: têm letras reais do acervo.

## 3. Mesclar e revisar (na sua máquina)

Coloque `transcricoes-palavras.jsonl` (baixado no passo 2) e `letras-atuais.csv` nesta pasta e rode, escolhendo uma pasta de saída:

```powershell
python mesclar.py --transcricoes transcricoes-palavras.jsonl --letras letras-atuais.csv --saida revisao
```

Gera em `revisao\`:

- `relatorio.html`: abra no navegador. Mostra, música a música, com um link "ouvir" para o áudio, a letra atual ao lado da proposta, verso a verso. Cada verso vem marcado como **cópia da referência** (texto da letra atual com o tempo do que foi ouvido), **do modelo** (texto que o Whisper ouviu) ou **não ouvido** (verso da letra atual que não apareceu no áudio, com tempo estimado). A letra gravada mantém as linhas em branco (fim de estrofe) da letra atual, nos mesmos pontos; versos copiados ou do modelo não ganham linhas em branco;
- `decisoes.csv`: uma linha por música (`id;titulo;artista;classe;decisao;observacao`) para você decidir. O separador é `;` (UTF-8 com BOM) para o Excel em português abrir já em colunas. Título, artista ou observação que comecem com `=`, `+`, `-` ou `@` ganham um `'` na frente, para o Excel não os tratar como fórmula;
- `resultado.jsonl`: a letra proposta de cada música, que o passo 4 grava.

A `classe` diz o que a proposta faz com a música:

| `classe` | Significado | `decisao` padrão |
|---|---|---|
| `sem_mudanca` | Não há nada aproveitável para mudar: a música não tem linha na transcrição, ou a transcrição está `sem_voz`, `descartada` ou com `erro`, ou não ouviu nenhuma palavra. A letra atual fica como está (não quer dizer que ela esteja conferida e certa) | `manter` |
| `tempos` | A letra atual fica; só ganha o tempo por palavra | `aplicar` |
| `completar` | A letra atual fica e ganha versos que o modelo ouviu e ela não tinha (um refrão perdido, por exemplo) | `aplicar` |
| `substituir` | A transcrição não bate com a letra atual (provavelmente é de outra música): a proposta é só o texto do modelo | `revisar` |
| `transcrever` | A música não tinha letra: a proposta é o texto do modelo | `aplicar` (`manter` se a letra atual já é `TRANSCRICAO`) |

Para revisar, leia o relatório e edite a coluna `decisao` do `decisoes.csv` (no Excel, no Bloco de Notas ou onde preferir). O passo 4 lê o arquivo com `;` ou `,` como separador e em UTF-8 ou em ANSI (o "CSV" comum do Excel, cp1252):

| `decisao` | Efeito |
|---|---|
| `aplicar` | O passo 4 grava essa música |
| `manter` | Fica como está |
| `revisar` | Ainda não decidida: o passo 4 não grava. É o padrão só da classe `substituir` |

Só as linhas `aplicar` são gravadas, e `tempos`, `completar` e `transcrever` já vêm como `aplicar`: se não editar, o `--confirmar` grava essas músicas. Confira o relatório antes. Se você mudar uma decisão, salve o arquivo na mesma pasta com o mesmo nome.

## 4. Aplicar no banco (na sua máquina)

Com o PostgreSQL rodando e a mesma pasta de saída do passo 3:

```powershell
python aplicar.py revisao              # só mostra o plano, sem gravar
python aplicar.py revisao --confirmar  # grava, numa transação
```

A conexão usa o mesmo usuário e a mesma senha do `preparar.ps1` (`backend/.env`, host `localhost`) e nunca pede senha. `--banco NOME` escolhe outro banco (padrão `musica`), para ensaiar numa cópia antes: `createdb -h localhost -U postgres -T musica musica_copia` (sem outras conexões abertas no `musica`) e `python aplicar.py revisao --banco musica_copia --confirmar`.

### Backup obrigatório antes do `--confirmar`

O `--confirmar` sobrescreve a letra, a letra sincronizada e a origem das músicas aprovadas, e a letra antiga não fica guardada em lugar nenhum além do banco. Faça sempre o backup antes (ajuste o usuário e o host, os mesmos do `preparar.ps1`):

```powershell
pg_dump -h localhost -U postgres -t musicas -f backup-musicas.sql musica
```

(use `-f`, não `>`: no Windows PowerShell 5 o `>` grava em UTF-16 e o arquivo não restaura). O backup tem letras reais: não o commite (a pasta ignora `*.sql`).

Para voltar atrás, restaure o dump num banco à parte e copie de volta só as colunas da letra:

```powershell
createdb -h localhost -U postgres musica_backup
psql -h localhost -U postgres -d musica_backup -f backup-musicas.sql
psql -h localhost -U postgres -d musica_backup -c "\copy (select id, letra, letra_sincronizada, letra_origem from musicas) to 'letras-backup.csv' with csv header"
psql -h localhost -U postgres -d musica -c "create temp table b (id bigint, letra text, letra_sincronizada text, letra_origem text)" -c "\copy b from 'letras-backup.csv' with csv header" -c "update musicas m set letra = b.letra, letra_sincronizada = b.letra_sincronizada, letra_origem = b.letra_origem from b where m.id = b.id"
```

Os três `-c` do último comando rodam na mesma sessão do `psql`, por isso a tabela temporária `b` existe no `update`.

Ao restaurar o dump no `musica_backup`, o `psql` pode mostrar erros de chaves estrangeiras para tabelas que não estão no dump (só `musicas` foi salva). São esperados: os dados de `musicas` carregam do mesmo jeito.

Regras de segurança:

- só músicas com `origem = 'JAMENDO'` são alteradas;
- se a letra no banco mudou depois da exportação do passo 1, ou a música não é do Jamendo, ela é pulada (o aviso diz "mudou depois do relatório ou não é do Jamendo"). Para tentar de novo, rode o passo 1 e refaça a mescla; o passo 1 sobrescreve `letras-atuais.csv`, então o registro da letra antiga é o backup do banco, não esse arquivo;
- a transação espera no máximo 10 s por um bloqueio na tabela (`lock_timeout`): se outra sessão a estiver segurando, nada é gravado e o erro aparece;
- letra sincronizada (LRC) inválida também é pulada;
- como a coluna `letra_origem` tem uma restrição de valores, o script a amplia para `PUBLICADOR`, `LRCLIB`, `JAMENDO` e `TRANSCRICAO` antes de gravar (o backend refaz a mesma restrição ao subir).

No app, a letra gravada com origem `TRANSCRICAO` aparece com o crédito "Letra reconhecida automaticamente a partir do áudio; pode ter erros." na página da música e no "tocando agora". O backend não busca de novo a letra de uma música que já tem letra.

## `reconhecer.py`: letra palavra a palavra de uma música (usado pelo backend)

Reconhece a letra de **uma** música com o Whisper, com o tempo de cada palavra. O backend o chama uma vez por música enviada e lê o stdout linha a linha para mostrar o progresso no formulário de publicação; a mesma tarefa em lote também o reutiliza. Usa os mesmos limites de qualidade do `transcrever.py` (que os importa daqui) e a mesma abordagem sem VAD, em janelas fixas de 30 s.

Instalação: `pip install faster-whisper "av<16"`. Baixe o modelo antes (`python -c "from faster_whisper import WhisperModel; WhisperModel('small')"`): o primeiro download conta para o limite de 10 min da análise. Para conferir: `python reconhecer.py --verificar` (sai com 0 se o `faster_whisper` importa, 1 se não).

```powershell
python reconhecer.py musica.mp3 --modelo small --dispositivo cpu
```

Uma linha JSON por evento (UTF-8, com flush):

```json
{"tipo":"inicio","duracao":185.2}
{"tipo":"progresso","segundos":61.0,"palavras":[{"texto":"o","inicio":12.4,"fim":12.6}]}
{"tipo":"fim","idioma":"pt"}
{"tipo":"erro","mensagem":"..."}
```

Há um `progresso` por janela de 30 s, só com as palavras novas. No erro, o código de saída é 1. Testes: `python -m unittest test_reconhecer -v` (não precisam do faster-whisper).
