package com.projeto.musica.service;

import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.MusicaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CatalogoService {

    private static final int MAX_TEXTO = 120;

    private final MusicaRepository musicas;

    /** Grava ou atualiza a faixa do Jamendo por (JAMENDO, idExterno). Nunca apaga. */
    @Transactional
    public Musica importar(FaixaJamendo f) {
        Musica m = musicas.findByOrigemAndIdExterno(Origem.JAMENDO, f.idExterno()).orElseGet(() -> {
            Musica nova = new Musica();
            nova.setOrigem(Origem.JAMENDO);
            nova.setIdExterno(f.idExterno());
            return nova;
        });
        m.setTitulo(limitar(f.titulo(), "Sem título"));
        m.setArtista(limitar(f.artista(), "Artista desconhecido"));
        m.setDuracaoSegundos(f.duracaoSegundos());
        m.setAudioUrl(f.audioUrl());
        m.setDownloadUrl(f.downloadUrl());
        m.setPermiteDownload(f.downloadPermitido());
        m.setCapaUrl(f.capaUrl());
        m.setLicencaUrl(f.licencaUrl());
        m.setGenero(f.genero() == null ? Genero.OUTRO : f.genero());
        m.setLancadaEm(f.lancadaEm());
        return musicas.save(m);
    }

    private static String limitar(String texto, String padrao) {
        if (texto == null || texto.isBlank()) {
            return padrao;
        }
        String limpo = texto.trim();
        return limpo.length() > MAX_TEXTO ? limpo.substring(0, MAX_TEXTO) : limpo;
    }
}
