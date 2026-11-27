# Transcrição de letras na nuvem

Transcreve com o Whisper as músicas do Jamendo que ficaram sem letra depois do LRCLIB e da letra do próprio Jamendo. A transcrição roda numa GPU T4 gratuita (Google Colab ou Kaggle), com o modelo `large-v3`, o mais preciso. Na máquina local (i5-1235U, só CPU) o `large-v3` seria lento demais; o modelo `small` roda em cerca de 40 s por música, com qualidade menor (veja `--dispositivo cpu`).

O resultado é um arquivo `transcricoes.jsonl`, uma música por linha. **Gravar esse resultado no banco ainda depende de uma mudança no backend** (a origem de letra `TRANSCRICAO`, que hoje não existe em `LetraOrigem` nem na restrição do banco). Até lá, o arquivo só é gerado e conferido.

## 1. Preparar a lista (na sua máquina)

Com o PostgreSQL e a API rodando (`./mvnw spring-boot:run` em `backend/`), a partir da raiz do projeto:

```powershell
.\ferramentas\transcricao\preparar.ps1
```

O script pede a letra de cada música do Jamendo ainda não buscada (a API tenta o LRCLIB e o Jamendo e guarda o que achar) e exporta as que continuam sem letra para `ferramentas\transcricao\musicas-sem-letra.csv`. Na primeira vez, com cerca de 280 músicas, leva uns 10 minutos. Em rede com inspeção de HTTPS (Fortinet), as buscas falham e as músicas ficam de fora: rode em outra rede.

## 2. Transcrever (Colab ou Kaggle)

### Google Colab

1. Novo notebook. Em **Ambiente de execução → Alterar o tipo de ambiente de execução**, escolha **GPU T4**.
2. Envie `transcrever.py`, `reconhecer.py` (ele guarda os limites de qualidade que o `transcrever.py` importa) e `musicas-sem-letra.csv` pelo painel de arquivos (ícone de pasta, à esquerda).
3. Rode as células:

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
!python transcrever.py --entrada musicas-sem-letra.csv --saida /content/drive/MyDrive/nightride/transcricoes.jsonl
```

4. Baixe `MyDrive/nightride/transcricoes.jsonl` do Drive.

### Kaggle

1. Novo notebook. No painel **Settings**: **Accelerator → GPU T4 x2** e **Internet → On** (precisa de telefone verificado na conta).
2. **Add Input → Upload** com `transcrever.py`, `reconhecer.py` e `musicas-sem-letra.csv` (vão para `/kaggle/input/<nome-do-dataset>/`).
3. Rode:

```python
!pip install -q faster-whisper "av<16"
!python /kaggle/input/<nome-do-dataset>/transcrever.py \
    --entrada /kaggle/input/<nome-do-dataset>/musicas-sem-letra.csv \
    --saida /kaggle/working/transcricoes.jsonl
```

4. Baixe `transcricoes.jsonl` em **Output** (`/kaggle/working`). O Kaggle apaga `/kaggle/working` quando a sessão termina: baixe antes de fechar.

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

Uma linha JSON por música, por exemplo:

```json
{"id": 186, "titulo": "She Told me", "artista": "Antarhes", "modelo": "large-v3", "situacao": "ok",
 "letra": "...", "sincronizada": "[00:12.40] ...", "idioma": "en", "confianca_idioma": 0.98, "segundos_gastos": 21.3}
```

| `situacao` | Significado |
|---|---|
| `ok` | Letra aproveitável. `sincronizada` está no formato LRC que o "tocando agora" já lê |
| `sem_voz` | Instrumental ou só ruído |
| `descartada` | O Whisper produziu texto, mas repetitivo ou de baixa confiança (alucinação comum em trechos instrumentais) |
| `erro` | Download ou transcrição falhou; rodar de novo tenta outra vez |

Rodar de novo com o mesmo `--saida` pula as músicas já feitas (menos as com `erro`).

Os arquivos `.csv` e `.jsonl` desta pasta ficam fora do git.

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
