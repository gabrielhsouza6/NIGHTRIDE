package com.projeto.musica.service;

import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.RecomendacaoResponse;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import com.projeto.musica.service.Recomendador.Candidata;
import com.projeto.musica.service.Recomendador.Escolhida;
import com.projeto.musica.service.Recomendador.Perfil;
import com.projeto.musica.service.Recomendador.Traco;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

/**
 * Recomendação para continuar a fila quando ela acaba (o cálculo fica no {@link Recomendador}).
 * Junta as sementes (as músicas recém-tocadas), o histórico do ouvinte, as candidatas do acervo (mesmos gêneros e
 * artistas, coescuta de outros ouvintes, mais tocadas) e, se o acervo tiver pouco, faixas parecidas do Jamendo.
 * Nenhuma transação fica aberta durante a chamada ao Jamendo.
 */
@Service
@RequiredArgsConstructor
public class RecomendacaoService {

    /** Sementes consideradas: as últimas 10 da fila. */
    private static final int MAX_SEMENTES = 10;
    private static final int TAMANHO_HISTORICO = 50;
    private static final int MAX_CANDIDATAS_LOCAIS = 400;
    private static final int MAX_QUANTIDADE = 10;
    /** Tocada nos últimos 2 dias não volta logo. */
    private static final Duration RECENTE = Duration.ofDays(2);
    /** Com menos candidatas que isto (por música pedida), completa com mais tocadas e faixas parecidas do Jamendo. */
    private static final int CANDIDATAS_POR_VAGA = 2;
    private static final int FAIXAS_DO_JAMENDO = 30;
    /** Id que nenhuma música tem: "not in" não aceita lista vazia. */
    private static final long NENHUM = -1L;

    private final MusicaRepository musicas;
    private final ReproducaoRepository reproducoes;
    private final FavoritoRepository favoritos;
    private final JamendoClient jamendo;
    private final CatalogoService catalogo;
    private final MusicaMapper mapper;

    /**
     * @param sementes músicas tocadas na fila, em ordem (a mais recente por último)
     * @param naFila todas as músicas que já estão na fila (não voltam)
     */
    public RecomendacaoResponse continuar(Long usuarioId, List<Long> sementes, List<Long> naFila, int quantidade) {
        int vagas = Math.max(1, Math.min(MAX_QUANTIDADE, quantidade));
        List<Long> ultimas = sementes.subList(Math.max(0, sementes.size() - MAX_SEMENTES), sementes.size());

        Map<Long, Musica> porId = new HashMap<>();
        musicas.findAllById(ultimas).forEach(m -> porId.put(m.getId(), m));
        List<Traco> tracosSementes = ultimas.stream().map(porId::get).filter(Objects::nonNull).map(Traco::de).toList();
        List<Traco> historico = reproducoes.historico(usuarioId, PageRequest.of(0, TAMANHO_HISTORICO)).getContent()
                .stream().map(Traco::de).toList();
        Perfil perfil = Recomendador.perfil(tracosSementes, historico);

        Set<Long> excluir = new HashSet<>(sementes);
        excluir.addAll(naFila);
        excluir.addAll(reproducoes.tocadasDesde(usuarioId, Instant.now().minus(RECENTE)));
        excluir.addAll(musicas.idsPublicadasPor(usuarioId));
        excluir.add(NENHUM);

        Map<Long, Musica> candidatas = new LinkedHashMap<>();
        if (!perfil.vazio) {
            List<Genero> generos = principais(perfil.generos, 3);
            List<String> artistas = principais(perfil.artistas, 5);
            musicas.candidatasDoPerfil(generos.isEmpty() ? List.of(Genero.OUTRO) : generos,
                            artistas.isEmpty() ? List.of("") : artistas, excluir,
                            PageRequest.of(0, MAX_CANDIDATAS_LOCAIS))
                    .forEach(m -> candidatas.put(m.getId(), m));
        }

        Map<Long, Double> coescuta = new HashMap<>();
        if (!ultimas.isEmpty()) {
            for (Object[] par : reproducoes.coescuta(ultimas, usuarioId)) {
                coescuta.put((Long) par[0], ((Number) par[1]).doubleValue());
            }
            List<Long> novas = coescuta.keySet().stream().filter(id -> !excluir.contains(id) && !candidatas.containsKey(id))
                    .toList();
            musicas.findAllById(novas).forEach(m -> candidatas.put(m.getId(), m));
        }

        // Pouca coisa parecida (ou ouvinte sem histórico): completa com as mais tocadas da plataforma.
        if (candidatas.size() < vagas * CANDIDATAS_POR_VAGA) {
            reproducoes.maisTocadas(PageRequest.of(0, 50)).getContent().stream()
                    .filter(m -> !excluir.contains(m.getId()))
                    .forEach(m -> candidatas.putIfAbsent(m.getId(), m));
        }

        boolean externoIndisponivel = false;
        if (candidatas.size() < vagas * CANDIDATAS_POR_VAGA) {
            try {
                List<FaixaJamendo> faixas = jamendo.semelhantes(principais(perfil.etiquetas, 5),
                        principal(perfil.generos), FAIXAS_DO_JAMENDO);
                for (FaixaJamendo f : faixas) {
                    if (f.idExterno() == null) {
                        continue;
                    }
                    Musica m = catalogo.importar(f);
                    if (!excluir.contains(m.getId())) {
                        candidatas.putIfAbsent(m.getId(), m);
                    }
                }
            } catch (ServicoExternoException e) {
                externoIndisponivel = true;
            }
        }

        List<Escolhida> escolhidas = Recomendador.escolher(perfil, paraCandidatas(candidatas.values(), coescuta), vagas);
        List<Long> ids = escolhidas.stream().map(Escolhida::id).toList();
        Set<Long> favoritas = ids.isEmpty() ? Set.of() : favoritos.idsFavoritas(usuarioId, ids);
        List<MusicaResumo> resultado = ids.stream()
                .map(id -> mapper.paraResumo(candidatas.get(id), favoritas.contains(id)))
                .toList();
        return new RecomendacaoResponse(resultado, externoIndisponivel);
    }

    /** Coescuta e popularidade levadas a 0..1 (popularidade em escala logarítmica: 1 000 não vale 1 000 × 1). */
    private List<Candidata> paraCandidatas(Collection<Musica> lista, Map<Long, Double> coescuta) {
        if (lista.isEmpty()) {
            return List.of();
        }
        Map<Long, Long> tocadas = new HashMap<>();
        for (Object[] par : reproducoes.contagens(lista.stream().map(Musica::getId).toList())) {
            tocadas.put((Long) par[0], ((Number) par[1]).longValue());
        }
        double maiorCoescuta = coescuta.values().stream().mapToDouble(Double::doubleValue).max().orElse(0);
        double maiorPopularidade = Math.log1p(tocadas.values().stream().mapToLong(Long::longValue).max().orElse(0));
        List<Candidata> resultado = new ArrayList<>();
        for (Musica m : lista) {
            double co = maiorCoescuta > 0 ? coescuta.getOrDefault(m.getId(), 0.0) / maiorCoescuta : 0;
            double pop = maiorPopularidade > 0 ? Math.log1p(tocadas.getOrDefault(m.getId(), 0L)) / maiorPopularidade : 0;
            resultado.add(new Candidata(Traco.de(m), co, pop));
        }
        return resultado;
    }

    private static <K> List<K> principais(Map<K, Double> pesos, int quantos) {
        return pesos.entrySet().stream()
                .filter(e -> e.getValue() > 0 && e.getKey() != null && !"".equals(e.getKey()))
                .sorted(Map.Entry.<K, Double>comparingByValue().reversed())
                .limit(quantos)
                .map(Map.Entry::getKey)
                .toList();
    }

    private static Genero principal(Map<Genero, Double> generos) {
        return principais(generos, 3).stream().filter(g -> g != Genero.OUTRO).findFirst().orElse(null);
    }
}
