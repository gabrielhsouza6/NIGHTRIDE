"""Reconhece a letra de UMA música com o Whisper, com o tempo de cada palavra (usado pelo backend).

Uso:  python reconhecer.py ARQUIVO [--modelo small] [--dispositivo cpu]
      python reconhecer.py --verificar     (só confere se o faster-whisper está instalado)

A saída é uma linha JSON por evento no stdout, com flush a cada linha (o backend lê linha a linha):

    {"tipo": "inicio", "duracao": 185.2}
    {"tipo": "progresso", "segundos": 61.0, "palavras": [{"texto": "o", "inicio": 12.4, "fim": 12.6}]}
    {"tipo": "fim", "idioma": "pt"}
    {"tipo": "erro", "mensagem": "..."}          (e o código de saída é 1)

Um "progresso" por janela de 30 s, só com as palavras novas desde o evento anterior.
Instalação: pip install faster-whisper "av<16"
"""

import argparse
import json
import math
import sys

JANELA = 30  # segundos por janela de transcrição (o tamanho que o Whisper processa de uma vez)

# Limites de qualidade por trecho (os mesmos que o próprio Whisper usa para desconfiar de um trecho).
# Em música, no_speech_prob fica alto (0,6 a 0,9) mesmo com o canto certo: sozinho ele não descarta nada.
# Como no Whisper, só é "sem voz" o trecho com no_speech_prob alto E baixa confiança.
# Este é o único lugar onde moram: transcrever.py importa daqui.
MAX_SEM_FALA = 0.6  # no_speech_prob acima disso: talvez não seja voz
MIN_CONFIANCA = -1.0  # avg_logprob abaixo disso: o modelo está chutando
MAX_COMPRESSAO = 2.4  # compression_ratio acima disso: texto repetitivo (alucinação típica)
MIN_PROB_IDIOMA = 0.5  # language_probability mínima para fixar o idioma detectado numa janela


def trecho_aproveitavel(segmento) -> bool:
    """Diz se o trecho tem texto e passa nos limites de confiança, de voz e de repetição."""
    return bool(
        segmento.text.strip()
        and segmento.avg_logprob >= MIN_CONFIANCA
        and not (segmento.no_speech_prob > MAX_SEM_FALA and segmento.avg_logprob < MIN_CONFIANCA / 2)
        and segmento.compression_ratio <= MAX_COMPRESSAO
    )


def palavras_aproveitaveis(segmentos) -> list[dict]:
    """Palavras com tempo dos trechos aproveitáveis, no formato do evento de progresso."""
    palavras = []
    for segmento in segmentos:
        if not trecho_aproveitavel(segmento):
            continue
        for palavra in segmento.words or []:
            texto = palavra.word.strip()
            if texto:
                palavras.append({'texto': texto, 'inicio': round(palavra.start, 2), 'fim': round(palavra.end, 2)})
    return palavras


def escolher_idioma(atual, detectado, probabilidade: float, teve_palavras: bool):
    """O idioma que vale daqui em diante: o atual, se já foi fixado; senão o detectado, mas só quando a janela
    produziu palavras aproveitáveis e o modelo tem confiança (uma janela instrumental detecta qualquer idioma)."""
    if atual is not None:
        return atual
    if teve_palavras and probabilidade >= MIN_PROB_IDIOMA:
        return detectado
    return None


def evento(tipo: str, **campos) -> str:
    """Uma linha JSON (sem quebra de linha interna) do contrato de saída."""
    return json.dumps({'tipo': tipo, **campos}, ensure_ascii=False)


def emitir(tipo: str, **campos) -> None:
    print(evento(tipo, **campos), flush=True)


def reconhecer(arquivo: str, modelo: str, dispositivo: str) -> None:
    from faster_whisper import WhisperModel, decode_audio  # só aqui: os testes rodam sem ele

    som = decode_audio(arquivo, sampling_rate=16000)
    duracao = len(som) / 16000
    emitir('inicio', duracao=round(duracao, 1))

    whisper = WhisperModel(modelo, device=dispositivo, compute_type='float16' if dispositivo == 'cuda' else 'int8')
    idioma = None  # só é fixado por escolher_idioma; até lá cada janela detecta de novo
    detectado = None
    for inicio in range(0, max(1, math.ceil(duracao)), JANELA):
        fim = min(inicio + JANELA, duracao)
        segmentos, info = whisper.transcribe(
            som,
            language=idioma,
            word_timestamps=True,
            # Sem VAD: o detector de voz (Silero) é treinado com fala e corta o canto inteiro.
            vad_filter=False,
            clip_timestamps=[float(inicio), float(fim)],
            # Sem isso, um verso errado contamina os seguintes (o modelo repete o que "ouviu" antes).
            condition_on_previous_text=False,
        )
        palavras = palavras_aproveitaveis(list(segmentos))
        detectado = idioma or info.language
        idioma = escolher_idioma(idioma, info.language, info.language_probability, bool(palavras))
        emitir('progresso', segundos=round(fim, 1), palavras=palavras)
    emitir('fim', idioma=idioma or detectado or 'und')


def main() -> int:
    # Em pipe, o Python usaria a página de código local (cp1252 no Windows) e quebraria com letras não latinas.
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    p = argparse.ArgumentParser(description='Reconhece a letra de uma música com o Whisper, palavra a palavra.')
    p.add_argument('arquivo', nargs='?', help='arquivo de áudio')
    p.add_argument('--modelo', default='small')
    p.add_argument('--dispositivo', default='cpu', help='cpu ou cuda')
    p.add_argument('--verificar', action='store_true', help='só confere se o faster-whisper está instalado')
    args = p.parse_args()

    if args.verificar:
        try:
            import faster_whisper  # noqa: F401
        except ImportError:
            return 1
        return 0
    if not args.arquivo:
        p.error('informe o ARQUIVO (ou use --verificar)')
    try:
        reconhecer(args.arquivo, args.modelo, args.dispositivo)
    except Exception as e:  # noqa: BLE001 - qualquer falha vira um evento de erro para o backend
        emitir('erro', mensagem=str(e)[:300])
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
