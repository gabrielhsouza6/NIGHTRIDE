package com.projeto.musica.service;

import com.projeto.musica.dto.BuscaResponse;
import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.PaginaJamendo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.OrdemBusca;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import java.text.Collator;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

/**
 * Busca numa lista só: as publicadas aqui e as do Jamendo, intercaladas na ordem pedida.
 *
 * Cada fonte já vem ordenada (o banco e o Jamendo ordenam). A cada pedido, pega a próxima fatia de
 * cada uma e intercala como quem junta dois montes ordenados: compara só a cabeça de cada monte.
 * A resposta diz quanto foi usado de cada fonte, e o "Mostrar mais" continua dali, sem repetir nem pular.
 * Onde as duas fontes ordenam pelo mesmo critério (nome, data), a ordem é exata entre páginas; em
 * relevância e mais tocadas o Jamendo usa o critério dele, então a intercalação é aproximada.
 *
 * Sem @Transactional próprio: cada importação roda na sua transação (CatalogoService).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BuscaService {

    static final int TAMANHO_PAGINA = 20;

    private final MusicaRepository musicas;
    private final ReproducaoRepository reproducoes;
    private final FavoritoRepository favoritos;
    private final CatalogoService catalogo;
    private final JamendoClient jamendo;
    private final MusicaMapper mapper;

    public BuscaResponse buscar(String q, Genero genero, OrdemBusca ordem, int local, int deJamendo,
            Long usuarioId) {
        String termo = q == null ? "" : q.trim();
        if (termo.length() == 1) {
            throw new IllegalArgumentException("Digite pelo menos 2 letras.");
        }
        OrdemBusca o = ordem == null ? OrdemBusca.MAIS_TOCADAS : ordem;
        int offLocal = Math.max(local, 0);
        int offJamendo = Math.max(deJamendo, 0);

        if (termo.isEmpty() && genero == null) {
            return maisTocadas(offLocal, usuarioId);
        }

        String termoMinusculo = termo.toLowerCase(Locale.ROOT);
        // Um a mais que a página: se sobrar, há mais publicadas depois desta.
        List<Musica> locais = musicas.buscarPublicadas(termoMinusculo, genero, o, offLocal, TAMANHO_PAGINA + 1);

        List<Importada> doJamendo = List.of();
        int cruasDoJamendo = 0;
        boolean jamendoTemMais = false;
        boolean indisponivel = false;
        try {
            PaginaJamendo resposta = jamendo.buscar(termo.isEmpty() ? null : termo, genero, o, offJamendo);
            cruasDoJamendo = resposta.faixas().size();
            doJamendo = importar(resposta.faixas(), genero);
            jamendoTemMais = resposta.temMais();
        } catch (ServicoExternoException e) {
            indisponivel = true;
        }

        Comparator<Musica> antes = comparador(o, termoMinusculo, locais, doJamendo);
        List<Musica> itens = new ArrayList<>(TAMANHO_PAGINA);
        int i = 0;
        int k = 0;
        while (itens.size() < TAMANHO_PAGINA) {
            boolean temLocal = i < locais.size();
            boolean temJamendo = k < doJamendo.size();
            if (!temLocal && !temJamendo) {
                break;
            }
            // Acabou a fatia do Jamendo mas ele tem mais: parar, senão publicadas passariam na frente
            // de faixas do Jamendo que ainda nem vieram.
            if (!temJamendo && jamendoTemMais) {
                break;
            }
            if (temLocal && (!temJamendo || antes.compare(locais.get(i), doJamendo.get(k).musica()) <= 0)) {
                itens.add(locais.get(i++));
            } else {
                itens.add(doJamendo.get(k++).musica());
            }
        }

        // O offset do Jamendo conta faixas cruas, inclusive as descartadas na importação. Usou todas as
        // aproveitáveis: pula a página crua inteira, senão descartadas no fim (ou a página toda) voltariam sempre.
        int proximoJamendo = k == doJamendo.size() ? offJamendo + cruasDoJamendo
                : k == 0 ? offJamendo : offJamendo + doJamendo.get(k - 1).posicao() + 1;
        boolean temMais = i < locais.size() || k < doJamendo.size() || jamendoTemMais;

        Set<Long> favoritas = resolverFavoritas(usuarioId, itens);
        List<MusicaResumo> resumos = itens.stream().map(m -> mapper.paraResumo(m, marca(favoritas, m))).toList();
        return new BuscaResponse(resumos, offLocal + i, proximoJamendo, temMais, indisponivel);
    }

    /** Termo vazio e sem gênero: as mais tocadas da plataforma, sem chamar o Jamendo. */
    private BuscaResponse maisTocadas(int offLocal, Long usuarioId) {
        // Sem intercalação, cada página consome 20 inteiras: o offset é sempre múltiplo de 20.
        Page<Musica> pagina = reproducoes.maisTocadas(PageRequest.of(offLocal / TAMANHO_PAGINA, TAMANHO_PAGINA));
        List<Musica> itens = pagina.getContent();
        Set<Long> favoritas = resolverFavoritas(usuarioId, itens);
        List<MusicaResumo> resumos = itens.stream().map(m -> mapper.paraResumo(m, marca(favoritas, m))).toList();
        return new BuscaResponse(resumos, offLocal + itens.size(), 0, pagina.hasNext(), false);
    }

    /**
     * Compara uma publicada (a) com uma do Jamendo (b): negativo ou zero põe a publicada antes.
     * Só cabeças de fontes diferentes são comparadas; a ordem dentro de cada fonte vem dela mesma.
     */
    private Comparator<Musica> comparador(OrdemBusca ordem, String termo, List<Musica> locais,
            List<Importada> doJamendo) {
        return switch (ordem) {
            case MAIS_TOCADAS -> {
                Map<Long, Long> tocadas = contagens(locais, doJamendo);
                yield (a, b) -> Long.compare(tocadas.getOrDefault(b.getId(), 0L), tocadas.getOrDefault(a.getId(), 0L));
            }
            case RELEVANCIA -> Comparator.comparingInt(m -> relevancia(m, termo));
            case NOME -> {
                Collator collator = Collator.getInstance(Locale.of("pt", "BR"));
                collator.setStrength(Collator.SECONDARY);
                yield (a, b) -> collator.compare(a.getTitulo(), b.getTitulo());
            }
            case RECENTES -> (a, b) -> data(b).compareTo(data(a));
        };
    }

    /** O mesmo critério da consulta das publicadas (MusicaRepositoryCustomImpl). */
    static int relevancia(Musica m, String termo) {
        String titulo = m.getTitulo() == null ? "" : m.getTitulo().toLowerCase(Locale.ROOT);
        String artista = m.getArtista() == null ? "" : m.getArtista().toLowerCase(Locale.ROOT);
        if (termo.isEmpty()) {
            return 4;
        }
        if (titulo.equals(termo)) {
            return 0;
        }
        if (titulo.startsWith(termo)) {
            return 1;
        }
        if (titulo.contains(termo)) {
            return 2;
        }
        return artista.equals(termo) ? 3 : 4;
    }

    /** Publicada: dia em que foi publicada. Jamendo: data de lançamento; sem data, fica por último. */
    private static LocalDate data(Musica m) {
        if (m.getOrigem() == Origem.PUBLICADA && m.getCriadoEm() != null) {
            return LocalDate.ofInstant(m.getCriadoEm(), ZoneOffset.UTC);
        }
        return m.getLancadaEm() == null ? LocalDate.MIN : m.getLancadaEm();
    }

    private Map<Long, Long> contagens(List<Musica> locais, List<Importada> doJamendo) {
        List<Long> ids = new ArrayList<>();
        locais.forEach(m -> ids.add(m.getId()));
        doJamendo.forEach(j -> ids.add(j.musica().getId()));
        Map<Long, Long> resultado = new HashMap<>();
        if (!ids.isEmpty()) {
            for (Object[] linha : reproducoes.contagens(ids)) {
                resultado.put((Long) linha[0], ((Number) linha[1]).longValue());
            }
        }
        return resultado;
    }

    /** Faixa gravada no banco e a posição dela na página crua do Jamendo. */
    private record Importada(int posicao, Musica musica) {
    }

    /**
     * Com gênero, descarta o que o Jamendo trouxe por outra tag (o filtro "tags" dele também casa humor e
     * instrumento) ou que não é do gênero pedido. A posição crua continua contando, então o offset não se perde.
     */
    private List<Importada> importar(List<FaixaJamendo> faixas, Genero genero) {
        List<Importada> resultado = new ArrayList<>();
        for (int p = 0; p < faixas.size(); p++) {
            FaixaJamendo f = faixas.get(p);
            if (f.idExterno() == null || (genero != null && f.genero() != genero)) {
                continue;
            }
            int posicao = p;
            try {
                resultado.add(new Importada(posicao, catalogo.importar(f)));
            } catch (DataIntegrityViolationException e) {
                // outra busca gravou a mesma faixa entre o select e o insert
                musicas.findByOrigemAndIdExterno(Origem.JAMENDO, f.idExterno()).ifPresentOrElse(
                        m -> resultado.add(new Importada(posicao, m)),
                        () -> log.warn("Faixa {} do Jamendo ignorada: não foi possível gravar ({})",
                                f.idExterno(), e.getMostSpecificCause().getMessage()));
            }
        }
        return resultado;
    }

    private Set<Long> resolverFavoritas(Long usuarioId, List<Musica> itens) {
        if (usuarioId == null) {
            return null;
        }
        List<Long> ids = itens.stream().map(Musica::getId).toList();
        return ids.isEmpty() ? Set.of() : favoritos.idsFavoritas(usuarioId, ids);
    }

    private static Boolean marca(Set<Long> favoritas, Musica m) {
        return favoritas == null ? null : favoritas.contains(m.getId());
    }
}
