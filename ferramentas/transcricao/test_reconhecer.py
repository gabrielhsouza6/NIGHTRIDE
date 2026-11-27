"""Testes das funções puras de reconhecer.py (rodam sem o faster-whisper instalado)."""

import json
import os
import subprocess
import sys
import unittest
from types import SimpleNamespace

from reconhecer import escolher_idioma, evento, palavras_aproveitaveis


def segmento(texto=' oi', avg_logprob=-0.3, no_speech_prob=0.1, compression_ratio=1.2, inicio=1.234, fim=1.5):
    return SimpleNamespace(
        text=texto,
        avg_logprob=avg_logprob,
        no_speech_prob=no_speech_prob,
        compression_ratio=compression_ratio,
        words=[SimpleNamespace(word=texto, start=inicio, end=fim)],
    )


class PalavrasAproveitaveisTest(unittest.TestCase):
    def test_palavras_de_trecho_bom(self):
        self.assertEqual(palavras_aproveitaveis([segmento()]), [{'texto': 'oi', 'inicio': 1.23, 'fim': 1.5}])

    def test_descarta_trecho_de_baixa_confianca(self):
        self.assertEqual(palavras_aproveitaveis([segmento(avg_logprob=-1.5)]), [])

    def test_descarta_trecho_repetitivo(self):
        self.assertEqual(palavras_aproveitaveis([segmento(compression_ratio=3)]), [])

    def test_descarta_trecho_sem_fala(self):
        self.assertEqual(palavras_aproveitaveis([segmento(no_speech_prob=0.9, avg_logprob=-0.8)]), [])

    def test_ignora_palavra_vazia(self):
        seg = segmento()
        seg.words.append(SimpleNamespace(word='  ', start=2.0, end=2.1))
        self.assertEqual(len(palavras_aproveitaveis([seg])), 1)


class EventoTest(unittest.TestCase):
    def test_evento_uma_linha_json(self):
        linha = evento('fim', idioma='pt')
        self.assertEqual(json.loads(linha), {'tipo': 'fim', 'idioma': 'pt'})
        self.assertNotIn('\n', linha)

    def test_evento_mantem_acentos(self):
        self.assertIn('ção', evento('erro', mensagem='falha de transcrição'))


class EscolherIdiomaTest(unittest.TestCase):
    def test_fixa_na_primeira_janela_com_palavras_e_confianca(self):
        self.assertEqual(escolher_idioma(None, 'pt', 0.9, True), 'pt')
        self.assertEqual(escolher_idioma(None, 'pt', 0.5, True), 'pt')

    def test_janela_sem_palavras_nao_fixa(self):
        self.assertIsNone(escolher_idioma(None, 'en', 0.95, False))

    def test_deteccao_incerta_nao_fixa(self):
        self.assertIsNone(escolher_idioma(None, 'ja', 0.3, True))

    def test_depois_de_fixado_mantem(self):
        self.assertEqual(escolher_idioma('pt', 'en', 0.99, True), 'pt')


class SaidaUtf8Test(unittest.TestCase):
    def test_erro_com_caracteres_nao_latinos_sai_em_utf8_pelo_pipe(self):
        # Sem PYTHONIOENCODING/PYTHONUTF8, o stdout em pipe usaria a página de código local (cp1252 no Windows).
        ambiente = {k: v for k, v in os.environ.items() if k not in ('PYTHONIOENCODING', 'PYTHONUTF8')}
        codigo = chr(10).join([
            'import reconhecer, sys',
            'def falha(*a):',
            '    raise RuntimeError("falha 日本語 Привет")',
            'reconhecer.reconhecer = falha',
            'sys.argv = ["reconhecer.py", "x.mp3"]',
            'sys.exit(reconhecer.main())',
        ])
        r = subprocess.run([sys.executable, '-c', codigo], capture_output=True, env=ambiente, cwd=os.path.dirname(os.path.abspath(__file__)))
        self.assertEqual(r.returncode, 1, r.stderr.decode('utf-8', 'replace'))
        self.assertEqual(json.loads(r.stdout.decode('utf-8')), {'tipo': 'erro', 'mensagem': 'falha 日本語 Привет'})


if __name__ == '__main__':
    unittest.main()
