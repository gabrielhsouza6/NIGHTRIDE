"""Testes do aplicar.py. Letras inventadas, nada de música real; o banco nunca é tocado (executor falso)."""

import contextlib
import csv
import io
import json
import tempfile
import subprocess
import unittest
from pathlib import Path
from unittest import mock

import aplicar as modulo_aplicar
from aplicar import aplicar, ler_decisoes, ler_resultados, main, planejar
from mesclar import validar_lrc

LETRA = 'o vento leva a minha voz'
LRC = '[00:01.00] <00:01.00>o <00:01.50>vento <00:02.00>leva <00:02.50>a <00:03.00>minha <00:03.50>voz'
LRC_RUIM = '[00:01.00] nada a ver'
CABECALHO = 'id,titulo,artista,classe,decisao,observacao'


def resultado(id_, classe='completar', letra=LETRA, lrc=LRC, origem='TRANSCRICAO', duracao=60.0, hash_='h'):
    return {'id': id_, 'classe': classe, 'letra': letra, 'letra_sincronizada': lrc,
            'letra_origem': origem, 'atualizado': hash_ + str(id_), 'duracao': duracao}


class ArquivosTemporarios(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.pasta = Path(self._tmp.name)

    def escrever_decisoes(self, linhas, separador=',', bom=True):
        cab = CABECALHO.replace(',', separador)
        texto = '\r\n'.join([cab] + [separador.join(l) for l in linhas]) + '\r\n'
        (self.pasta / 'decisoes.csv').write_text(texto, encoding='utf-8-sig' if bom else 'utf-8', newline='')
        return self.pasta / 'decisoes.csv'

    def escrever_resultados(self, registros):
        with open(self.pasta / 'resultado.jsonl', 'w', encoding='utf-8', newline='\n') as f:
            for r in registros:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')
        return self.pasta / 'resultado.jsonl'


class LerDecisoesTest(ArquivosTemporarios):
    def test_le_decisoes_com_ponto_e_virgula_e_bom(self):
        caminho = self.escrever_decisoes([['1', 'a', 'b', 'completar', 'aplicar', ''],
                                          ['2', 'c', 'd', 'tempos', 'manter', '']], separador=';')
        self.assertEqual(ler_decisoes(caminho), {1: 'aplicar', 2: 'manter'})

    def test_le_decisoes_com_virgula_sem_bom(self):
        caminho = self.escrever_decisoes([['7', 'a', 'b', 'completar', 'revisar', '']], bom=False)
        self.assertEqual(ler_decisoes(caminho), {7: 'revisar'})

    def test_le_arquivo_salvo_pelo_excel_com_ponto_e_virgula_e_aspas(self):
        texto = ('﻿id;titulo;artista;classe;decisao;observacao\r\n'
                 '1;"Canção ""nova""; parte 2";"Fulano";completar;aplicar;"3 versos; ok"\r\n'
                 '2;b;c;tempos;manter;\r\n')
        caminho = self.pasta / 'decisoes.csv'
        caminho.write_bytes(texto.encode('utf-8'))
        self.assertEqual(ler_decisoes(caminho), {1: 'aplicar', 2: 'manter'})

    def test_le_arquivo_em_cp1252_salvo_como_csv_ansi_do_excel(self):
        texto = ('id;titulo;artista;classe;decisao;observacao\r\n'
                 '1;Canção;Açaí;completar;aplicar;ação\r\n')
        caminho = self.pasta / 'decisoes.csv'
        caminho.write_bytes(texto.encode('cp1252'))
        self.assertEqual(ler_decisoes(caminho), {1: 'aplicar'})

    def test_titulo_com_aspas_e_ponto_e_virgula_nao_quebra_as_colunas(self):
        texto = ('id,titulo,artista,classe,decisao,observacao\r\n'
                 '5,"a ""b""; c",x,tempos,manter,\r\n')
        caminho = self.pasta / 'decisoes.csv'
        caminho.write_bytes(texto.encode('utf-8'))
        self.assertEqual(ler_decisoes(caminho), {5: 'manter'})

    def test_decisao_invalida_da_erro_com_linha(self):
        caminho = self.escrever_decisoes([['1', 'a', 'b', 'completar', 'aplicar', ''],
                                          ['2', 'c', 'd', 'tempos', 'talvez', '']])
        with self.assertRaisesRegex(ValueError, r'linha 3.*talvez'):
            ler_decisoes(caminho)

    def test_id_repetido_em_decisoes_da_erro_com_linha(self):
        caminho = self.escrever_decisoes([['1', 'a', 'b', 'completar', 'aplicar', ''],
                                          ['1', 'a', 'b', 'completar', 'manter', '']])
        with self.assertRaisesRegex(ValueError, r'linha 3.*repetido'):
            ler_decisoes(caminho)

    def test_id_repetido_em_resultado_da_erro_com_linha(self):
        caminho = self.escrever_resultados([resultado(1), resultado(2), resultado(1)])
        with self.assertRaisesRegex(ValueError, r'linha 3.*repetido'):
            ler_resultados(caminho)


class PlanejarTest(unittest.TestCase):
    def test_so_aplicar_entra_no_plano(self):
        resultados = {1: resultado(1), 2: resultado(2), 3: resultado(3)}
        plano = planejar({1: 'aplicar', 2: 'manter', 3: 'revisar'}, resultados)
        self.assertEqual([p['id'] for p in plano], [1])
        self.assertIsNone(plano[0]['problema'])

    def test_sem_mudanca_nunca_e_gravado(self):
        resultados = {1: resultado(1, classe='sem_mudanca')}
        self.assertEqual(planejar({1: 'aplicar'}, resultados), [])

    def test_aplicar_sem_registro_no_resultado_da_erro(self):
        with self.assertRaisesRegex(ValueError, r'42.*resultado'):
            planejar({42: 'aplicar'}, {})

    def test_lrc_invalido_e_marcado_com_o_problema(self):
        ruim = resultado(1, lrc=LRC_RUIM)
        plano = planejar({1: 'aplicar'}, {1: ruim})
        self.assertEqual(len(plano), 1)
        self.assertEqual(plano[0]['problema'], validar_lrc(LRC_RUIM, LETRA, 60.0))
        self.assertIsNotNone(plano[0]['problema'])

    def test_lrc_alem_da_duracao_e_invalido(self):
        plano = planejar({1: 'aplicar'}, {1: resultado(1, duracao=2.0)})
        self.assertIsNotNone(plano[0]['problema'])

    def test_sem_duracao_com_lrc_e_invalido(self):
        plano = planejar({1: 'aplicar'}, {1: resultado(1, duracao=None)})
        self.assertIn('sem duração', plano[0]['problema'])

    def test_letra_vazia_ou_so_espacos_e_invalida(self):
        for letra in ('', '  \n\t '):
            plano = planejar({1: 'aplicar'}, {1: resultado(1, letra=letra, lrc='')})
            self.assertEqual(plano[0]['problema'], 'letra vazia')

    def test_lrc_vazio_e_valido_sem_duracao(self):
        plano = planejar({1: 'aplicar'}, {1: resultado(1, lrc='', duracao=None)})
        self.assertIsNone(plano[0]['problema'])


class ExecutorFalso:
    def __init__(self, respostas=None):
        self.chamadas = []
        self.respostas = list(respostas or [])
        self.csv_lido = None
        self.bytes_csv = None

    def __call__(self, sql, caminho_csv):
        self.chamadas.append((sql, caminho_csv))
        if caminho_csv is not None:
            with open(caminho_csv, 'rb') as f:
                self.bytes_csv = f.read()
            with open(caminho_csv, encoding='utf-8', newline='') as f:
                self.csv_lido = list(csv.DictReader(f))
        return self.respostas.pop(0) if self.respostas else ''


class AplicarTest(unittest.TestCase):
    def plano(self, *registros):
        return planejar({r['id']: 'aplicar' for r in registros}, {r['id']: r for r in registros})

    def test_sql_tem_transacao_restricao_e_filtro_de_hash(self):
        executor = ExecutorFalso(['1\n'])
        aplicar(self.plano(resultado(1)), executor)
        sql, caminho = executor.chamadas[0]
        self.assertIn('ON_ERROR_STOP', sql)
        self.assertLess(sql.index('BEGIN'), sql.index('UPDATE musicas'))
        self.assertGreater(sql.index('COMMIT'), sql.index('UPDATE musicas'))
        self.assertIn('pg_constraint', sql)
        for origem in ('PUBLICADOR', 'LRCLIB', 'JAMENDO', 'TRANSCRICAO'):
            self.assertIn(f"'{origem}'", sql)
        self.assertIn('CREATE TEMP TABLE tmp', sql)
        self.assertIn("\\copy tmp FROM '" + str(caminho).replace('\\', '/') + "'", sql)
        self.assertIn("musicas.origem = 'JAMENDO'", sql)
        self.assertIn('chr(31)', sql)
        self.assertIn('= tmp.atualizado', sql)
        self.assertIn('letra_buscada = true', sql)
        self.assertIn('RETURNING musicas.id', sql)
        self.assertLess(sql.index('BEGIN'), sql.index("SET lock_timeout = '10s';"))
        self.assertLess(sql.index("SET lock_timeout = '10s';"), sql.index('pg_constraint'))

    def test_csv_temporario_preserva_aspas_quebras_e_nbsp(self):
        letra = 'don\'t say "oi"\r\n segunda linha\n\nterceira, com vírgula; e ponto-e-vírgula'
        executor = ExecutorFalso(['1'])
        aplicar(self.plano(resultado(1, letra=letra, lrc='')), executor)
        self.assertFalse(executor.bytes_csv.startswith(b'\xef\xbb\xbf'))
        self.assertEqual(executor.csv_lido[0]['letra'], letra)
        self.assertEqual(executor.csv_lido[0]['letra_sincronizada'], '')
        self.assertEqual(executor.csv_lido[0]['atualizado'], 'h1')
        self.assertIn("NULLIF(tmp.letra_sincronizada, '')", executor.chamadas[0][0])

    def test_csv_temporario_e_apagado_depois(self):
        executor = ExecutorFalso(['1'])
        aplicar(self.plano(resultado(1)), executor)
        self.assertFalse(executor.chamadas[0][1].exists())

    def test_csv_temporario_e_apagado_quando_o_executor_falha(self):
        caminhos = []

        def quebrado(sql, caminho):
            caminhos.append(caminho)
            raise RuntimeError('psql falhou')

        with self.assertRaises(RuntimeError):
            aplicar(self.plano(resultado(1)), quebrado)
        self.assertFalse(caminhos[0].exists())

    def test_lrc_invalido_e_pulado(self):
        executor = ExecutorFalso(['1'])
        relatorio = aplicar(self.plano(resultado(1), resultado(2, lrc=LRC_RUIM)), executor)
        self.assertEqual([l['id'] for l in executor.csv_lido], ['1'])
        self.assertEqual(relatorio['gravadas'], [1])
        self.assertEqual([i for i, _ in relatorio['invalidas']], [2])
        self.assertEqual(relatorio['puladas_hash'], [])

    def test_so_invalidos_nao_executa_sql(self):
        executor = ExecutorFalso()
        relatorio = aplicar(self.plano(resultado(2, lrc=LRC_RUIM)), executor)
        self.assertEqual(executor.chamadas, [])
        self.assertEqual(relatorio['gravadas'], [])

    def test_ids_nao_devolvidos_sao_puladas_por_hash(self):
        executor = ExecutorFalso(['1\n3\n'])
        relatorio = aplicar(self.plano(resultado(1), resultado(2), resultado(3)), executor)
        self.assertEqual(relatorio['gravadas'], [1, 3])
        self.assertEqual(relatorio['puladas_hash'], [2])

    def test_so_linhas_que_sao_inteiros_contam_como_gravadas(self):
        executor = ExecutorFalso(['COPY 2\nUPDATE 2\n 1 \n2\nid 3\nCOMMIT\n'])
        relatorio = aplicar(self.plano(resultado(1), resultado(2), resultado(3)), executor)
        self.assertEqual(relatorio['gravadas'], [1, 2])
        self.assertEqual(relatorio['puladas_hash'], [3])

    def test_segunda_rodada_pula_tudo(self):
        executor = ExecutorFalso(['1\n2\n', ''])
        plano = self.plano(resultado(1), resultado(2))
        primeira = aplicar(plano, executor)
        segunda = aplicar(plano, executor)
        self.assertEqual(primeira['gravadas'], [1, 2])
        self.assertEqual(segunda['gravadas'], [])
        self.assertEqual(segunda['puladas_hash'], [1, 2])


class ExecutarPsqlTest(unittest.TestCase):
    def rodar(self, **kw):
        concluido = subprocess.CompletedProcess([], 0, stdout=b'1\n', stderr=b'')
        with mock.patch.object(modulo_aplicar, '_config_do_banco', return_value={'DB_USER': 'u', 'DB_PASSWORD': 'x'}), \
                mock.patch.object(modulo_aplicar, '_achar_psql', return_value='psql'), \
                mock.patch.object(modulo_aplicar.subprocess, 'run', return_value=concluido) as run:
            saida = modulo_aplicar.executar_psql('SELECT 1;', None, **kw)
        return run.call_args, saida

    def test_banco_padrao_e_musica_e_nunca_pede_senha(self):
        chamada, saida = self.rodar()
        comando = chamada.args[0]
        self.assertEqual(comando[comando.index('-d') + 1], 'musica')
        self.assertIn('-w', comando)
        self.assertEqual(saida, '1\n')

    def test_banco_escolhido_vai_no_argumento_d(self):
        chamada, _ = self.rodar(banco='musica_copia')
        comando = chamada.args[0]
        self.assertEqual(comando[comando.index('-d') + 1], 'musica_copia')

    def test_saida_invalida_e_decodificada_sem_quebrar(self):
        concluido = subprocess.CompletedProcess([], 0, stdout=b'7\n\xff\n', stderr=b'')
        with mock.patch.object(modulo_aplicar, '_config_do_banco', return_value={}), \
                mock.patch.object(modulo_aplicar, '_achar_psql', return_value='psql'), \
                mock.patch.object(modulo_aplicar.subprocess, 'run', return_value=concluido):
            saida = modulo_aplicar.executar_psql('SELECT 1;', None)
        self.assertIn('7', saida)

    def test_main_repassa_banco_ao_psql(self):
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp)
            (pasta / 'decisoes.csv').write_text(CABECALHO + '\n1,a,b,completar,aplicar,\n', encoding='utf-8')
            (pasta / 'resultado.jsonl').write_text(json.dumps(resultado(1)) + '\n', encoding='utf-8')
            with mock.patch.object(modulo_aplicar, 'executar_psql', return_value='1\n') as psql, \
                    contextlib.redirect_stdout(io.StringIO()):
                codigo = main([str(pasta), '--confirmar', '--banco', 'musica_copia'])
        self.assertEqual(codigo, 0)
        self.assertEqual(psql.call_args.kwargs.get('banco'), 'musica_copia')


class LinhaDeComandoTest(ArquivosTemporarios):
    def rodar(self, *args, executor=None):
        saida, erro = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(saida), contextlib.redirect_stderr(erro):
            codigo = main(list(args), executor=executor)
        return codigo, saida.getvalue(), erro.getvalue()

    def preparar(self):
        self.escrever_decisoes([['1', 'a', 'b', 'completar', 'aplicar', ''],
                                ['2', 'a', 'b', 'completar', 'aplicar', ''],
                                ['3', 'a', 'b', 'tempos', 'manter', '']])
        self.escrever_resultados([resultado(1), resultado(2, lrc=LRC_RUIM), resultado(3)])

    def test_sem_confirmar_nao_executa_sql(self):
        self.preparar()
        executor = ExecutorFalso()
        codigo, saida, _ = self.rodar(str(self.pasta), executor=executor)
        self.assertEqual(codigo, 0)
        self.assertEqual(executor.chamadas, [])
        self.assertIn('--confirmar', saida)
        self.assertIn('LRC inválido', saida)

    def test_com_confirmar_usa_o_executor_injetado(self):
        self.preparar()
        executor = ExecutorFalso(['1\n'])
        codigo, saida, _ = self.rodar(str(self.pasta), '--confirmar', executor=executor)
        self.assertEqual(codigo, 0)
        self.assertEqual(len(executor.chamadas), 1)
        self.assertIn('gravadas: 1', saida)
        self.assertIn('mudou depois do relatório ou não é do Jamendo', saida)
        self.assertIn('LRC inválido', saida)

    def test_erro_de_arquivo_nao_executa_nada(self):
        self.escrever_decisoes([['9', 'a', 'b', 'completar', 'aplicar', '']])
        self.escrever_resultados([resultado(1)])
        executor = ExecutorFalso()
        codigo, _, erro = self.rodar(str(self.pasta), '--confirmar', executor=executor)
        self.assertEqual(codigo, 1)
        self.assertIn('9', erro)
        self.assertEqual(executor.chamadas, [])


if __name__ == '__main__':
    unittest.main()
