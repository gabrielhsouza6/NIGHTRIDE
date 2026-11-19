package com.projeto.musica.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Reproducao;
import com.projeto.musica.model.Usuario;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;

@DataJpaTest
class BuscaRepositoriesTest {

    @Autowired
    MusicaRepository musicas;
    @Autowired
    ReproducaoRepository reproducoes;
    @Autowired
    UsuarioRepository usuarios;

    private Musica musica(String titulo, String artista, Genero genero, Origem origem) {
        Musica m = new Musica();
        m.setOrigem(origem);
        if (origem == Origem.JAMENDO) {
            m.setIdExterno(titulo);
        }
        m.setTitulo(titulo);
        m.setArtista(artista);
        m.setGenero(genero);
        return musicas.save(m);
    }

    private List<String> titulos(Page<Musica> p) {
        return p.getContent().stream().map(Musica::getTitulo).toList();
    }

    @Test
    void buscarPublicadasPorGeneroSemTermo() {
        musica("A Rock", "X", Genero.ROCK, Origem.PUBLICADA);
        musica("B Pop", "X", Genero.POP, Origem.PUBLICADA);
        musica("C Rock Jamendo", "X", Genero.ROCK, Origem.JAMENDO);
        Page<Musica> r = musicas.buscarPublicadas("", Genero.ROCK, PageRequest.of(0, 20));
        assertEquals(List.of("A Rock"), titulos(r));
    }

    @Test
    void buscarPublicadasPorTermoSemGenero() {
        musica("Maré Alta", "X", Genero.ROCK, Origem.PUBLICADA);
        musica("Outra", "Banda Maré", Genero.POP, Origem.PUBLICADA);
        musica("Sol", "Y", Genero.POP, Origem.PUBLICADA);
        Page<Musica> r = musicas.buscarPublicadas("maré", null, PageRequest.of(0, 20));
        assertEquals(List.of("Maré Alta", "Outra"), titulos(r));
    }

    @Test
    void buscarPublicadasPorTermoEGenero() {
        musica("Maré Alta", "X", Genero.ROCK, Origem.PUBLICADA);
        musica("Maré Baixa", "X", Genero.POP, Origem.PUBLICADA);
        Page<Musica> r = musicas.buscarPublicadas("maré", Genero.POP, PageRequest.of(0, 20));
        assertEquals(List.of("Maré Baixa"), titulos(r));
    }

    @Test
    void maisTocadasOrdenaPorContagem() {
        Usuario u = new Usuario();
        u.setUsername("u");
        u.setEmail("u@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("U");
        u = usuarios.save(u);
        Musica m1 = musica("M1", "X", Genero.POP, Origem.PUBLICADA);
        Musica m2 = musica("M2", "X", Genero.POP, Origem.PUBLICADA);
        Musica m3 = musica("M3", "X", Genero.POP, Origem.JAMENDO);
        musica("Nunca", "X", Genero.POP, Origem.PUBLICADA);
        tocar(u, m1, 1);
        tocar(u, m2, 2);
        tocar(u, m3, 3);

        Page<Musica> p = reproducoes.maisTocadas(PageRequest.of(0, 20));
        assertEquals(List.of("M3", "M2", "M1"), titulos(p));
        assertEquals(3, p.getTotalElements());

        Page<Musica> p2 = reproducoes.maisTocadas(PageRequest.of(0, 2));
        assertEquals(2, p2.getTotalPages());
        assertEquals(List.of("M3", "M2"), titulos(p2));
    }

    private void tocar(Usuario u, Musica m, int vezes) {
        for (int i = 0; i < vezes; i++) {
            Reproducao r = new Reproducao();
            r.setUsuario(u);
            r.setMusica(m);
            reproducoes.save(r);
        }
    }
}
