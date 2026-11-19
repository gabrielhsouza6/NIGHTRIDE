package com.projeto.musica.service;

import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.MusicaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class MidiaService {

    private final MusicaRepository musicas;
    private final ArmazenamentoService armazenamento;
    private final JamendoClient jamendo;

    public Midia audio(Long id, String range) {
        Musica m = buscar(id);
        if (m.getOrigem() == Origem.JAMENDO) {
            if (m.getAudioUrl() == null) {
                throw new NaoEncontradoException("Esta música não tem áudio.");
            }
            return new Midia.Externa(jamendo.abrir(m.getAudioUrl(), range));
        }
        if (m.getAudioPath() == null) {
            throw new NaoEncontradoException("Esta música não tem áudio.");
        }
        return local(m.getAudioPath());
    }

    public Midia capa(Long id) {
        Musica m = buscar(id);
        if (m.getOrigem() == Origem.JAMENDO) {
            if (m.getCapaUrl() == null) {
                throw new NaoEncontradoException("Esta música não tem capa.");
            }
            return new Midia.Externa(jamendo.abrir(m.getCapaUrl(), null));
        }
        if (m.getCapaPath() == null) {
            throw new NaoEncontradoException("Esta música não tem capa.");
        }
        return local(m.getCapaPath());
    }

    private Midia local(String caminho) {
        return new Midia.Local(armazenamento.abrir(caminho), armazenamento.tipoDeConteudo(caminho));
    }

    private Musica buscar(Long id) {
        return musicas.findById(id).orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
    }
}
