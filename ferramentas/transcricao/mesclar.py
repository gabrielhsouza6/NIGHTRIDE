"""Mescla da letra de referência com o que o modelo de voz ouviu (núcleo: funções puras).

Problema real (música 8): a transcrição erra palavras ("divine" por "divide"), mas acerta onde e o que
é cantado; a letra de referência tem o texto certo, mas pode ter perdido um refrão inteiro. Casar a
música inteira de uma vez dá porcentagens baixas em letras corretas, porque os refrões repetidos
confundem a sequência. Por isso o casamento é verso a verso.

Abordagem (o casamento NÃO depende das pausas: na cantoria real um trecho cruza versos e um verso
atravessa pausas):
1. Para cada verso da referência, desliza-se uma janela sobre a sequência de palavras ouvidas
   (tamanho do verso, com folga de algumas palavras). Toda posição com semelhança >= MIN_SEMELHANCA
   (`ratio` do difflib sobre palavras normalizadas: minúsculas, sem acento, sem pontuação) é uma
   ocorrência candidata; um verso pode ocorrer em várias posições (refrão). Por verso ficam só as
   melhores ocorrências que não se sobrepõem entre si.
2. Escolhe-se, por programação dinâmica (agendamento de intervalos ponderado), o conjunto de
   ocorrências sem sobreposição nas palavras ouvidas, em ordem de tempo, que maximiza as palavras
   casadas (peso = palavras do verso presentes na janela, quase empatando com a janela mais justa).
   Desempate/ambiguidade: um bônus pequeno (ORDEM_BONUS) favorece seguir a ordem da referência.
3. Percorrendo as ocorrências escolhidas no tempo: se o verso é o próximo (ou adiante) na ordem da
   referência, é `ouvido` (versos pulados ficam `nao_ouvido`); se é um verso que já passou (3º
   refrão), vira `copia` (texto da referência, tempos do ouvido).
4. Verso ouvido: texto da referência com os tempos da janela. Palavras casadas ganham o início da
   palavra ouvida (trocas 1 para 1, como "foz" por "voz", também casam); as demais são repartidas
   entre as vizinhas casadas na proporção de (letras + 1), como o alinharLetra.ts do app.
4b. Sobra de até MAX_SOBRA_ABSORVIDA palavras colada (sem pausa) a uma ocorrência é absorvida por
   ela. Depois, entre duas ocorrências `ouvido` consecutivas, os versos que a referência põe no meio
   e que ninguém casou (provável verso mal ouvido) são alinhados em sequência às palavras que
   sobraram ali, com limiar baixo (MIN_SEMELHANCA_LACUNA); viram `ouvido`. Isso só roda se a música
   passou na fração mínima, para não "resgatar" a letra de outra música.
5. Só as palavras ouvidas FORA das ocorrências escolhidas sobram. Elas são agrupadas em linhas por
   pausa (> PAUSA_TRECHO_S) e divididas por tamanho (MAX_PALAVRAS_VERSO); cada linha vira `modelo`
   (texto ouvido). Sobras de até DESCARTE_MAX_PALAVRAS palavras são tratadas como ruído e
   descartadas (decisão do assistente).
6. Versos da referência não ouvidos ficam na ordem da referência, com o tempo do LRC dela quando
   houver, senão estimado entre os vizinhos.
7. Passo final: tempos nunca decrescem e ficam em [0, duração + 1].
Se menos de MIN_FRACAO_CASADA das palavras ouvidas ficou coberta por ocorrências, a letra
provavelmente é de outra música: a proposta passa a ser só o texto do modelo (`substituir`).

Só biblioteca padrão. No fim do arquivo: `gerar_saidas` (relatorio.html, decisoes.csv, resultado.jsonl)
e a linha de comando.
"""

import argparse
import csv
import difflib
import html
import json
import math
import re
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

# Limiares ajustáveis (spec, seção 3).
PAUSA_TRECHO_S = 1.0          # pausa entre palavras que separa dois trechos
MIN_SEMELHANCA = 0.6          # verso ouvido / trecho que repete um verso
MIN_FRACAO_CASADA = 0.30      # abaixo disso a letra é de outra música (substituir)
MAX_PALAVRAS_VERSO = 12       # versos do modelo maiores que isso são divididos
MIN_SEMELHANCA_LACUNA = 0.3   # verso mal ouvido, procurado só entre duas ocorrências bem casadas
MAX_SOBRA_ABSORVIDA = 4       # sobra colada a uma ocorrência (até este tamanho) entra nela
DESCARTE_MAX_PALAVRAS = 2    # sobra ouvida desse tamanho (ou menor) é ruído e não vira verso
ORDEM_BONUS = 1.5             # bônus (em palavras casadas) por seguir a ordem da referência
DURACAO_PALAVRA_ESTIMADA_S = 0.4
ORIGENS_DE_REFERENCIA = ('LRCLIB', 'JAMENDO')


@dataclass
class VersoProposto:
    texto: str
    inicio: float
    palavras: list          # [(palavra do texto, início em s)], uma por palavra de `texto`
    tipo: str               # 'ouvido' | 'copia' | 'modelo' | 'nao_ouvido'
    quebra_antes: bool = False   # a referência tinha linha em branco (fim de estrofe) antes deste verso


@dataclass
class Mescla:
    classe: str             # 'tempos' | 'completar' | 'substituir' | 'transcrever' | 'sem_mudanca'
    versos: list
    origem: object          # origem a gravar; None em sem_mudanca
    palavras_casadas: int
    palavras_ouvidas: int


# ---------------------------------------------------------------------------------------------
# Texto

_ESPACOS = re.compile('[\t\n\x0b\x0c\r \x85\xa0  -     　﻿]+')


def _palavras_de(texto):
    """Separa em palavras pelos mesmos espaços do backend (inclui NBSP e afins)."""
    return [p for p in _ESPACOS.split(texto) if p]


def _normalizar(palavra):
    """Minúsculas, sem acento, sem pontuação."""
    base = unicodedata.normalize('NFKD', palavra.lower())
    return ''.join(c for c in base if c.isalnum() and not unicodedata.combining(c))


# ---------------------------------------------------------------------------------------------
# Entrada: o que foi ouvido e a referência

@dataclass
class _Ouvida:
    texto: str
    norm: str
    inicio: float
    fim: float
    trecho: int


def _ouvir(transcricao):
    """Palavras ouvidas aproveitáveis, cada uma com o número do trecho (grupo por pausa)."""
    ouvidas = []
    trecho = 0
    for p in transcricao.get('palavras') or []:
        norm = _normalizar(p['texto'])
        if not norm:
            continue
        if ouvidas and p['inicio'] - ouvidas[-1].fim > PAUSA_TRECHO_S:
            trecho += 1
        ouvidas.append(_Ouvida(p['texto'].strip(), norm, float(p['inicio']), float(p['fim']), trecho))
    return ouvidas


def _faixas_dos_trechos(ouvidas):
    """[(inicio, fim)) de índices em `ouvidas` para cada trecho."""
    faixas = []
    for i, o in enumerate(ouvidas):
        if o.trecho == len(faixas):
            faixas.append([i, i + 1])
        else:
            faixas[-1][1] = i + 1
    return [tuple(f) for f in faixas]


@dataclass
class _VersoRef:
    palavras: list          # palavras originais
    normas: list            # normalizada de cada palavra ('' se só pontuação)
    texto: str
    quebra_antes: bool = False   # linha em branco antes deste verso na referência

    @property
    def normas_uteis(self):
        return [n for n in self.normas if n]


def _versos_da_referencia(referencia):
    versos = []
    quebra = False
    for linha in (referencia or '').splitlines():
        palavras = _palavras_de(linha)
        if palavras:
            versos.append(_VersoRef(palavras, [_normalizar(p) for p in palavras], ' '.join(palavras),
                                    quebra and bool(versos)))
            quebra = False
        else:
            quebra = True
    return versos


_LINHA_LRC = re.compile(r'^\s*\[(\d{1,3}):(\d{2}(?:\.\d+)?)\]\s*(.*)$')
_MARCA_PALAVRA = re.compile(r'<\d{1,3}:\d{2}(?:\.\d+)?>')


def _tempos_do_lrc(versos, lrc):
    """Tempo do LRC da referência para cada verso (None quando não achar o verso no LRC)."""
    entradas = []
    for linha in (lrc or '').splitlines():
        m = _LINHA_LRC.match(linha)
        if not m:
            continue
        texto = _MARCA_PALAVRA.sub('', m.group(3))
        chave = ' '.join(n for n in (_normalizar(p) for p in _palavras_de(texto)) if n)
        if chave:
            entradas.append((int(m.group(1)) * 60 + float(m.group(2)), chave))
    tempos = []
    ponteiro = 0
    for verso in versos:
        chave = ' '.join(verso.normas_uteis)
        achou = None
        for i in range(ponteiro, len(entradas)):
            if entradas[i][1] == chave:
                achou = i
                break
        if achou is None:
            tempos.append(None)
        else:
            tempos.append(entradas[achou][0])
            ponteiro = achou + 1
    return tempos


# ---------------------------------------------------------------------------------------------
# Casamento verso a verso

def _semelhanca(a, b):
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()


@dataclass
class _Ocorrencia:
    verso: int              # índice do verso na referência
    a: int                  # janela [a, b) nas palavras ouvidas
    b: int
    peso: float             # palavras do verso presentes na janela (menos um pequeno custo por sobra)


def _ocorrencias_do_verso(k, normas_verso, ouvidas):
    """Melhores posições do verso k na sequência ouvida (semelhança >= limiar), sem sobrepor entre si.

    A janela começa e termina numa palavra que existe no verso (aparar pontas erradas só melhora a
    semelhança), o que também poupa muitas comparações."""
    conhecidas = set(normas_verso)
    n = len(normas_verso)
    folga = max(2, n // 3)
    achadas = []
    for a in range(len(ouvidas)):
        if ouvidas[a].norm not in conhecidas:
            continue
        for b in range(a + max(1, n - folga), min(len(ouvidas), a + n + folga) + 1):
            if ouvidas[b - 1].norm not in conhecidas:
                continue
            s = _semelhanca(normas_verso, [o.norm for o in ouvidas[a:b]])
            if s >= MIN_SEMELHANCA:
                casadas = s * (n + b - a) / 2
                achadas.append(_Ocorrencia(k, a, b, casadas - 0.01 * (b - a - casadas)))
    escolhidas = []
    for o in sorted(achadas, key=lambda o: (-o.peso, o.a, o.b)):
        if all(o.b <= e.a or e.b <= o.a for e in escolhidas):
            escolhidas.append(o)
    return escolhidas


def _escolher_ocorrencias(candidatas):
    """Conjunto de ocorrências sem sobreposição, em ordem de tempo, de maior peso total (programação dinâmica)."""
    candidatas = sorted(candidatas, key=lambda o: (o.a, o.b, o.verso))
    total = [0.0] * len(candidatas)
    anterior = [-1] * len(candidatas)
    for i, o in enumerate(candidatas):
        melhor, vindo_de = 0.0, -1
        for j in range(i):
            if candidatas[j].b <= o.a:
                valor = total[j] + (ORDEM_BONUS if candidatas[j].verso < o.verso else 0.0)
                if valor > melhor + 1e-9:
                    melhor, vindo_de = valor, j
        total[i] = melhor + o.peso
        anterior[i] = vindo_de
    if not candidatas:
        return []
    i = max(range(len(candidatas)), key=lambda i: (total[i], -i))
    escolhidas = []
    while i >= 0:
        escolhidas.append(candidatas[i])
        i = anterior[i]
    return escolhidas[::-1]


def _promover_copias_sem_ouvido(tipadas):
    """Verso cantado fora da ordem da referência só tem `copia`: a 1ª ocorrência no tempo vira `ouvido`.

    Assim o verso nunca entra também como `nao_ouvido` (duplicado)."""
    com_ouvido = {o.verso for o, tipo in tipadas if tipo == 'ouvido'}
    saida = []
    for o, tipo in sorted(tipadas, key=lambda par: par[0].a):
        if tipo == 'copia' and o.verso not in com_ouvido:
            tipo = 'ouvido'
            com_ouvido.add(o.verso)
        saida.append((o, tipo))
    return saida


def _absorver_sobras_curtas(ocorrencias, ouvidas, usadas):
    """Sobra de até MAX_SOBRA_ABSORVIDA palavras colada (sem pausa) a uma ocorrência entra nela.

    O texto continua sendo o da referência; a janela só ganha as palavras (e portanto o intervalo)."""
    for o in ocorrencias:  # rabo do verso
        fim = o.b
        while fim < len(ouvidas) and fim not in usadas and ouvidas[fim].trecho == ouvidas[o.b - 1].trecho:
            fim += 1
        if 0 < fim - o.b <= MAX_SOBRA_ABSORVIDA:
            usadas.update(range(o.b, fim))
            o.b = fim
    for o in ocorrencias:  # começo do verso
        ini = o.a
        while ini > 0 and ini - 1 not in usadas and ouvidas[ini - 1].trecho == ouvidas[o.a].trecho:
            ini -= 1
        if 0 < o.a - ini <= MAX_SOBRA_ABSORVIDA:
            usadas.update(range(ini, o.a))
            o.a = ini


def _melhor_janela_na_lacuna(normas_verso, ouvidas, ini, fim):
    """Melhor janela [a, b) em [ini, fim) com semelhança >= MIN_SEMELHANCA_LACUNA: (semelhança, a, b) ou None."""
    n = len(normas_verso)
    folga = max(2, n // 3)
    melhor = None
    for a in range(ini, fim):
        for b in range(a + max(1, n - folga), min(fim, a + n + folga) + 1):
            s = _semelhanca(normas_verso, [o.norm for o in ouvidas[a:b]])
            if s < MIN_SEMELHANCA_LACUNA:
                continue
            if melhor is None or s > melhor[0] + 1e-9 or (abs(s - melhor[0]) <= 1e-9 and b - a > melhor[2] - melhor[1]):
                melhor = (s, a, b)
    return melhor


def _segmentos_livres(usadas, ini, fim):
    """Faixas de palavras ouvidas ainda sem dono em [ini, fim)."""
    segmentos = []
    for i in range(ini, fim):
        if i in usadas:
            continue
        if segmentos and segmentos[-1][1] == i:
            segmentos[-1][1] = i + 1
        else:
            segmentos.append([i, i + 1])
    return [tuple(s) for s in segmentos]


def _preencher_lacunas(cadeia, refs, ouvidas, usadas):
    """Versos da referência entre duas ocorrências ouvidas que ninguém casou (mal ouvidos).

    Entre duas ocorrências consecutivas, os versos que a referência põe no meio (na ordem dela) são
    alinhados, em sequência, às palavras ouvidas que sobraram ali, com limiar baixo
    (MIN_SEMELHANCA_LACUNA). O que sobra ao redor de uma janela achada entra nela. Devolve as novas
    ocorrências e marca as palavras em `usadas`."""
    novas = []
    for antes, depois in zip(cadeia, cadeia[1:]):
        pendentes = [k for k in range(antes.verso + 1, depois.verso) if refs[k].normas_uteis]
        segmentos = _segmentos_livres(usadas, antes.b, depois.a)
        if not pendentes or not segmentos:
            continue
        achadas = []  # (segmento, ocorrência), em ordem de tempo
        seg, pos = 0, segmentos[0][0]
        for k in pendentes:
            melhor = None
            for s in range(seg, len(segmentos)):
                ini = max(segmentos[s][0], pos) if s == seg else segmentos[s][0]
                r = _melhor_janela_na_lacuna(refs[k].normas_uteis, ouvidas, ini, segmentos[s][1])
                if r is not None and (melhor is None or r[0] > melhor[0] + 1e-9):
                    melhor = (r[0], s, r[1], r[2])
            if melhor is not None:
                achadas.append((melhor[1], _Ocorrencia(k, melhor[2], melhor[3], 0.0)))
                seg, pos = melhor[1], melhor[3]
        for s, (ini, fim) in enumerate(segmentos):
            do_segmento = [o for si, o in achadas if si == s]
            if not do_segmento:
                continue
            do_segmento[0].a = ini
            do_segmento[-1].b = fim
            for atual, seguinte in zip(do_segmento, do_segmento[1:]):
                atual.b = seguinte.a
        for _, o in achadas:
            usadas.update(range(o.a, o.b))
            novas.append(o)
    return novas


# ---------------------------------------------------------------------------------------------
# Tempos por palavra

def _pesos(palavras):
    return [len(p) + 1 for p in palavras]


def _repartir(palavras, inicio, fim):
    """Reparte [inicio, fim) entre as palavras na proporção de (letras + 1)."""
    pesos = _pesos(palavras)
    total = sum(pesos)
    saida = []
    acumulado = 0
    for palavra, peso in zip(palavras, pesos):
        saida.append((palavra, inicio + (fim - inicio) * acumulado / total))
        acumulado += peso
    return saida


def _alinhar(verso, ouvidas, a, b):
    """Tempos do texto do verso a partir das palavras ouvidas [a, b): (palavras com tempo, fim)."""
    janela = ouvidas[a:b]
    n = len(verso.palavras)
    tempos = [None] * n
    casador = difflib.SequenceMatcher(None, verso.normas, [o.norm for o in janela], autojunk=False)
    for tag, i1, i2, j1, j2 in casador.get_opcodes():
        if tag == 'equal' or (tag == 'replace' and i2 - i1 == j2 - j1):
            for d in range(i2 - i1):
                if verso.normas[i1 + d]:
                    tempos[i1 + d] = janela[j1 + d].inicio
    inicio_janela, fim_janela = janela[0].inicio, janela[-1].fim
    pesos = _pesos(verso.palavras)
    i = 0
    while i < n:
        if tempos[i] is not None:
            i += 1
            continue
        j = i
        while j < n and tempos[j] is None:
            j += 1
        esquerda = i - 1 if i > 0 else None
        t_esq = tempos[esquerda] if esquerda is not None else inicio_janela
        t_dir = max(tempos[j] if j < n else fim_janela, t_esq)
        pecas = ([esquerda] if esquerda is not None else []) + list(range(i, j))
        total = sum(pesos[p] for p in pecas)
        acumulado = 0
        for p in pecas:
            if p != esquerda:
                tempos[p] = t_esq + (t_dir - t_esq) * acumulado / total
            acumulado += pesos[p]
        i = j
    return list(zip(verso.palavras, tempos)), fim_janela


# ---------------------------------------------------------------------------------------------
# Blocos (versos em construção) e montagem da sequência

@dataclass
class _Bloco:
    texto: str
    tipo: str
    palavras: object        # [(palavra, tempo)] ou None enquanto o tempo não foi estimado
    fim: float = 0.0
    ordem: int = 0          # índice da primeira palavra ouvida (ordena os blocos ouvidos)
    ref: object = None      # índice do verso na referência
    alvo: object = None     # tempo do LRC da referência (versos não ouvidos)
    quebra_antes: bool = False   # herdado do verso da referência (nunca para cópias nem versos do modelo)


def _blocos_do_modelo(ouvidas, a, b):
    """Texto do modelo para [a, b), dividido em versos de no máximo MAX_PALAVRAS_VERSO palavras."""
    quantidade = b - a
    partes = math.ceil(quantidade / MAX_PALAVRAS_VERSO)
    blocos = []
    for p in range(partes):
        x = a + round(quantidade * p / partes)
        y = a + round(quantidade * (p + 1) / partes)
        palavras = []
        for o in ouvidas[x:y]:
            palavras += [(token, o.inicio) for token in _palavras_de(o.texto)]
        if palavras:
            blocos.append(_Bloco(' '.join(t for t, _ in palavras), 'modelo', palavras, ouvidas[y - 1].fim, x))
    return blocos


def _so_modelo(classe, ouvidas, faixas, limite, casadas):
    blocos = []
    for ini, fim in faixas:
        blocos += _blocos_do_modelo(ouvidas, ini, fim)
    versos = _finalizar(blocos, limite)
    return Mescla(classe, versos, 'TRANSCRICAO', casadas, len(ouvidas))


def _estimar_corrida(corrida, anterior, proximo):
    """Dá tempo a uma sequência de versos não ouvidos entre `anterior` (fim do vizinho) e `proximo`."""
    restantes = sum(len(_palavras_de(b.texto)) for b in corrida)
    versos_restantes = len(corrida)
    for bloco in corrida:
        palavras = _palavras_de(bloco.texto)
        n = len(palavras)
        if bloco.alvo is not None:
            inicio = max(bloco.alvo, anterior)
            passo = DURACAO_PALAVRA_ESTIMADA_S
            if proximo is not None:
                inicio = max(anterior, min(inicio, proximo))
                passo = min(passo, max(proximo - inicio, 0.0) / n)
        elif proximo is None:
            inicio, passo = anterior, DURACAO_PALAVRA_ESTIMADA_S
        else:
            folga = proximo - anterior
            necessario = restantes * DURACAO_PALAVRA_ESTIMADA_S
            if folga > necessario:
                inicio = anterior + (folga - necessario) / (versos_restantes + 1)
                passo = DURACAO_PALAVRA_ESTIMADA_S
            else:
                inicio, passo = anterior, max(folga, 0.0) / restantes
        fim = inicio + n * passo
        bloco.palavras = _repartir(palavras, inicio, fim)
        bloco.fim = fim
        anterior = fim
        restantes -= n
        versos_restantes -= 1


def _finalizar(sequencia, limite):
    """Estima os tempos que faltam e garante tempos não decrescentes em [0, limite]."""
    i = 0
    anterior_fim = 0.0
    while i < len(sequencia):
        if sequencia[i].palavras is not None:
            anterior_fim = sequencia[i].fim
            i += 1
            continue
        j = i
        while j < len(sequencia) and sequencia[j].palavras is None:
            j += 1
        proximo = sequencia[j].palavras[0][1] if j < len(sequencia) else None
        _estimar_corrida(sequencia[i:j], anterior_fim, proximo)
        anterior_fim = sequencia[j - 1].fim
        i = j
    versos = []
    anterior = 0.0
    for bloco in sequencia:
        palavras = []
        for palavra, t in bloco.palavras:
            anterior = min(max(t, anterior, 0.0), limite)
            palavras.append((palavra, anterior))
        versos.append(VersoProposto(bloco.texto, palavras[0][1], palavras, bloco.tipo, bloco.quebra_antes))
    return versos


def _intercalar_nao_ouvidos(ancorados, nao_ouvidos):
    """Põe cada verso não ouvido antes do próximo verso ouvido que o segue na referência."""
    sequencia = []
    p = 0
    for bloco in sorted(ancorados, key=lambda b: b.ordem):
        if bloco.tipo == 'ouvido':
            while p < len(nao_ouvidos) and nao_ouvidos[p].ref < bloco.ref:
                sequencia.append(nao_ouvidos[p])
                p += 1
        sequencia.append(bloco)
    return sequencia + nao_ouvidos[p:]


# ---------------------------------------------------------------------------------------------
# API

def mesclar(referencia, referencia_lrc, origem_atual, transcricao):
    sem_mudanca = Mescla('sem_mudanca', [], None, 0, 0)
    if not transcricao or transcricao.get('situacao') != 'ok':
        return sem_mudanca
    ouvidas = _ouvir(transcricao)
    if not ouvidas:
        return sem_mudanca
    limite = float(transcricao.get('duracao') or ouvidas[-1].fim) + 1
    faixas = _faixas_dos_trechos(ouvidas)
    refs = _versos_da_referencia(referencia) if origem_atual in ORIGENS_DE_REFERENCIA else []
    if not refs:
        return _so_modelo('transcrever', ouvidas, faixas, limite, 0)

    candidatas = []
    for k, verso in enumerate(refs):
        if verso.normas_uteis:
            candidatas += _ocorrencias_do_verso(k, verso.normas_uteis, ouvidas)
    escolhidas = _escolher_ocorrencias(candidatas)
    usadas = set()
    for o in escolhidas:
        usadas.update(range(o.a, o.b))
    _absorver_sobras_curtas(escolhidas, ouvidas, usadas)
    if len(usadas) / len(ouvidas) < MIN_FRACAO_CASADA:
        return _so_modelo('substituir', ouvidas, faixas, limite, len(usadas))

    tipadas = []
    proximo = 0
    for o in escolhidas:
        if o.verso >= proximo:
            tipadas.append((o, 'ouvido'))
            proximo = o.verso + 1
        else:  # verso que já passou na referência: refrão a mais
            tipadas.append((o, 'copia'))
    cadeia = [o for o, tipo in tipadas if tipo == 'ouvido']
    tipadas += [(o, 'ouvido') for o in _preencher_lacunas(cadeia, refs, ouvidas, usadas)]
    tipadas = _promover_copias_sem_ouvido(tipadas)
    inseriu = any(tipo == 'copia' for _, tipo in tipadas)
    casadas = len(usadas)
    ancorados = []
    for o, tipo in tipadas:
        verso = refs[o.verso]
        palavras, fim = _alinhar(verso, ouvidas, o.a, o.b)
        ancorados.append(_Bloco(verso.texto, tipo, palavras, fim, o.a, o.verso,
                                quebra_antes=tipo == 'ouvido' and verso.quebra_antes))

    i = 0
    while i < len(ouvidas):
        if i in usadas:
            i += 1
            continue
        j = i
        while j < len(ouvidas) and j not in usadas and ouvidas[j].trecho == ouvidas[i].trecho:
            j += 1
        if j - i > DESCARTE_MAX_PALAVRAS:
            ancorados += _blocos_do_modelo(ouvidas, i, j)
            inseriu = True
        i = j

    alvos = _tempos_do_lrc(refs, referencia_lrc)
    ouvidos = {b.ref for b in ancorados if b.tipo == 'ouvido'}
    nao_ouvidos = [_Bloco(v.texto, 'nao_ouvido', None, ref=k, alvo=alvos[k], quebra_antes=v.quebra_antes)
                   for k, v in enumerate(refs) if k not in ouvidos]
    versos = _finalizar(_intercalar_nao_ouvidos(ancorados, nao_ouvidos), limite)
    tem_modelo = any(v.tipo == 'modelo' for v in versos)
    return Mescla('completar' if inseriu else 'tempos', versos,
                  'TRANSCRICAO' if tem_modelo else origem_atual, casadas, len(ouvidas))


def decisao_padrao(m, origem_atual):
    if m.classe == 'substituir':
        return 'revisar'
    if m.classe == 'sem_mudanca':
        return 'manter'
    if m.classe == 'transcrever' and origem_atual == 'TRANSCRICAO':
        return 'manter'
    return 'aplicar'


def letra_de(versos):
    """Texto da letra: um verso por linha, com linha em branco onde a referência tinha (fim de estrofe)."""
    linhas = []
    for i, v in enumerate(versos):
        if i and v.quebra_antes:
            linhas.append('')
        linhas.append(v.texto)
    return '\n'.join(linhas)


def _marca(t):
    centesimos = math.floor(t * 100 + 1e-6)
    minutos, resto = divmod(centesimos, 6000)
    return f'{minutos:02d}:{resto // 100:02d}.{resto % 100:02d}'


def montar_lrc(versos):
    """LRC estendido: '[mm:ss.xx] <mm:ss.xx>palavra ...', uma linha por verso com palavras."""
    linhas = []
    for v in versos:
        if not v.palavras:
            continue
        palavras = ' '.join(f'<{_marca(t)}>{p}' for p, t in v.palavras)
        linhas.append(f'[{_marca(v.palavras[0][1])}] {palavras}')
    return '\n'.join(linhas)


# ---------------------------------------------------------------------------------------------
# Validação: porta de LetraSincronizada.validarParaLetra (backend). Em conflito, vale o Java.

_NAO_CONFERE = 'Os tempos da letra não conferem com o texto.'
_TEMPO_INVALIDO = 'Os tempos da letra estão fora de ordem ou passam do fim da música.'
# Character.isWhitespace do Java (não inclui NBSP), usado pelo String.strip()
_BRANCOS_JAVA = ' \t\n\x0b\x0c\r\x1c\x1d\x1e\x1f              　'
_LINHA_VALIDA = re.compile(r'\[([0-9]{1,3}):([0-9]{2}(?:\.[0-9]+)?)\][ \t\n\x0b\x0c\r]*(.*)', re.ASCII)
_PALAVRA_VALIDA = re.compile(r'<([0-9]{1,3}):([0-9]{2}(?:\.[0-9]+)?)>([^ \t\n\x0b\x0c\r]+)', re.ASCII)


class _Invalido(Exception):
    pass


def _conferir_tempo(minutos, segundos, anterior, duracao):
    t = int(minutos) * 60 + float(segundos)
    if t < anterior or t > duracao + 1:
        raise _Invalido(_TEMPO_INVALIDO)
    return t


def validar_lrc(lrc, letra, duracao):
    """Mensagem do problema, ou None quando o LRC serve para a letra."""
    try:
        palavras = []
        anterior = 0.0
        for linha in re.split(r'\r\n|\r|\n', lrc):
            linha = linha.strip(_BRANCOS_JAVA)
            if not linha:
                continue
            m = _LINHA_VALIDA.fullmatch(linha)
            if not m:
                raise _Invalido(_NAO_CONFERE)
            anterior = _conferir_tempo(m.group(1), m.group(2), anterior, duracao)
            resto = m.group(3).strip(_BRANCOS_JAVA)
            if not resto:
                raise _Invalido(_NAO_CONFERE)
            for token in _palavras_de(resto):
                p = _PALAVRA_VALIDA.fullmatch(token)
                if not p:
                    raise _Invalido(_NAO_CONFERE)
                anterior = _conferir_tempo(p.group(1), p.group(2), anterior, duracao)
                palavras.append(p.group(3))
        if palavras != _palavras_de(letra):
            raise _Invalido(_NAO_CONFERE)
    except _Invalido as erro:
        return str(erro)
    return None


# ---------------------------------------------------------------------------------------------
# Saídas: decisoes.csv, resultado.jsonl e relatorio.html

ORDEM_DAS_CLASSES = ('substituir', 'completar', 'transcrever', 'tempos', 'sem_mudanca')
COLUNAS_DECISOES = ['id', 'titulo', 'artista', 'classe', 'decisao', 'observacao']
ROTULOS = {'copia': 'cópia da referência', 'modelo': 'do modelo', 'nao_ouvido': 'não ouvido'}
TIPOS = ('ouvido', 'copia', 'modelo', 'nao_ouvido')
INSTRUCAO = ('Edite `decisoes.csv` e rode `python aplicar.py <pasta>` '
             '(sem `--confirmar` mostra o que faria).')


def _mmss(t):
    segundos = int(max(t, 0))
    return f'{segundos // 60}:{segundos % 60:02d}'


def _sem_formula(texto):
    """Apóstrofo na frente de texto que o Excel leria como fórmula (começa com = + - @)."""
    texto = str(texto)
    return "'" + texto if texto[:1] in ('=', '+', '-', '@') else texto


def _link_audio(url):
    """`<a>` para ouvir a música, só para http/https; vazio caso contrário."""
    url = (url or '').strip()
    partes = urlparse(url)
    if partes.scheme not in ('http', 'https') or not partes.netloc:
        return ''
    return f' · <a href="{html.escape(url, quote=True)}" target="_blank" rel="noopener noreferrer">ouvir</a>'


def _ou_none(valor):
    return valor if valor not in ('', None) else None


def _contagem_de_tipos(versos):
    return {t: sum(1 for v in versos if v.tipo == t) for t in TIPOS}


def _resumo(versos):
    c = _contagem_de_tipos(versos)
    return (f'{len(versos)} versos: {c["ouvido"]} ouvidos, {c["copia"]} cópias da referência, '
            f'{c["modelo"]} do modelo, {c["nao_ouvido"]} não ouvidos')


def _observacao(m, transcricao, problema_lrc):
    if m.classe == 'sem_mudanca':
        if not transcricao:
            return 'sem transcrição para esta música'
        situacao = transcricao.get('situacao')
        if situacao == 'erro':
            return 'a transcrição falhou: ' + str(transcricao.get('erro') or 'sem detalhe')[:200]
        if situacao == 'sem_voz':
            return 'sem voz (instrumental ou só ruído)'
        if situacao == 'descartada':
            return 'transcrição descartada pelo filtro de qualidade'
        return 'nada ouvido'
    partes = [_resumo(m.versos)]
    if m.classe == 'substituir':
        partes.append(f'só {m.palavras_casadas} de {m.palavras_ouvidas} palavras ouvidas casam com a letra atual; '
                      'provável letra de outra música')
    if problema_lrc:
        partes.append('LRC gerado inválido: ' + problema_lrc)
    return '; '.join(partes)


def _linhas_da_referencia(letra, lrc):
    """Coluna da referência: [(tempo ou None, texto)], com o tempo de cada verso vindo do LRC atual."""
    por_texto = {}
    for linha in (lrc or '').splitlines():
        achou = _LINHA_LRC.match(linha)
        if achou:
            texto = _MARCA_PALAVRA.sub('', achou.group(3)).strip()
            por_texto.setdefault(texto, []).append(int(achou.group(1)) * 60 + float(achou.group(2)))
    linhas = []
    for texto in (letra or '').splitlines():
        if texto.strip():
            fila = por_texto.get(texto.strip())
            linhas.append((fila.pop(0) if fila else None, texto))
    return linhas


def _html_musica(item):
    e = html.escape
    m = item['mescla']
    itens_proposta = []
    for v in m.versos:
        rotulo = ROTULOS.get(v.tipo)
        marca = f'<span class="rotulo">{e(rotulo)}</span> ' if rotulo else ''
        itens_proposta.append(f'<li class="verso {e(v.tipo)}"><span class="tempo">{_mmss(v.inicio)}</span> '
                              f'{marca}{e(v.texto)}</li>')
    itens_ref = [f'<li class="verso"><span class="tempo">{_mmss(t) if t is not None else "-:--"}</span> {e(texto)}</li>'
                 for t, texto in _linhas_da_referencia(item['letra'], item['lrc'])]
    if itens_proposta:
        proposta = '<ol>\n' + '\n'.join(itens_proposta) + '\n</ol>'
    else:
        proposta = '<p class="vazio">Sem mudança: a letra atual fica como está.</p>'
    referencia = ('<ol>\n' + '\n'.join(itens_ref) + '\n</ol>') if itens_ref else '<p class="vazio">Sem letra atual.</p>'
    return f'''<section id="musica-{item['id']}" class="musica">
<h2>{e(item['titulo'])} <span class="artista">{e(item['artista'])}</span></h2>
<p class="meta">id {item['id']} · classe <strong>{e(m.classe)}</strong> · decisão padrão <strong>{e(item['decisao'])}</strong> · origem atual {e(item['origem'] or 'nenhuma')}{_link_audio(item.get('audio_url'))}</p>
<p class="obs">{e(item['observacao'])}</p>
<div class="colunas">
<div><h3>Referência atual</h3>
{referencia}</div>
<div><h3>Proposta</h3>
{proposta}</div>
</div>
</section>'''


_CSS = '''
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#000;background:#fff;max-width:72rem;margin:0 auto;padding:1rem;line-height:1.45}
h1{font-size:1.6rem}h2{font-size:1.2rem;margin:0}h3{font-size:1rem;margin:.5rem 0}
.artista{font-weight:normal}.meta,.obs{margin:.25rem 0}
.totais{display:flex;flex-wrap:wrap;gap:.5rem;padding:0;list-style:none}
.totais li{border:2px solid #000;padding:.25rem .6rem}
.instrucao{border:2px solid #000;padding:.5rem .8rem;background:#f2f2f2}
.musica{border-top:3px solid #000;margin-top:1.5rem;padding-top:.5rem;break-inside:avoid-page}
.colunas{display:grid;grid-template-columns:1fr 1fr;gap:1rem}
@media (max-width:42rem){.colunas{grid-template-columns:1fr}}
ol{list-style:none;margin:0;padding:0}
.verso{padding:.1rem .4rem;border-left:4px solid transparent}
.tempo{font-variant-numeric:tabular-nums;font-weight:bold;margin-right:.4rem}
.rotulo{font-size:.8rem;font-weight:bold;text-transform:uppercase;border:1px solid #000;padding:0 .3rem}
.verso.copia{border-left:4px solid #000;background:#e6e6e6;font-weight:bold}
.verso.modelo{border-left:4px dashed #000;font-style:italic}
.verso.nao_ouvido{border-left:4px dotted #000;color:#333;font-style:italic}
.vazio{font-style:italic}
@media print{body{max-width:none;padding:0}.verso.copia{background:#ddd}}
'''


def _html_relatorio(itens, contagem):
    e = html.escape
    totais = '\n'.join(f'<li>{e(c)}: <strong>{contagem[c]}</strong></li>'
                       for c in ORDEM_DAS_CLASSES if contagem.get(c))
    instrucao = e(INSTRUCAO)
    for trecho in ('decisoes.csv', 'python aplicar.py &lt;pasta&gt;', '--confirmar'):
        instrucao = instrucao.replace(f'`{trecho}`', f'<code>{trecho}</code>')
    secoes = '\n'.join(_html_musica(i) for i in itens)
    return f'''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Relatório da mescla de letras</title>
<style>{_CSS}</style>
</head>
<body>
<h1>Relatório da mescla de letras</h1>
<p>{len(itens)} músicas.</p>
<ul class="totais">
{totais}
</ul>
<p class="instrucao">{instrucao}</p>
{secoes}
</body>
</html>
'''


def _duracao_de(transcricao):
    valor = (transcricao or {}).get('duracao')
    return float(valor) if valor else None


def gerar_saidas(transcricoes, letras, pasta):
    """Mescla cada música de `letras` e escreve relatorio.html, decisoes.csv e resultado.jsonl em `pasta`.

    `transcricoes`: {id: registro do transcricoes-palavras.jsonl}; `letras`: linhas do letras-atuais.csv.
    Devolve a contagem por classe."""
    pasta = Path(pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    itens = []
    for linha in letras:
        id_ = int(linha['id'])
        transcricao = transcricoes.get(id_)
        letra = linha.get('letra') or ''
        lrc = linha.get('letra_sincronizada') or ''
        origem = _ou_none(linha.get('letra_origem'))
        m = mesclar(letra, lrc or None, origem, transcricao)
        problema = None
        if m.classe == 'sem_mudanca':
            nova_letra, novo_lrc, nova_origem = letra, lrc, origem
        else:
            nova_letra, novo_lrc, nova_origem = letra_de(m.versos), montar_lrc(m.versos), m.origem
            problema = validar_lrc(novo_lrc, nova_letra, float((transcricao or {}).get('duracao') or 0))
        decisao = decisao_padrao(m, origem)
        if problema and decisao == 'aplicar':
            decisao = 'revisar'  # nunca propor gravar um LRC que o backend recusaria
        itens.append({
            'id': id_,
            'titulo': (transcricao or {}).get('titulo') or f'música {id_}',
            'artista': (transcricao or {}).get('artista') or '',
            'mescla': m, 'decisao': decisao, 'origem': origem, 'letra': letra, 'lrc': lrc,
            'audio_url': linha.get('audio_url') or '',
            'observacao': _observacao(m, transcricao, problema),
            'resultado': {'id': id_, 'classe': m.classe, 'letra': nova_letra, 'letra_sincronizada': novo_lrc,
                          'letra_origem': nova_origem, 'atualizado': linha.get('atualizado'),
                          'duracao': _duracao_de(transcricao)},
        })
    contagem = {}
    for i in itens:
        contagem[i['mescla'].classe] = contagem.get(i['mescla'].classe, 0) + 1
    ordenados = sorted(itens, key=lambda i: ORDEM_DAS_CLASSES.index(i['mescla'].classe))  # estável

    with open(pasta / 'resultado.jsonl', 'w', encoding='utf-8', newline='\n') as f:
        for i in itens:
            f.write(json.dumps(i['resultado'], ensure_ascii=False) + '\n')
    with open(pasta / 'decisoes.csv', 'w', encoding='utf-8-sig', newline='') as f:
        escritor = csv.DictWriter(f, fieldnames=COLUNAS_DECISOES, delimiter=';')  # o Excel pt-BR separa por ;
        escritor.writeheader()
        for i in ordenados:
            escritor.writerow({'id': i['id'], 'titulo': _sem_formula(i['titulo']),
                               'artista': _sem_formula(i['artista']),
                               'classe': i['mescla'].classe, 'decisao': i['decisao'],
                               'observacao': _sem_formula(i['observacao'])})
    (pasta / 'relatorio.html').write_text(_html_relatorio(ordenados, contagem), encoding='utf-8')
    return contagem


# ---------------------------------------------------------------------------------------------
# Linha de comando

def _ler_transcricoes(caminho):
    registros = {}
    with open(caminho, encoding='utf-8') as f:
        for n, linha in enumerate(f, 1):
            if not linha.strip():
                continue
            try:
                registro = json.loads(linha)
                registros[int(registro['id'])] = registro  # a última linha de cada música vale
            except (ValueError, KeyError, TypeError):
                print(f'aviso: linha {n} de {caminho} ignorada (JSON ou id inválido)', file=sys.stderr)
    return registros


def _ler_letras(caminho):
    with open(caminho, encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def main(argv=None):
    ap = argparse.ArgumentParser(description='Mescla a letra atual com a transcrição e gera o relatório.')
    ap.add_argument('--transcricoes', required=True, type=Path, help='transcricoes-palavras.jsonl')
    ap.add_argument('--letras', required=True, type=Path, help='letras-atuais.csv')
    ap.add_argument('--saida', required=True, type=Path, help='pasta de saída')
    args = ap.parse_args(argv)
    contagem = gerar_saidas(_ler_transcricoes(args.transcricoes), _ler_letras(args.letras), args.saida)
    for classe in ORDEM_DAS_CLASSES:
        if contagem.get(classe):
            print(f'{classe:<12} {contagem[classe]}')
    print(f'Relatório em {args.saida / "relatorio.html"}')
    print(INSTRUCAO.replace('`', '').replace('<pasta>', str(args.saida)))


if __name__ == '__main__':
    main()
