"""Testes do registro por música do transcrever.py (não precisam do faster-whisper)."""

import unittest
from types import SimpleNamespace

from transcrever import registro_da_musica

MUSICA = {'id': '7', 'titulo': 'Noite', 'artista': 'Alguém', 'audio_url': 'x'}


def palavra(texto, inicio, fim):
    return SimpleNamespace(word=f' {texto}', start=inicio, end=fim)


def segmento(textos, inicio=0.0, passo=0.5):
    palavras = [palavra(t, inicio + i * passo, inicio + (i + 1) * passo) for i, t in enumerate(textos)]
    return SimpleNamespace(
        text=' '.join(textos), words=palavras, avg_logprob=-0.3, no_speech_prob=0.1, compression_ratio=1.2,
    )


class RegistroDaMusicaTest(unittest.TestCase):
    def test_registro_ok_tem_palavras_ordenadas(self):
        tarde = segmento('a noite cai devagar sobre a cidade inteira'.split(), inicio=40.0)
        cedo = segmento('luzes acesas na avenida vazia tarde'.split(), inicio=5.0)
        r = registro_da_musica(MUSICA, [tarde, cedo], 'pt', 180.0, 'large-v3')
        self.assertEqual(r['situacao'], 'ok')
        inicios = [p['inicio'] for p in r['palavras']]
        self.assertEqual(inicios, sorted(inicios))
        self.assertEqual(r['palavras'][0]['texto'], 'luzes')
        self.assertEqual(set(r['palavras'][0]), {'texto', 'inicio', 'fim'})

    def test_sem_texto_e_sem_voz(self):
        vazio = SimpleNamespace(text='  ', words=[], avg_logprob=-0.3, no_speech_prob=0.1, compression_ratio=1.0)
        for segmentos in ([], [vazio]):
            r = registro_da_musica(MUSICA, segmentos, None, 120.0, 'large-v3')
            self.assertEqual(r['situacao'], 'sem_voz')
            self.assertEqual(r['palavras'], [])

    def test_texto_curto_e_descartada(self):
        r = registro_da_musica(MUSICA, [segmento(['oi', 'tudo', 'bem'])], 'pt', 120.0, 'large-v3')
        self.assertEqual(r['situacao'], 'descartada')
        self.assertEqual(r['palavras'], [])

    def test_repeticao_pura_e_descartada(self):
        r = registro_da_musica(MUSICA, [segmento(['yeah'] * 30)], 'en', 120.0, 'large-v3')
        self.assertEqual(r['situacao'], 'descartada')
        self.assertEqual(r['palavras'], [])

    def test_campos_do_registro(self):
        r = registro_da_musica(MUSICA, [], None, 99.5, 'large-v3')
        self.assertEqual(
            set(r), {'id', 'titulo', 'artista', 'modelo', 'situacao', 'idioma', 'duracao', 'palavras'},
        )
        self.assertIsInstance(r['id'], int)
        self.assertEqual(r['duracao'], 99.5)
        self.assertEqual(r['modelo'], 'large-v3')


if __name__ == '__main__':
    unittest.main()
