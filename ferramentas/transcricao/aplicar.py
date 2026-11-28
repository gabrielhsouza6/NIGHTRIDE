"""Passo final: grava no banco as letras aprovadas no relatório da mescla.

Uso:  python aplicar.py PASTA [--banco NOME] [--confirmar]

PASTA tem o decisoes.csv (editado) e o resultado.jsonl gerados pelo mesclar.py. Sem --confirmar só imprime
o que faria. Com --confirmar grava tudo numa transação, e só nas músicas cuja letra no banco ainda é a
mesma da exportação do preparar.ps1 (confere pelo hash `atualizado`).
"""

import argparse
import csv
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from mesclar import validar_lrc

DECISOES_VALIDAS = ('aplicar', 'manter', 'revisar')
ORIGENS_VALIDAS = ('PUBLICADOR', 'LRCLIB', 'JAMENDO', 'TRANSCRICAO')
COLUNAS_CSV = ['id', 'letra', 'letra_sincronizada', 'letra_origem', 'atualizado']
RAIZ = Path(__file__).resolve().parents[2]


# ---------------------------------------------------------------------------------------------
# Leitura dos arquivos

def ler_decisoes(caminho):
    """{id: decisão} do decisoes.csv. Aceita `,` ou `;` (pelo cabeçalho), UTF-8 com ou sem BOM ou cp1252."""
    bruto = Path(caminho).read_bytes()
    try:
        texto = bruto.decode('utf-8-sig')
    except UnicodeDecodeError:
        texto = bruto.decode('cp1252')  # "CSV" (ANSI) do Excel
    cabecalho = texto.split('\n', 1)[0]
    separador = ';' if cabecalho.count(';') > cabecalho.count(',') else ','
    leitor = csv.DictReader(io.StringIO(texto, newline=''), delimiter=separador)
    if not leitor.fieldnames or 'id' not in leitor.fieldnames or 'decisao' not in leitor.fieldnames:
        raise ValueError(f'{caminho}: o cabeçalho precisa ter as colunas id e decisao')
    decisoes = {}
    for linha in leitor:
        n = leitor.line_num
        try:
            id_ = int((linha['id'] or '').strip())
        except ValueError:
            raise ValueError(f'{caminho}, linha {n}: id inválido {linha["id"]!r}') from None
        decisao = (linha['decisao'] or '').strip().lower()
        if decisao not in DECISOES_VALIDAS:
            raise ValueError(f'{caminho}, linha {n}: decisão {linha["decisao"]!r} inválida '
                             f'(use {", ".join(DECISOES_VALIDAS)})')
        if id_ in decisoes:
            raise ValueError(f'{caminho}, linha {n}: id {id_} repetido')
        decisoes[id_] = decisao
    return decisoes


def ler_resultados(caminho):
    """{id: registro} do resultado.jsonl."""
    resultados = {}
    with open(caminho, encoding='utf-8') as f:
        for n, linha in enumerate(f, 1):
            if not linha.strip():
                continue
            try:
                registro = json.loads(linha)
                id_ = int(registro['id'])
            except (ValueError, KeyError, TypeError):
                raise ValueError(f'{caminho}, linha {n}: JSON ou id inválido') from None
            if id_ in resultados:
                raise ValueError(f'{caminho}, linha {n}: id {id_} repetido')
            resultados[id_] = registro
    return resultados


# ---------------------------------------------------------------------------------------------
# Plano e aplicação

def _problema_do_lrc(registro):
    if not (registro.get('letra') or '').strip():
        return 'letra vazia'  # nunca apagar uma letra no banco
    lrc = registro.get('letra_sincronizada') or ''
    if not lrc:
        return None
    duracao = registro.get('duracao')
    if not duracao:
        return 'sem duração da música para conferir os tempos'
    return validar_lrc(lrc, registro.get('letra') or '', float(duracao))


def planejar(decisoes, resultados):
    """Registros a gravar: só decisão `aplicar`, nunca a classe sem_mudanca.

    Cada item é o registro do resultado.jsonl mais a chave `problema` (None quando o LRC serve)."""
    plano = []
    for id_, decisao in decisoes.items():
        if decisao != 'aplicar':
            continue
        if id_ not in resultados:
            raise ValueError(f'id {id_} está marcado como aplicar, mas não tem registro no resultado.jsonl')
        registro = resultados[id_]
        if registro.get('classe') == 'sem_mudanca':
            continue
        plano.append({**registro, 'id': id_, 'problema': _problema_do_lrc(registro)})
    return plano


def _sql(caminho_csv):
    origens = ', '.join(f"'{o}'" for o in ORIGENS_VALIDAS)
    caminho = str(caminho_csv).replace('\\', '/').replace("'", "''")
    return f'''\\set ON_ERROR_STOP on
BEGIN;
SET lock_timeout = '10s';

DO $$
DECLARE restricao record;
BEGIN
  FOR restricao IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'musicas'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%letra_origem%'
  LOOP
    EXECUTE format('ALTER TABLE musicas DROP CONSTRAINT %I', restricao.conname);
  END LOOP;
  ALTER TABLE musicas ADD CONSTRAINT musicas_letra_origem_check CHECK (letra_origem IN ({origens}));
END $$;

CREATE TEMP TABLE tmp (id bigint, letra text, letra_sincronizada text, letra_origem text, atualizado text);
\\copy tmp FROM '{caminho}' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')

UPDATE musicas
SET letra = tmp.letra,
    letra_sincronizada = NULLIF(tmp.letra_sincronizada, ''),
    letra_origem = NULLIF(tmp.letra_origem, ''),
    letra_buscada = true
FROM tmp
WHERE musicas.id = tmp.id
  AND musicas.origem = 'JAMENDO'
  AND md5(coalesce(musicas.letra,'') || chr(31) || coalesce(musicas.letra_sincronizada,'') || chr(31) || coalesce(musicas.letra_origem,'')) = tmp.atualizado
RETURNING musicas.id;

COMMIT;
'''


def _escrever_csv(validos):
    """CSV temporário (UTF-8 sem BOM, tudo entre aspas, \\n) que o \\copy lê de volta idêntico."""
    fd, nome = tempfile.mkstemp(prefix='aplicar-', suffix='.csv')
    caminho = Path(nome)
    with os.fdopen(fd, 'w', encoding='utf-8', newline='') as f:
        escritor = csv.writer(f, quoting=csv.QUOTE_ALL, lineterminator='\n')
        escritor.writerow(COLUNAS_CSV)
        for r in validos:
            escritor.writerow([r['id'], r.get('letra') or '', r.get('letra_sincronizada') or '',
                               r.get('letra_origem') or '', r.get('atualizado') or ''])
    return caminho


def aplicar(plano, executar_sql):
    """Grava os itens válidos do plano com `executar_sql(sql, caminho_csv) -> saída do psql`.

    Devolve {'gravadas': [ids], 'puladas_hash': [ids], 'invalidas': [(id, problema)]}."""
    validos = [p for p in plano if not p['problema']]
    invalidas = [(p['id'], p['problema']) for p in plano if p['problema']]
    gravadas = []
    if validos:
        caminho = _escrever_csv(validos)
        try:
            saida = executar_sql(_sql(caminho), caminho)
        finally:
            caminho.unlink(missing_ok=True)
        devolvidos = {int(l) for l in (x.strip() for x in saida.splitlines()) if re.fullmatch(r'[0-9]+', l)}
        gravadas = [p['id'] for p in validos if p['id'] in devolvidos]
    gravadas_set = set(gravadas)
    puladas = [p['id'] for p in validos if p['id'] not in gravadas_set]
    return {'gravadas': gravadas, 'puladas_hash': puladas, 'invalidas': invalidas}


# ---------------------------------------------------------------------------------------------
# psql de verdade (mesmo caminho do preparar.ps1)

def _config_do_banco():
    config = {}
    for linha in (RAIZ / 'backend' / '.env').read_text(encoding='utf-8').splitlines():
        m = re.match(r'^\s*([A-Z_]+)=(.*)$', linha)
        if m:
            config[m.group(1)] = m.group(2)
    return config


def _achar_psql():
    achado = shutil.which('psql')
    if achado:
        return achado
    candidatos = sorted(Path('C:/Program Files/PostgreSQL').glob('*/bin/psql.exe'))
    if candidatos:
        return str(candidatos[-1])
    raise RuntimeError('psql não encontrado (nem no PATH, nem em C:\\Program Files\\PostgreSQL).')


def executar_psql(sql, caminho_csv, banco='musica'):
    config = _config_do_banco()
    env = {**os.environ, 'PGPASSWORD': config.get('DB_PASSWORD', ''), 'PGCLIENTENCODING': 'UTF8'}
    usuario = config.get('DB_USER') or 'postgres'
    fd, nome = tempfile.mkstemp(prefix='aplicar-', suffix='.sql')
    script = Path(nome)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as f:
            f.write(sql)
        processo = subprocess.run(
            [_achar_psql(), '-h', 'localhost', '-U', usuario, '-d', banco, '-w', '-q', '-At', '-f', str(script)],
            env=env, capture_output=True)
    finally:
        script.unlink(missing_ok=True)
    if processo.returncode != 0:
        erro = processo.stderr.decode('utf-8', errors='replace').strip()
        raise RuntimeError(f'psql falhou (nada foi gravado):\n{erro}')
    return processo.stdout.decode('utf-8', errors='replace')


# ---------------------------------------------------------------------------------------------
# Linha de comando

def _lista(ids):
    return ', '.join(str(i) for i in ids) if ids else '-'


def main(argv=None, executor=None):
    parser = argparse.ArgumentParser(description='Grava no banco as letras aprovadas no relatório da mescla.')
    parser.add_argument('pasta', help='pasta com decisoes.csv e resultado.jsonl')
    parser.add_argument('--banco', default='musica',
                        help='banco de dados alvo (padrão: musica); útil para ensaiar numa cópia')
    parser.add_argument('--confirmar', action='store_true', help='grava de verdade (sem isso só mostra o plano)')
    args = parser.parse_args(argv)
    pasta = Path(args.pasta)
    try:
        decisoes = ler_decisoes(pasta / 'decisoes.csv')
        plano = planejar(decisoes, ler_resultados(pasta / 'resultado.jsonl'))
    except (ValueError, OSError) as erro:
        print(f'erro: {erro}', file=sys.stderr)
        return 1

    validos = [p['id'] for p in plano if not p['problema']]
    invalidos = [(p['id'], p['problema']) for p in plano if p['problema']]
    if not args.confirmar:
        print(f'Plano: {len(validos)} músicas a gravar: {_lista(validos)}')
        for id_, problema in invalidos:
            print(f'  LRC inválido, pulada: {id_} ({problema})')
        print('Nada foi gravado. Rode de novo com --confirmar para aplicar.')
        return 0

    try:
        executor = executor or (lambda sql, caminho: executar_psql(sql, caminho, banco=args.banco))
        relatorio = aplicar(plano, executor)
    except (RuntimeError, OSError) as erro:
        print(f'erro: {erro}', file=sys.stderr)
        return 1
    print(f'gravadas: {len(relatorio["gravadas"])} ({_lista(relatorio["gravadas"])})')
    print(f'puladas, mudou depois do relatório ou não é do Jamendo: {len(relatorio["puladas_hash"])} '
          f'({_lista(relatorio["puladas_hash"])})')
    for id_, problema in relatorio['invalidas']:
        print(f'  LRC inválido, pulada: {id_} ({problema})')
    return 0


if __name__ == '__main__':
    sys.exit(main())
