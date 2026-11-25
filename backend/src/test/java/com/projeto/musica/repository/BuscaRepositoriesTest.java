package com.projeto.musica.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.OrdemBusca;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Playlist;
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
    @Autowired
    PlaylistRepository playlists;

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
        return titulos(p.getContent());
    }

    private List<String> titulos(List<Musica> lista) {
        return lista.stream().map(Musica::getTitulo).toList();
    }

    @Test
    void buscarPublicadasPorGeneroSemTermo() {
        musica("A Rock", "X", Genero.ROCK, Origem.PUBLICADA);
        musica("B Pop", "X", Genero.POP, Origem.PUBLICADA);
        musica("C Rock Jamendo", "X", Genero.ROCK, Origem.JAMENDO);
        List<Musica> r = musicas.buscarPublicadas("", Genero.ROCK, OrdemBusca.NOME, 0, 20);
        assertEquals(List.of("A Rock"), titulos(r));
    }

    @Test
    void buscarPublicadasPorTermoSemGenero() {
        musica("Maré Alta", "X", Genero.ROCK, Origem.PUBLICADA);
        musica("Outra", "Banda Maré", Genero.POP, Origem.PUBLICADA);
        musica("Sol", "Y", Genero.POP, Origem.PUBLICADA);
        List<Musica> r = musicas.buscarPublicadas("maré", null, OrdemBusca.NOME, 0, 20);
        assertEquals(List.of("Maré Alta", "Outra"), titulos(r));
    }

    @Test
    void buscarPublicadasPorTermoEGenero() {
        musica("Maré Alta", "X", Genero.ROCK, Origem.PUBLICADA);
        musica("Maré Baixa", "X", Genero.POP, Origem.PUBLICADA);
        List<Musica> r = musicas.buscarPublicadas("maré", Genero.POP, OrdemBusca.NOME, 0, 20);
        assertEquals(List.of("Maré Baixa"), titulos(r));
    }

    @Test
    void deslocamentoELimiteCortamAListaOrdenada() {
        for (String t : List.of("E", "B", "D", "A", "C")) {
            musica(t, "X", Genero.POP, Origem.PUBLICADA);
        }
        assertEquals(List.of("C", "D"), titulos(musicas.buscarPublicadas("", Genero.POP, OrdemBusca.NOME, 2, 2)));
    }

    @Test
    void relevanciaPoeTituloIgualAntesDeComecaComEDeContem() {
        musica("Amar demais", "X", Genero.POP, Origem.PUBLICADA);
        musica("Mar de dentro", "X", Genero.POP, Origem.PUBLICADA);
        musica("Mar", "X", Genero.POP, Origem.PUBLICADA);
        musica("Outra", "Mar", Genero.POP, Origem.PUBLICADA);
        List<Musica> r = musicas.buscarPublicadas("mar", null, OrdemBusca.RELEVANCIA, 0, 20);
        assertEquals(List.of("Mar", "Mar de dentro", "Amar demais", "Outra"), titulos(r));
    }

    @Test
    void maisTocadasNaBuscaOrdenaPorReproducoesENomeNoEmpate() {
        Usuario u = usuario();
        Musica b = musica("B", "X", Genero.POP, Origem.PUBLICADA);
        musica("A", "X", Genero.POP, Origem.PUBLICADA);
        musica("C", "X", Genero.POP, Origem.PUBLICADA);
        tocar(u, b, 2);
        List<Musica> r = musicas.buscarPublicadas("", Genero.POP, OrdemBusca.MAIS_TOCADAS, 0, 20);
        assertEquals(List.of("B", "A", "C"), titulos(r));
    }

    @Test
    void recentesPoeAPublicacaoMaisNovaPrimeiro() {
        Musica velha = musica("Velha", "X", Genero.POP, Origem.PUBLICADA);
        velha.setCriadoEm(java.time.Instant.parse("2020-01-01T00:00:00Z"));
        musicas.save(velha);
        musica("Nova", "X", Genero.POP, Origem.PUBLICADA);
        List<Musica> r = musicas.buscarPublicadas("", Genero.POP, OrdemBusca.RECENTES, 0, 20);
        assertEquals(List.of("Nova", "Velha"), titulos(r));
    }

    @Test
    void contagensDevolveSoAsTocadas() {
        Usuario u = usuario();
        Musica a = musica("A", "X", Genero.POP, Origem.PUBLICADA);
        Musica b = musica("B", "X", Genero.POP, Origem.PUBLICADA);
        tocar(u, a, 3);
        List<Object[]> r = reproducoes.contagens(List.of(a.getId(), b.getId()));
        assertEquals(1, r.size());
        assertEquals(a.getId(), r.get(0)[0]);
        assertEquals(3L, ((Number) r.get(0)[1]).longValue());
    }

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setUsername("u" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("U");
        return usuarios.save(u);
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

    @Test
    void buscaDePlaylistComPorcentagemCasaLiteralmente() {
        Usuario dono = usuario();
        for (String nome : List.of("50% off", "500 off")) {
            Playlist p = new Playlist();
            p.setNome(nome);
            p.setDono(dono);
            p.setPublica(true);
            playlists.save(p);
        }
        var r = playlists.buscarPublicas("50%", PageRequest.of(0, 20));
        assertEquals(List.of("50% off"), r.getContent().stream().map(x -> x.nome()).toList());
        assertEquals(1, r.getTotalElements());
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
