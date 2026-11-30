package com.projeto.musica.service;

import com.projeto.musica.dto.PainelMusica;
import com.projeto.musica.dto.PainelResponse;
import com.projeto.musica.dto.ReproducoesDia;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.model.Musica;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.PlaylistItemRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class PainelService {

    private static final int DIAS = 30;

    private final MusicaRepository musicas;
    private final ReproducaoRepository reproducoes;
    private final FavoritoRepository favoritos;
    private final PlaylistItemRepository itens;
    private final Clock relogio;

    @Transactional(readOnly = true)
    public PainelResponse painel(Long usuarioId) {
        List<Musica> minhas = musicas.publicadasPor(usuarioId);
        List<Long> todasIds = minhas.stream().map(Musica::getId).toList();
        List<Long> incluidasIds = minhas.stream().filter(Musica::isNoPainel).map(Musica::getId).toList();

        // [reproduções, completas] e demais contagens por música (COUNT ... GROUP BY, sem carregar entidades)
        Map<Long, long[]> repro = new HashMap<>();
        Map<Long, Long> favs = new HashMap<>();
        Map<Long, Long> plays = new HashMap<>();
        if (!todasIds.isEmpty()) {
            for (Object[] l : reproducoes.contagensPainel(todasIds, usuarioId)) {
                repro.put((Long) l[0], new long[]{((Number) l[1]).longValue(), ((Number) l[2]).longValue()});
            }
            for (Object[] l : favoritos.contagensPorMusica(todasIds)) {
                favs.put((Long) l[0], ((Number) l[1]).longValue());
            }
            for (Object[] l : itens.contagensPorMusica(todasIds)) {
                plays.put((Long) l[0], ((Number) l[1]).longValue());
            }
        }

        long totalRepro = 0;
        long totalSegundos = 0;
        long totalFavs = 0;
        List<PainelMusica> linhas = new ArrayList<>();
        for (Musica m : minhas) {
            long[] r = repro.getOrDefault(m.getId(), new long[]{0, 0});
            long segundos = r[1] * (m.getDuracaoSegundos() == null ? 0 : m.getDuracaoSegundos());
            long f = favs.getOrDefault(m.getId(), 0L);
            linhas.add(new PainelMusica(m.getId(), m.getTitulo(), m.isNoPainel(), r[0], segundos / 60, f,
                    plays.getOrDefault(m.getId(), 0L), m.getCriadoEm()));
            if (m.isNoPainel()) {
                totalRepro += r[0];
                totalSegundos += segundos;
                totalFavs += f;
            }
        }
        long totalPlaylists = incluidasIds.isEmpty() ? 0 : itens.playlistsDistintas(incluidasIds);

        return new PainelResponse(totalRepro, totalSegundos / 60, totalFavs, totalPlaylists,
                porDia(incluidasIds, usuarioId), linhas);
    }

    private List<ReproducoesDia> porDia(List<Long> musicaIds, Long usuarioId) {
        LocalDate hoje = LocalDate.now(relogio);
        LocalDate inicio = hoje.minusDays(DIAS - 1L);
        Map<LocalDate, Long> contagem = new HashMap<>();
        if (!musicaIds.isEmpty()) {
            Instant desde = inicio.atStartOfDay(relogio.getZone()).toInstant();
            for (Instant t : reproducoes.instantesDesde(musicaIds, desde, usuarioId)) {
                contagem.merge(t.atZone(relogio.getZone()).toLocalDate(), 1L, Long::sum);
            }
        }
        List<ReproducoesDia> dias = new ArrayList<>(DIAS);
        for (int i = 0; i < DIAS; i++) {
            LocalDate d = inicio.plusDays(i);
            dias.add(new ReproducoesDia(d, contagem.getOrDefault(d, 0L)));
        }
        return dias;
    }

    @Transactional
    public void definirNoPainel(Long usuarioId, Long musicaId, boolean noPainel) {
        Musica m = musicas.findByIdAndPublicadorId(musicaId, usuarioId)
                .orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
        m.setNoPainel(noPainel);
    }
}
