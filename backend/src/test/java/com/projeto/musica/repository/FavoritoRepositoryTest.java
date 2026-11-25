package com.projeto.musica.repository;

import static org.junit.jupiter.api.Assertions.assertThrows;

import com.projeto.musica.model.Favorito;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Usuario;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;

@DataJpaTest
class FavoritoRepositoryTest {

    @Autowired
    FavoritoRepository repository;

    @Autowired
    UsuarioRepository usuarios;

    @Autowired
    MusicaRepository musicas;

    private Usuario usuario(String username, String email) {
        Usuario u = new Usuario();
        u.setUsername(username);
        u.setEmail(email);
        u.setSenhaHash("hash");
        u.setNomeExibicao("Nome");
        u.setCriadoEm(Instant.now());
        return usuarios.saveAndFlush(u);
    }

    private Musica publicada(String titulo) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setTitulo(titulo);
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        return musicas.saveAndFlush(m);
    }

    private Favorito favorito(Usuario usuario, Musica musica) {
        Favorito f = new Favorito();
        f.setUsuario(usuario);
        f.setMusica(musica);
        return f;
    }

    @Test
    void favoritoDuplicadoViolaRestricaoUnica() {
        Usuario ana = usuario("ana", "ana@exemplo.com");
        Musica faixa = publicada("Faixa");
        repository.saveAndFlush(favorito(ana, faixa));
        assertThrows(DataIntegrityViolationException.class,
                () -> repository.saveAndFlush(favorito(ana, faixa)));
    }
}
