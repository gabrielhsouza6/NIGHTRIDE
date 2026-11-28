"""Testes do núcleo da mescla (mesclar.py). Letras inventadas, nada de música real."""

import csv
import json
import tempfile
import unittest
from pathlib import Path

from mesclar import (
    VersoProposto, decisao_padrao, gerar_saidas, letra_de, mesclar, montar_lrc, validar_lrc,
)

R = 'o vento leva a minha voz pela noite'
R_OUVIDO = 'o vento leva a minha foz pela noite'
V1 = 'as luzes da avenida passam devagar'
V2 = 'e ninguém sabe onde eu vou parar'
REFERENCIA = '\n'.join([R, V1, '', R, V2])
DURACAO = 60.0


def palavras_de(texto, inicio, passo=0.4):
    """Palavras ouvidas de um trecho: uma a cada `passo` segundos."""
    saida = []
    for i, palavra in enumerate(texto.split()):
        t = inicio + i * passo
        saida.append({'texto': palavra, 'inicio': t, 'fim': t + passo - 0.05})
    return saida


def transcricao_de(trechos, situacao='ok', duracao=DURACAO):
    """Monta uma linha do transcricoes-palavras.jsonl a partir de (texto, inicio)."""
    palavras = []
    for texto, inicio in trechos:
        palavras += palavras_de(texto, inicio)
    return {
        'id': '8', 'titulo': 'Teste', 'artista': 'Alguém', 'modelo': 'large-v3', 'situacao': situacao,
        'idioma': 'pt', 'duracao': duracao, 'palavras': palavras, 'segundos_gastos': 1.0,
    }


OUVIDO = [(R_OUVIDO, 10.0), (V1, 15.0), (R_OUVIDO, 20.0), (V2, 25.0), (R_OUVIDO, 30.0)]


def tempos_de(versos):
    return [t for v in versos for _, t in v.palavras]


class MesclarTest(unittest.TestCase):
    def test_terceiro_refrao_entra_como_copia(self):
        m = mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(OUVIDO))
        self.assertEqual(len(m.versos), 5)
        ultimo = m.versos[4]
        self.assertEqual(ultimo.tipo, 'copia')
        self.assertEqual(ultimo.texto, R)
        self.assertNotIn('foz', letra_de(m.versos))
        self.assertAlmostEqual(ultimo.inicio, 30.0)
        self.assertEqual([v.tipo for v in m.versos[:4]], ['ouvido'] * 4)
        self.assertEqual(m.classe, 'completar')
        self.assertEqual(m.origem, 'LRCLIB')
        self.assertEqual(decisao_padrao(m, 'LRCLIB'), 'aplicar')

    def test_trecho_desconhecido_entra_do_modelo(self):
        m = mesclar(REFERENCIA, None, 'JAMENDO', transcricao_de(OUVIDO + [('uh uh yeah baby', 35.0)]))
        self.assertEqual(m.versos[-1].tipo, 'modelo')
        self.assertEqual(m.versos[-1].texto, 'uh uh yeah baby')
        self.assertAlmostEqual(m.versos[-1].inicio, 35.0)
        self.assertEqual(m.classe, 'completar')
        self.assertEqual(m.origem, 'TRANSCRICAO')

    def test_verso_ouvido_ganha_tempos_reais(self):
        m = mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(OUVIDO))
        primeiro = m.versos[0]
        self.assertEqual(primeiro.texto, R)
        self.assertEqual([p for p, _ in primeiro.palavras], R.split())
        for i, (_, t) in enumerate(primeiro.palavras):
            self.assertAlmostEqual(t, 10.0 + 0.4 * i)

    def test_so_ouvido_sem_nada_a_inserir_vira_tempos(self):
        m = mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(OUVIDO[:4]))
        self.assertEqual(m.classe, 'tempos')
        self.assertEqual(m.origem, 'LRCLIB')
        self.assertEqual(decisao_padrao(m, 'LRCLIB'), 'aplicar')
        self.assertEqual(letra_de(m.versos), '\n'.join([R, V1, '', R, V2]))

    def test_verso_nao_ouvido_mantem_tempo_do_lrc(self):
        referencia = REFERENCIA + '\nverso perdido no fim'
        lrc = '[ar:Alguém]\n[00:40.00] verso perdido no fim'
        m = mesclar(referencia, lrc, 'LRCLIB', transcricao_de(OUVIDO))
        perdido = [v for v in m.versos if v.tipo == 'nao_ouvido']
        self.assertEqual(len(perdido), 1)
        self.assertEqual(perdido[0].texto, 'verso perdido no fim')
        self.assertAlmostEqual(perdido[0].inicio, 40.0)
        self.assertIs(m.versos[-1], perdido[0])

    def test_verso_nao_ouvido_sem_lrc_e_estimado_entre_vizinhos(self):
        referencia = '\n'.join([R, 'verso perdido no meio', V1])
        m = mesclar(referencia, None, 'LRCLIB', transcricao_de([(R_OUVIDO, 10.0), (V1, 20.0)]))
        self.assertEqual([v.tipo for v in m.versos], ['ouvido', 'nao_ouvido', 'ouvido'])
        meio = m.versos[1]
        self.assertGreaterEqual(meio.inicio, 10.0 + 0.4 * 7)
        self.assertLessEqual(meio.inicio, 20.0)

    def test_versos_colados_e_verso_cortado_por_pausa_continuam_casando(self):
        # sem pausa entre versos; V1 tem uma pausa de 2 s no meio; trechos cruzam fronteiras de verso
        palavras = []
        t = 10.0
        for texto in (R_OUVIDO, V1, V2):
            for i, palavra in enumerate(texto.split()):
                if texto == V1 and i == 3:
                    t += 2.0
                palavras.append({'texto': palavra, 'inicio': t, 'fim': t + 0.35})
                t += 0.4
        transcricao = transcricao_de([])
        transcricao['palavras'] = palavras
        m = mesclar('\n'.join([R, V1, V2]), None, 'LRCLIB', transcricao)
        self.assertEqual(m.classe, 'tempos')
        self.assertEqual([v.tipo for v in m.versos], ['ouvido'] * 3)
        self.assertEqual(letra_de(m.versos), '\n'.join([R, V1, V2]))
        self.assertAlmostEqual(m.versos[0].inicio, 10.0)
        self.assertEqual(m.palavras_casadas, m.palavras_ouvidas)
        self.assertIsNone(validar_lrc(montar_lrc(m.versos), letra_de(m.versos), DURACAO))

    def test_verso_mal_ouvido_na_lacuna_vira_ouvido(self):
        # o meio foi ouvido com ~40% de semelhança, colado entre dois versos bem casados
        mal_ouvido = 'e ninguem sabe quando tu vais chegar'
        m = mesclar('\n'.join([R, V2, V1]), None, 'LRCLIB', transcricao_de([(f'{R_OUVIDO} {mal_ouvido} {V1}', 10.0)]))
        self.assertEqual([v.tipo for v in m.versos], ['ouvido'] * 3)
        self.assertEqual(letra_de(m.versos), '\n'.join([R, V2, V1]))
        self.assertEqual(m.classe, 'tempos')
        self.assertEqual(m.origem, 'LRCLIB')
        self.assertAlmostEqual(m.versos[1].inicio, 10.0 + 0.4 * 8, delta=0.9)
        self.assertEqual(m.palavras_casadas, m.palavras_ouvidas)

    def test_sobra_curta_e_absorvida(self):
        # 4 palavras coladas no fim do verso (sem pausa) não viram verso do modelo
        m = mesclar('\n'.join([R, V1]), None, 'LRCLIB',
                    transcricao_de([(f'{R_OUVIDO} oh oh oh yeah', 10.0), (V1, 20.0)]))
        self.assertEqual([v.tipo for v in m.versos], ['ouvido', 'ouvido'])
        self.assertEqual(m.classe, 'tempos')
        self.assertEqual(letra_de(m.versos), '\n'.join([R, V1]))
        # a mesma sobra, depois de uma pausa, já é outra coisa
        m = mesclar('\n'.join([R, V1]), None, 'LRCLIB',
                    transcricao_de([(R_OUVIDO, 10.0), ('oh oh oh yeah', 15.0), (V1, 20.0)]))
        self.assertEqual([v.tipo for v in m.versos], ['ouvido', 'modelo', 'ouvido'])

    def test_nao_ouvido_respeita_a_ordem(self):
        referencia = '\n'.join([R, 'verso perdido no meio', V1])
        ouvido = transcricao_de([(R_OUVIDO, 10.0), (V1, 20.0)])
        for lrc in (None, '[00:03.00] verso perdido no meio', '[00:50.00] verso perdido no meio'):
            with self.subTest(lrc=lrc):
                m = mesclar(referencia, lrc, 'LRCLIB', ouvido)
                self.assertEqual([v.texto for v in m.versos], [R, 'verso perdido no meio', V1])
                self.assertEqual([v.tipo for v in m.versos], ['ouvido', 'nao_ouvido', 'ouvido'])
                self.assertEqual(tempos_de(m.versos), sorted(tempos_de(m.versos)))
                self.assertGreaterEqual(m.versos[1].inicio, m.versos[0].palavras[-1][1])
                self.assertLessEqual(m.versos[1].palavras[-1][1], m.versos[2].inicio)

    def test_verso_fora_de_ordem_nao_duplica(self):
        versos = ['a casa velha cheia de sombras', 'o rio desce sem pressa nenhuma', 'nosso barco dorme na areia fria',
                  'quando a chuva chega ninguem sai', 'as janelas guardam tanta saudade', 'um passaro canta no fim do dia']
        cantado = [(0, 10.0), (1, 15.0), (4, 20.0), (2, 25.0), (5, 30.0)]
        m = mesclar('\n'.join(versos), None, 'LRCLIB', transcricao_de([(versos[i], t) for i, t in cantado]))
        textos = [v.texto for v in m.versos]
        for i, verso in enumerate(versos):
            self.assertEqual(textos.count(verso), 1, verso)
        por_tipo = {v.texto: v.tipo for v in m.versos}
        self.assertEqual(por_tipo[versos[2]], 'ouvido')
        self.assertEqual(por_tipo[versos[3]], 'nao_ouvido')
        self.assertNotIn('copia', [v.tipo for v in m.versos])
        self.assertEqual(textos.index(versos[3]), textos.index(versos[4]) - 1)
        tempos = tempos_de(m.versos)
        self.assertEqual(tempos, sorted(tempos))

    def test_letra_de_outra_musica_vira_substituir(self):
        outra = 'tudo mudou quando o sol caiu\nmeu coração bate sem rumo\nfeche a porta e vá embora'
        m = mesclar(outra, None, 'LRCLIB', transcricao_de(OUVIDO))
        self.assertEqual(m.classe, 'substituir')
        self.assertEqual(decisao_padrao(m, 'LRCLIB'), 'revisar')
        self.assertEqual(m.origem, 'TRANSCRICAO')
        self.assertTrue(all(v.tipo == 'modelo' for v in m.versos))
        self.assertIn('foz', letra_de(m.versos))
        self.assertEqual(m.palavras_casadas, 0)
        self.assertEqual(m.palavras_ouvidas, 8 + 6 + 8 + 7 + 8)

    def test_sem_referencia_vira_transcrever(self):
        for referencia, origem in [(None, None), ('', ''), (' \n \n', 'LRCLIB'), (R, 'TRANSCRICAO'), (R, 'PUBLICADOR')]:
            with self.subTest(referencia=referencia, origem=origem):
                m = mesclar(referencia, None, origem, transcricao_de(OUVIDO))
                self.assertEqual(m.classe, 'transcrever')
                self.assertEqual(m.origem, 'TRANSCRICAO')
                self.assertEqual(len(m.versos), 5)
                self.assertTrue(all(v.tipo == 'modelo' for v in m.versos))
                self.assertEqual(decisao_padrao(m, origem), 'manter' if origem == 'TRANSCRICAO' else 'aplicar')

    def test_transcrever_sobre_transcricao_anterior_fica_manter(self):
        m = mesclar('qualquer coisa ouvida antes', None, 'TRANSCRICAO', transcricao_de(OUVIDO))
        self.assertEqual(m.classe, 'transcrever')
        self.assertEqual(decisao_padrao(m, 'TRANSCRICAO'), 'manter')

    def test_sem_voz_e_sem_transcricao_ficam_sem_mudanca(self):
        sem_voz = transcricao_de([], situacao='sem_voz')
        erro = {'id': '8', 'situacao': 'erro', 'erro': 'falhou'}
        for transcricao in (sem_voz, erro, None, transcricao_de([], situacao='ok')):
            with self.subTest(transcricao=transcricao and transcricao['situacao']):
                m = mesclar(REFERENCIA, None, 'LRCLIB', transcricao)
                self.assertEqual(m.classe, 'sem_mudanca')
                self.assertIsNone(m.origem)
                self.assertEqual(m.versos, [])
                self.assertEqual(decisao_padrao(m, 'LRCLIB'), 'manter')

    def test_trecho_mais_longo_que_qualquer_verso(self):
        # duas frases coladas, sem pausa: cada verso acha o seu pedaço
        colado = [(f'{V1} {V2}', 10.0)]
        m = mesclar('\n'.join([V1, V2]), None, 'LRCLIB', transcricao_de(colado))
        self.assertEqual(m.classe, 'tempos')
        self.assertEqual(letra_de(m.versos), f'{V1}\n{V2}')
        # trecho comprido sem nada parecido vira vários versos do modelo
        longo = ' '.join(f'palavra{i}' for i in range(30))
        m = mesclar('\n'.join([V1, V2]), None, 'LRCLIB', transcricao_de([(V1, 5.0), (V2, 9.0), (longo, 14.0)]))
        modelo = [v for v in m.versos if v.tipo == 'modelo']
        self.assertGreater(len(modelo), 1)
        self.assertEqual(' '.join(v.texto for v in modelo), longo)

    def test_referencia_com_linhas_vazias_e_espacos(self):
        referencia = f'\n  {R}  \n\n\n   \n{V1}\n'
        m = mesclar(referencia, None, 'LRCLIB', transcricao_de(OUVIDO[:2]))
        self.assertEqual(letra_de(m.versos), f'{R}\n\n{V1}')  # várias linhas em branco viram uma só

    def test_tempos_nao_decrescentes_e_dentro_da_duracao(self):
        cenarios = {
            'completar': mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(OUVIDO)),
            'modelo': mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(OUVIDO + [('uh uh yeah baby', 35.0)])),
            'nao_ouvido_lrc': mesclar(REFERENCIA + '\nverso perdido no fim', '[00:40.00] verso perdido no fim',
                                      'LRCLIB', transcricao_de(OUVIDO)),
            'nao_ouvido_depois_do_fim': mesclar(REFERENCIA + '\nverso perdido no fim', '[01:30.00] verso perdido no fim',
                                                'LRCLIB', transcricao_de(OUVIDO)),
            'nao_ouvido_sem_lrc': mesclar(REFERENCIA + '\nverso perdido no fim', None, 'LRCLIB',
                                          transcricao_de(OUVIDO, duracao=33.5)),
            'lrc_fora_de_ordem': mesclar('\n'.join([R, 'verso perdido no meio', V1]),
                                         '[00:05.00] verso perdido no meio', 'LRCLIB',
                                         transcricao_de([(R_OUVIDO, 10.0), (V1, 20.0)])),
            'substituir': mesclar('nada a ver com isto', None, 'LRCLIB', transcricao_de(OUVIDO)),
            'transcrever': mesclar(None, None, None, transcricao_de(OUVIDO)),
        }
        for nome, m in cenarios.items():
            with self.subTest(nome):
                tempos = tempos_de(m.versos)
                self.assertTrue(tempos)
                self.assertEqual(tempos, sorted(tempos))
                self.assertGreaterEqual(tempos[0], 0.0)
                duracao = 33.5 if nome == 'nao_ouvido_sem_lrc' else DURACAO
                self.assertLessEqual(tempos[-1], duracao + 1)
                for v in m.versos:
                    self.assertAlmostEqual(v.inicio, v.palavras[0][1])
                    self.assertEqual([p for p, _ in v.palavras], v.texto.split())

    def test_lrc_gerado_passa_no_validador(self):
        m = mesclar(REFERENCIA + '\nverso perdido no fim', '[00:40.00] verso perdido no fim', 'LRCLIB',
                    transcricao_de(OUVIDO + [('uh uh yeah baby', 35.0)]))
        lrc = montar_lrc(m.versos)
        self.assertIsNone(validar_lrc(lrc, letra_de(m.versos), DURACAO))
        self.assertTrue(lrc.splitlines()[0].startswith('[00:10.00] <00:10.00>o <00:10.40>vento'))

    def test_validador_recusa(self):
        letra = 'olá mundo\nadeus mundo'
        bom = '[00:01.00] <00:01.00>olá <00:01.50>mundo\n[00:03.00] <00:03.00>adeus <00:03.50>mundo'
        self.assertIsNone(validar_lrc(bom, letra, 10))
        fora_de_ordem = '[00:03.00] <00:03.00>olá <00:03.50>mundo\n[00:01.00] <00:01.00>adeus <00:01.50>mundo'
        palavra_no_meio = '[00:01.00] <00:01.00>olá <00:00.50>mundo\n[00:03.00] <00:03.00>adeus <00:03.50>mundo'
        passa_do_fim = '[00:01.00] <00:01.00>olá <00:01.50>mundo\n[00:03.00] <00:03.00>adeus <00:12.00>mundo'
        diferente = '[00:01.00] <00:01.00>olá <00:01.50>mundo\n[00:03.00] <00:03.00>adeus <00:03.50>planeta'
        sem_marca_de_palavra = '[00:01.00] olá mundo\n[00:03.00] adeus mundo'
        sem_marca_de_linha = '<00:01.00>olá <00:01.50>mundo\n<00:03.00>adeus <00:03.50>mundo'
        linha_vazia_de_texto = '[00:01.00]\n[00:03.00] <00:03.00>adeus <00:03.50>mundo'
        for nome, lrc in [('fora de ordem', fora_de_ordem), ('palavra para trás', palavra_no_meio),
                          ('além da duração', passa_do_fim), ('palavra diferente', diferente),
                          ('sem marca de palavra', sem_marca_de_palavra), ('sem marca de linha', sem_marca_de_linha),
                          ('linha sem texto', linha_vazia_de_texto)]:
            with self.subTest(nome):
                self.assertIsInstance(validar_lrc(lrc, letra, 10), str)
        self.assertIsNone(validar_lrc(passa_do_fim, letra, 11.5))  # folga de 1 s

    def test_validador_aceita_nbsp_e_recusa_nbsp_colado(self):
        letra = 'olá mundo fim'
        lrc = '[00:01.00] <00:01.00>olá <00:01.50>mundo <00:02.00>fim'
        self.assertIsNone(validar_lrc(lrc, letra, 10))
        self.assertIsNotNone(validar_lrc('[00:01.00] <00:01.00>olá mundo <00:02.00>fim', letra, 10))

    def test_montar_lrc_com_minutos_e_pula_versos_sem_palavras(self):
        versos = [
            VersoProposto('um dois', 61.256, [('um', 61.256), ('dois', 62.0)], 'ouvido'),
            VersoProposto('', 63.0, [], 'nao_ouvido'),
        ]
        lrc = montar_lrc(versos)
        self.assertEqual(lrc, '[01:01.25] <01:01.25>um <01:02.00>dois')
        self.assertIsNone(validar_lrc(lrc, letra_de(versos[:1]), 63))


# ---------------------------------------------------------------------------------------------
# Saídas: relatório, decisões e resultado

OUTRA = 'quatro gatos dançam sobre o telhado frio'
OUTRA_OUVIDA = [('carro azul correndo estrada afora sempre', 5.0), ('mais um dia cinza passando ligeiro', 12.0)]


def linha_de_letra(id_, letra, origem, lrc='', atualizado='h1', audio_url=None):
    linha = {'id': str(id_), 'letra': letra, 'letra_sincronizada': lrc, 'letra_origem': origem,
             'atualizado': atualizado}
    if audio_url is not None:
        linha['audio_url'] = audio_url
    return linha


def transcricao_com_id(id_, trechos, **kw):
    t = transcricao_de(trechos, **kw)
    t['id'] = id_
    return t


def ler_decisoes(pasta):
    with open(pasta / 'decisoes.csv', encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f, delimiter=';'))


class SaidasTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.pasta = Path(self._tmp.name) / 'saida'

    def gerar(self, transcricoes, letras):
        return gerar_saidas(transcricoes, letras, self.pasta)

    def tres_musicas(self):
        transcricoes = {
            1: transcricao_com_id(1, OUVIDO),
            2: transcricao_com_id(2, [('uh uh yeah baby', 5.0), ('oh oh come along', 12.0)]),
            3: {'id': 3, 'titulo': 'Quieta', 'artista': 'Ninguém', 'situacao': 'sem_voz', 'duracao': 30.0},
        }
        letras = [
            linha_de_letra(1, REFERENCIA, 'LRCLIB'),
            linha_de_letra(2, '', ''),
            linha_de_letra(3, 'letra que fica', 'JAMENDO', '[00:01.00] <00:01.00>letra <00:01.50>que <00:02.00>fica', 'h3'),
        ]
        return transcricoes, letras

    def test_gera_os_tres_arquivos(self):
        contagem = self.gerar(*self.tres_musicas())
        self.assertEqual(contagem, {'completar': 1, 'transcrever': 1, 'sem_mudanca': 1})
        for nome in ('relatorio.html', 'decisoes.csv', 'resultado.jsonl'):
            self.assertTrue((self.pasta / nome).is_file(), nome)
        linhas = (self.pasta / 'resultado.jsonl').read_text(encoding='utf-8').splitlines()
        registros = [json.loads(x) for x in linhas]
        self.assertEqual([r['id'] for r in registros], [1, 2, 3])
        self.assertEqual(set(registros[0]), {'id', 'classe', 'letra', 'letra_sincronizada', 'letra_origem', 'atualizado', 'duracao'})
        self.assertEqual(registros[0]['duracao'], DURACAO)
        self.assertEqual(registros[0]['classe'], 'completar')
        self.assertEqual(registros[0]['letra_origem'], 'LRCLIB')
        self.assertEqual(registros[0]['letra'].splitlines()[-1], R)
        self.assertEqual(registros[1]['letra_origem'], 'TRANSCRICAO')
        self.assertEqual(registros[1]['atualizado'], 'h1')
        self.assertIsNone(validar_lrc(registros[0]['letra_sincronizada'], registros[0]['letra'], DURACAO))
        self.assertEqual(registros[2]['letra'], 'letra que fica')
        self.assertEqual(registros[2]['atualizado'], 'h3')

    def test_ordem_das_secoes(self):
        transcricoes = {
            1: transcricao_com_id(1, OUVIDO),
            2: transcricao_com_id(2, [('uh uh yeah baby', 5.0), ('oh oh come along', 12.0)]),
            3: {'id': 3, 'situacao': 'sem_voz', 'duracao': 30.0},
            4: transcricao_com_id(4, OUTRA_OUVIDA),
            5: transcricao_com_id(5, [(R_OUVIDO, 10.0), (V1, 15.0), (V2, 20.0)]),
        }
        letras = [
            linha_de_letra(3, 'fica', 'JAMENDO'),
            linha_de_letra(5, '\n'.join([R, V1, V2]), 'JAMENDO'),
            linha_de_letra(2, '', ''),
            linha_de_letra(1, REFERENCIA, 'LRCLIB'),
            linha_de_letra(4, OUTRA, 'JAMENDO'),
        ]
        contagem = self.gerar(transcricoes, letras)
        self.assertEqual(contagem, {'substituir': 1, 'completar': 1, 'transcrever': 1, 'tempos': 1, 'sem_mudanca': 1})
        html = (self.pasta / 'relatorio.html').read_text(encoding='utf-8')
        posicoes = [html.index(f'id="musica-{i}"') for i in (4, 1, 2, 5, 3)]
        self.assertEqual(posicoes, sorted(posicoes))
        self.assertIn('python aplicar.py', html)
        linhas = ler_decisoes(self.pasta)
        self.assertEqual([l['id'] for l in linhas], ['4', '1', '2', '5', '3'])
        self.assertEqual(linhas[0]['decisao'], 'revisar')

    def test_html_escapa_texto(self):
        t = transcricao_com_id(1, OUVIDO)
        t['titulo'] = '<i>Título</i> & "cia"'
        letras = [linha_de_letra(1, '<b>&"x"</b>\n' + REFERENCIA, 'LRCLIB')]
        self.gerar({1: t}, letras)
        html = (self.pasta / 'relatorio.html').read_text(encoding='utf-8')
        self.assertIn('&lt;b&gt;&amp;&quot;x&quot;&lt;/b&gt;', html)
        self.assertNotIn('<b>&"x"</b>', html)
        self.assertNotIn('<i>Título</i>', html)
        self.assertIn('&lt;i&gt;Título&lt;/i&gt; &amp; &quot;cia&quot;', html)

    def test_html_rotula_versos_inseridos_e_tempos(self):
        transcricoes = {1: transcricao_com_id(1, OUVIDO + [('uh uh yeah baby', 35.0)])}
        self.gerar(transcricoes, [linha_de_letra(1, REFERENCIA, 'LRCLIB')])
        html = (self.pasta / 'relatorio.html').read_text(encoding='utf-8')
        self.assertIn('cópia da referência', html)
        self.assertIn('do modelo', html)
        self.assertIn('0:30', html)

    def test_musica_sem_transcricao_mantem_a_letra(self):
        letras = [linha_de_letra(7, 'minha letra\nde sempre', 'PUBLICADOR', '[00:01.00] <00:01.00>minha', 'hx')]
        contagem = self.gerar({}, letras)
        self.assertEqual(contagem, {'sem_mudanca': 1})
        r = json.loads((self.pasta / 'resultado.jsonl').read_text(encoding='utf-8'))
        self.assertEqual(r['classe'], 'sem_mudanca')
        self.assertEqual(r['letra'], 'minha letra\nde sempre')
        self.assertEqual(r['letra_origem'], 'PUBLICADOR')
        self.assertEqual(r['atualizado'], 'hx')
        linhas = ler_decisoes(self.pasta)
        self.assertEqual(linhas[0]['decisao'], 'manter')
        self.assertEqual(linhas[0]['titulo'], 'música 7')
        html = (self.pasta / 'relatorio.html').read_text(encoding='utf-8')
        self.assertIn('música 7', html)

    def test_csv_usa_ponto_e_virgula_para_abrir_em_colunas_no_excel(self):
        t = transcricao_com_id(1, OUVIDO)
        t['titulo'] = 'Canção; "nova"'
        self.gerar({1: t}, [linha_de_letra(1, REFERENCIA, 'LRCLIB')])
        texto = (self.pasta / 'decisoes.csv').read_text(encoding='utf-8-sig')
        cabecalho = texto.splitlines()[0]
        self.assertEqual(cabecalho, 'id;titulo;artista;classe;decisao;observacao')
        self.assertEqual(ler_decisoes(self.pasta)[0]['titulo'], 'Canção; "nova"')

    def test_csv_bloqueia_formulas_do_excel(self):
        t = transcricao_com_id(1, OUVIDO)
        t['titulo'] = '=HYPERLINK("http://x")'
        t['artista'] = '@fulano'
        t2 = transcricao_com_id(2, OUVIDO)
        t2['titulo'] = '-2+3'
        t3 = transcricao_com_id(3, OUVIDO)
        t3['titulo'] = '+cmd'
        letras = [linha_de_letra(i, REFERENCIA, 'LRCLIB') for i in (1, 2, 3)]
        self.gerar({1: t, 2: t2, 3: t3}, letras)
        linhas = {int(l['id']): l for l in ler_decisoes(self.pasta)}
        self.assertEqual(linhas[1]['titulo'], "'=HYPERLINK(\"http://x\")")
        self.assertEqual(linhas[1]['artista'], "'@fulano")
        self.assertEqual(linhas[2]['titulo'], "'-2+3")
        self.assertEqual(linhas[3]['titulo'], "'+cmd")

    def test_csv_nao_mexe_em_texto_comum(self):
        self.gerar({1: transcricao_com_id(1, OUVIDO)}, [linha_de_letra(1, REFERENCIA, 'LRCLIB')])
        linha = ler_decisoes(self.pasta)[0]
        self.assertEqual(linha['titulo'], 'Teste')
        self.assertEqual(linha['artista'], 'Alguém')

    def test_relatorio_tem_link_de_audio_so_para_http(self):
        letras = [linha_de_letra(1, REFERENCIA, 'LRCLIB', audio_url='https://exemplo.test/a.mp3?x=1&y="2"'),
                  linha_de_letra(2, 'fica', 'JAMENDO', audio_url='javascript:alert(1)'),
                  linha_de_letra(3, 'fica', 'JAMENDO', audio_url=''),
                  linha_de_letra(4, 'fica', 'JAMENDO')]
        self.gerar({1: transcricao_com_id(1, OUVIDO)}, letras)
        html = (self.pasta / 'relatorio.html').read_text(encoding='utf-8')
        self.assertIn('<a href="https://exemplo.test/a.mp3?x=1&amp;y=&quot;2&quot;"', html)
        self.assertIn('>ouvir</a>', html)
        self.assertEqual(html.count('>ouvir</a>'), 1)
        self.assertNotIn('javascript:', html)

    def test_csv_com_bom_e_cabecalho(self):
        t = transcricao_com_id(1, OUVIDO)
        t['titulo'] = 'Canção, "nova"'
        self.gerar({1: t}, [linha_de_letra(1, REFERENCIA, 'LRCLIB')])
        self.assertTrue((self.pasta / 'decisoes.csv').read_bytes().startswith(b'\xef\xbb\xbf'))
        with open(self.pasta / 'decisoes.csv', encoding='utf-8-sig', newline='') as f:
            leitor = csv.DictReader(f, delimiter=';')
            self.assertEqual(leitor.fieldnames, ['id', 'titulo', 'artista', 'classe', 'decisao', 'observacao'])
            linha = next(leitor)
        self.assertEqual(linha['titulo'], 'Canção, "nova"')
        self.assertEqual(linha['classe'], 'completar')
        self.assertEqual(linha['decisao'], 'aplicar')


class EstrofesTest(unittest.TestCase):
    def test_letra_proposta_mantem_a_linha_em_branco_da_referencia(self):
        m = mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(OUVIDO))
        self.assertEqual(letra_de(m.versos), '\n'.join([R, V1, '', R, V2, R]))

    def test_lrc_continua_sem_linhas_vazias_e_valida(self):
        m = mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(OUVIDO))
        lrc = montar_lrc(m.versos)
        self.assertNotIn('\n\n', lrc)
        self.assertTrue(all(l.strip() for l in lrc.splitlines()))
        self.assertIsNone(validar_lrc(lrc, letra_de(m.versos), DURACAO))

    def test_texto_de_cada_verso_e_o_da_referencia(self):
        m = mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(OUVIDO))
        self.assertEqual([v.texto for v in m.versos], [R, V1, R, V2, R])

    def test_verso_nao_ouvido_mantem_a_quebra_de_estrofe(self):
        c = 'a chuva cai sobre os telhados antigos'
        referencia = '\n'.join([R, V1, '', c, V2])
        m = mesclar(referencia, None, 'JAMENDO', transcricao_de([(R, 10.0), (V1, 15.0), (V2, 25.0)]))
        self.assertEqual([v.tipo for v in m.versos], ['ouvido', 'ouvido', 'nao_ouvido', 'ouvido'])
        self.assertEqual(letra_de(m.versos), '\n'.join([R, V1, '', c, V2]))

    def test_copia_e_verso_do_modelo_nao_inventam_linha_em_branco(self):
        ouvido = OUVIDO + [('uh uh yeah baby', 35.0)]
        m = mesclar(REFERENCIA, None, 'LRCLIB', transcricao_de(ouvido))
        self.assertEqual(letra_de(m.versos), '\n'.join([R, V1, '', R, V2, R, 'uh uh yeah baby']))

    def test_estrofes_chegam_ao_resultado_gravado(self):
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp)
            gerar_saidas({1: transcricao_com_id(1, OUVIDO)}, [linha_de_letra(1, REFERENCIA, 'LRCLIB')], pasta)
            r = json.loads((pasta / 'resultado.jsonl').read_text(encoding='utf-8'))
        self.assertIn('\n\n', r['letra'])
        self.assertIsNone(validar_lrc(r['letra_sincronizada'], r['letra'], DURACAO))
        self.assertNotIn('\n\n', r['letra_sincronizada'])


if __name__ == '__main__':
    unittest.main()
