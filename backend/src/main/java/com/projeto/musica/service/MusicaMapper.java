package com.projeto.musica.service;

import com.projeto.musica.dto.MusicaDetalhe;
import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.PublicadorResumo;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Usuario;
import org.springframework.stereotype.Component;

@Component
public class MusicaMapper {

    public MusicaResumo paraResumo(Musica m, Boolean favorita) {
        boolean temCapa = m.getCapaPath() != null || m.getCapaUrl() != null;
        return new MusicaResumo(m.getId(), m.getTitulo(), m.getArtista(), m.getGenero(),
                m.getDuracaoSegundos(), temCapa ? "/api/musicas/" + m.getId() + "/capa" : null,
                m.getOrigem(), favorita);
    }

    /** Lê o publicador (lazy): chamar dentro de uma transação. */
    public MusicaDetalhe paraDetalhe(Musica m, Long usuarioId, Boolean favorita) {
        boolean temCapa = m.getCapaPath() != null || m.getCapaUrl() != null;
        Usuario pub = m.getPublicador();
        PublicadorResumo publicador = pub == null ? null
                : new PublicadorResumo(pub.getUsername(), pub.getNomeExibicao());
        boolean souPublicador = usuarioId != null && pub != null && usuarioId.equals(pub.getId());
        Boolean temLetra = m.getLetra() != null ? Boolean.TRUE : (m.isLetraBuscada() ? Boolean.FALSE : null);
        return new MusicaDetalhe(m.getId(), m.getTitulo(), m.getArtista(), m.getGenero(),
                m.getDuracaoSegundos(), temCapa ? "/api/musicas/" + m.getId() + "/capa" : null,
                m.getOrigem(), favorita, publicador, m.getLicencaUrl(), LicencaCc.nome(m.getLicencaUrl()),
                m.isPermiteDownload(), m.isPermiteDownload() || souPublicador, temCapa,
                m.getVideoPath() != null, temLetra, souPublicador);
    }
}
