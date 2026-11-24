package com.projeto.musica.service;

import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.MusicaRepository;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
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
        // Só sobrescreve o que o Jamendo de fato mandou: uma resposta sem musicinfo não apaga o que já se sabia.
        if (!f.info().etiquetas().isEmpty()) {
            m.setEtiquetas(juntarEtiquetas(f.info().etiquetas()));
        }
        if (f.info().andamento() != null) {
            m.setAndamento(f.info().andamento());
        }
        if (f.info().voz() != null) {
            m.setVoz(f.info().voz());
        }
        return musicas.save(m);
    }

    /** Etiquetas distintas, em minúsculas, separadas por vírgula, até caber na coluna (500). */
    static String juntarEtiquetas(List<String> etiquetas) {
        StringBuilder sb = new StringBuilder();
        Set<String> vistas = new LinkedHashSet<>();
        for (String e : etiquetas) {
            String limpa = e == null ? "" : e.trim().toLowerCase(Locale.ROOT).replace(",", " ");
            if (limpa.isEmpty() || !vistas.add(limpa)) {
                continue;
            }
            if (sb.length() + limpa.length() + 1 > 500) {
                break;
            }
            if (!sb.isEmpty()) {
                sb.append(',');
            }
            sb.append(limpa);
        }
        return sb.isEmpty() ? null : sb.toString();
    }

    private static String limitar(String texto, String padrao) {
        if (texto == null || texto.isBlank()) {
            return padrao;
        }
        String limpo = texto.trim();
        return limpo.length() > MAX_TEXTO ? limpo.substring(0, MAX_TEXTO) : limpo;
    }
}
