"""Passo 2 (na nuvem, GPU T4 do Colab ou Kaggle): transcreve as músicas sem letra.

Lê o CSV gerado por preparar.ps1 (id, titulo, artista, duracao_segundos, audio_url), baixa o áudio de
cada música do Jamendo, transcreve com o Whisper (faster-whisper) e grava uma linha JSON por música em
transcricoes.jsonl:

    {"id": 4, "situacao": "ok", "letra": "...", "sincronizada": "[00:12.40] ...", "idioma": "en", ...}

situacao: "ok" (letra aproveitável), "sem_voz" (instrumental ou só ruído), "descartada" (o Whisper
"inventou" texto: repetição ou baixa confiança) ou "erro" (download ou transcrição falhou).

Pode ser interrompido e rodado de novo: músicas que já estão no arquivo de saída são puladas
(as com "erro" são tentadas de novo). No Colab, grave a saída no Google Drive para não perder o progresso.

Instalação (uma célula antes):  !pip install -q faster-whisper "av<16"
(o av 16+ mudou a API e o faster-whisper 1.2 não decodifica o áudio com ele)
Com --separar-voz, também:      !pip install -q demucs
"""

import argparse
import csv
import json
import math
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from reconhecer import JANELA, trecho_aproveitavel

USER_AGENT = 'NIGHTRIDE/1.0 (projeto academico)'

# Limites de qualidade por trecho (MAX_SEM_FALA, MIN_CONFIANCA, MAX_COMPRESSAO) moram em reconhecer.py.
MIN_CARACTERES = 40  # letra útil mais curta que isso é descartada
MIN_LINHAS_DISTINTAS = 0.25  # fração mínima de versos diferentes (refrão repete, mas não tudo)


def baixar(url: str, trackid: str, destino: Path) -> None:
    """Baixa o MP3. Se o link guardado não funcionar mais, tenta o endereço público do arquivo."""
    tentativas = [url, f'https://prod-1.storage.jamendo.com/?trackid={trackid}&format=mp32']
    ultimo_erro = None
    for endereco in tentativas:
        if not endereco:
            continue
        for espera in (0, 3, 10):
            time.sleep(espera)
            try:
                pedido = urllib.request.Request(endereco, headers={'User-Agent': USER_AGENT})
                with urllib.request.urlopen(pedido, timeout=60) as resposta, open(destino, 'wb') as arquivo:
                    shutil.copyfileobj(resposta, arquivo)
                if destino.stat().st_size > 10_000:
                    return
                ultimo_erro = RuntimeError('arquivo de áudio vazio')
            except Exception as e:  # noqa: BLE001 - qualquer falha de rede tenta de novo
                ultimo_erro = e
    raise RuntimeError(f'download falhou: {ultimo_erro}')


def separar_voz(audio: Path, pasta: Path) -> Path:
    """Isola a voz com o Demucs (htdemucs): melhora bastante a transcrição em mixagens cheias."""
    subprocess.run(
        [sys.executable, '-m', 'demucs', '--two-stems=vocals', '-n', 'htdemucs', '-o', str(pasta), str(audio)],
        check=True,
        capture_output=True,
    )
    return pasta / 'htdemucs' / audio.stem / 'vocals.wav'


def tempo_lrc(segundos: float) -> str:
    minutos, resto = divmod(max(0.0, segundos), 60)
    return f'[{int(minutos):02d}:{resto:05.2f}]'


def montar_letra(segmentos) -> tuple[str, str, str]:
    """Filtra os trechos e devolve (situacao, letra, sincronizada no formato LRC)."""
    bons = [s for s in segmentos if trecho_aproveitavel(s)]
    if not segmentos:
        return 'sem_voz', '', ''
    linhas = [s.text.strip() for s in bons]
    texto = '\n'.join(linhas)
    if len(texto) < MIN_CARACTERES:
        return ('sem_voz' if len(bons) < len(segmentos) / 2 else 'descartada'), '', ''
    distintas = len({l.lower() for l in linhas}) / len(linhas)
    if distintas < MIN_LINHAS_DISTINTAS:
        return 'descartada', '', ''
    sincronizada = '\n'.join(f'{tempo_lrc(s.start)} {s.text.strip()}' for s in bons)
    return 'ok', texto, sincronizada


def ja_feitas(saida: Path) -> set[int]:
    feitas = set()
    if saida.exists():
        for linha in saida.read_text(encoding='utf-8').splitlines():
            try:
                registro = json.loads(linha)
            except json.JSONDecodeError:
                continue
            if registro.get('situacao') != 'erro':
                feitas.add(int(registro['id']))
    return feitas


def main() -> None:
    p = argparse.ArgumentParser(description='Transcreve as músicas sem letra com o Whisper (GPU).')
    p.add_argument('--entrada', default='musicas-sem-letra.csv')
    p.add_argument('--saida', default='transcricoes.jsonl')
    p.add_argument('--modelo', default='large-v3', help='large-v3 (melhor) ou turbo (~2x mais rápido, um pouco pior fora do inglês)')
    p.add_argument('--lote', type=int, default=16, help='trechos por lote na GPU; baixe para 8 se faltar memória')
    p.add_argument('--separar-voz', action='store_true', help='isola a voz com o Demucs antes (mais lento, mais preciso)')
    p.add_argument('--limite', type=int, default=0, help='transcreve só as N primeiras (para testar)')
    p.add_argument('--dispositivo', default='cuda', help='cuda (GPU) ou cpu (só para testar com --modelo tiny)')
    args = p.parse_args()

    from faster_whisper import BatchedInferencePipeline, WhisperModel, decode_audio

    musicas = list(csv.DictReader(open(args.entrada, encoding='utf-8')))
    saida = Path(args.saida)
    saida.parent.mkdir(parents=True, exist_ok=True)
    feitas = ja_feitas(saida)
    pendentes = [m for m in musicas if int(m['id']) not in feitas]
    if args.limite:
        pendentes = pendentes[: args.limite]
    print(f'{len(musicas)} músicas no CSV, {len(feitas)} já transcritas, {len(pendentes)} a fazer.')
    if not pendentes:
        return

    print(f'Carregando o modelo {args.modelo}...')
    modelo = BatchedInferencePipeline(WhisperModel(
        args.modelo, device=args.dispositivo, compute_type='float16' if args.dispositivo == 'cuda' else 'int8'
    ))

    inicio_total = time.time()
    audio_total = 0.0
    contagem: dict[str, int] = {}
    with open(saida, 'a', encoding='utf-8') as arquivo, tempfile.TemporaryDirectory() as tmp:
        pasta = Path(tmp)
        for n, m in enumerate(pendentes, 1):
            inicio = time.time()
            registro = {'id': int(m['id']), 'titulo': m['titulo'], 'artista': m['artista'], 'modelo': args.modelo}
            try:
                audio = pasta / f"{m['id']}.mp3"
                trackid = m['audio_url'].split('trackid=')[1].split('&')[0] if 'trackid=' in m['audio_url'] else ''
                baixar(m['audio_url'], trackid, audio)
                fonte = separar_voz(audio, pasta) if args.separar_voz else audio
                som = decode_audio(str(fonte), sampling_rate=16000)
                duracao = len(som) / 16000
                segmentos, info = modelo.transcribe(
                    som,
                    batch_size=args.lote,
                    # Sem VAD: o detector de voz (Silero) é treinado com fala e corta o canto inteiro.
                    # A música vai em janelas fixas de 30 s; os trechos sem voz são filtrados em montar_letra.
                    vad_filter=False,
                    clip_timestamps=[
                        {'start': inicio_janela, 'end': min(inicio_janela + JANELA, duracao)}
                        for inicio_janela in range(0, max(1, math.ceil(duracao)), JANELA)
                    ],
                    # Sem isso, um verso errado contamina os seguintes (o modelo repete o que "ouviu" antes).
                    condition_on_previous_text=False,
                    # Com tempos, cada janela vira versos separados (sem isso, um bloco só por janela).
                    without_timestamps=False,
                )
                segmentos = list(segmentos)
                situacao, letra, sincronizada = montar_letra(segmentos)
                registro.update(
                    situacao=situacao,
                    letra=letra or None,
                    sincronizada=sincronizada or None,
                    idioma=info.language,
                    confianca_idioma=round(info.language_probability, 3),
                )
                audio_total += info.duration
            except Exception as e:  # noqa: BLE001 - uma música com problema não para as outras
                registro.update(situacao='erro', erro=str(e)[:300])
            finally:
                for arquivo_tmp in pasta.iterdir():
                    if arquivo_tmp.is_dir():
                        shutil.rmtree(arquivo_tmp, ignore_errors=True)
                    else:
                        arquivo_tmp.unlink(missing_ok=True)

            registro['segundos_gastos'] = round(time.time() - inicio, 1)
            arquivo.write(json.dumps(registro, ensure_ascii=False) + '\n')
            arquivo.flush()
            contagem[registro['situacao']] = contagem.get(registro['situacao'], 0) + 1
            print(f"[{n}/{len(pendentes)}] {registro['situacao']:<10} {registro['segundos_gastos']:>6}s  {m['titulo']} - {m['artista']}")
            if registro['situacao'] == 'erro':
                print(f"    motivo: {registro['erro']}")

    gasto = time.time() - inicio_total
    print(f'\nFim: {contagem}. {gasto / 60:.1f} min para {audio_total / 60:.1f} min de áudio.')
    print(f'Resultado em {saida}. Traga esse arquivo de volta para a máquina (veja o README).')


if __name__ == '__main__':
    main()
