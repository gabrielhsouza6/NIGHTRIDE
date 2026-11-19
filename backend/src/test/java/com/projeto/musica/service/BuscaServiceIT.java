package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.projeto.musica.dto.BuscaResponse;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.PaginaJamendo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Favorito;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import com.projeto.musica.repository.UsuarioRepository;
import com.projeto.musica.repository.MusicaRepository;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@SpringBootTest
class BuscaServiceIT {

    @Autowired
    BuscaService busca;
    @Autowired
    MusicaRepository repository;
    @Autowired
    FavoritoRepository favoritos;
    @Autowired
    ReproducaoRepository reproducoes;
    @Autowired
    UsuarioRepository usuarios;
    @MockitoBean
    JamendoClient jamendoClient;

    @BeforeEach
    void limpar() {
        favoritos.deleteAll();
        reproducoes.deleteAll();
        repository.deleteAll();
    }

    private static FaixaJamendo faixa(String id, String titulo) {
        return new FaixaJamendo(id, titulo, "Banda", 100, "http://a/" + id, null, false, null, null,
                Genero.OUTRO);
    }

    private Musica publicada(String titulo) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setTitulo(titulo);
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        return repository.save(m);
    }

    @Test
    void importaFaixasEnaoDuplicaNaSegundaBusca() {
        when(jamendoClient.buscar(any(), any(), anyInt()))
                .thenReturn(new PaginaJamendo(List.of(faixa("1", "Um"), faixa("2", "Dois")), true));
        BuscaResponse r = busca.buscar("um", null, 0, 0, null);
        assertEquals(2, r.jamendo().itens().size());
        r.jamendo().itens().forEach(i -> assertNotNull(i.id()));
        assertTrue(r.jamendo().temMais());
        busca.buscar("um", null, 0, 0, null);
        assertEquals(2, repository.count());
    }

    @Test
    void faixaComNomeLongoOuSemArtistaNaoQuebraABusca() {
        FaixaJamendo longa = new FaixaJamendo("10", "T".repeat(200), "Banda", 100, "http://a/10", null, false,
                null, null, Genero.OUTRO);
        FaixaJamendo semArtista = new FaixaJamendo("11", "Sem Artista", null, 100, "http://a/11", null, false,
                null, null, Genero.OUTRO);
        when(jamendoClient.buscar(any(), any(), anyInt()))
                .thenReturn(new PaginaJamendo(List.of(longa, semArtista), false));
        BuscaResponse r = busca.buscar("tt", null, 0, 0, null);
        assertEquals(2, r.jamendo().itens().size());
        assertEquals(120, r.jamendo().itens().get(0).titulo().length());
        assertEquals("Artista desconhecido", r.jamendo().itens().get(1).artista());
    }

    @Test
    void duasSecoesSeparadas() {
        publicada("Maré de Março");
        when(jamendoClient.buscar(any(), any(), anyInt()))
                .thenReturn(new PaginaJamendo(List.of(faixa("7", "Maré Alta")), false));
        BuscaResponse r = busca.buscar("maré", null, 0, 0, null);
        assertEquals(1, r.publicadas().conteudo().size());
        assertEquals("Maré de Março", r.publicadas().conteudo().get(0).titulo());
        assertEquals(1, r.jamendo().itens().size());
        assertEquals("Maré Alta", r.jamendo().itens().get(0).titulo());
        assertEquals(Origem.JAMENDO, r.jamendo().itens().get(0).origem());
    }

    @Test
    void jamendoForaDoArNaoQuebra() {
        publicada("Maré de Março");
        when(jamendoClient.buscar(any(), any(), anyInt())).thenThrow(new ServicoExternoException("x"));
        BuscaResponse r = busca.buscar("maré", null, 0, 0, null);
        assertTrue(r.externoIndisponivel());
        assertTrue(r.jamendo().itens().isEmpty());
        assertEquals(1, r.publicadas().conteudo().size());
    }

    @Test
    void termoDeUmaLetraRecusa() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> busca.buscar("a", null, 0, 0, null));
        assertEquals("Digite pelo menos 2 letras.", e.getMessage());
    }

    @Test
    void termoVazioNaoChamaJamendo() {
        publicada("Qualquer");
        BuscaResponse r = busca.buscar("", null, 0, 0, null);
        verifyNoInteractions(jamendoClient);
        assertFalse(r.externoIndisponivel());
        assertTrue(r.jamendo().itens().isEmpty());
        assertEquals(0, r.jamendo().pagina());
        assertFalse(r.jamendo().temMais());
    }

    @Test
    void faixaJaGravadaPorBuscaConcorrenteDevolveIdExistente() {
        Musica existente = new Musica();
        existente.setOrigem(Origem.JAMENDO);
        existente.setIdExterno("55");
        existente.setTitulo("Antiga");
        existente.setArtista("Banda");
        existente.setGenero(Genero.OUTRO);
        existente = repository.save(existente);
        when(jamendoClient.buscar(any(), any(), anyInt()))
                .thenReturn(new PaginaJamendo(List.of(faixa("55", "Nova")), false));
        BuscaResponse r = busca.buscar("nova", null, 0, 0, null);
        assertEquals(existente.getId(), r.jamendo().itens().get(0).id());
        assertEquals(1, repository.count());
    }

    private Usuario novoUsuario() {
        Usuario u = new Usuario();
        u.setUsername("fav" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Fav");
        return usuarios.save(u);
    }

    @Test
    void favoritaMarcadaNasDuasSecoes() {
        Musica fav = publicada("Maré Um");
        publicada("Maré Dois");
        when(jamendoClient.buscar(any(), any(), anyInt()))
                .thenReturn(new PaginaJamendo(List.of(faixa("7", "Maré Alta"), faixa("8", "Maré Baixa")), false));
        BuscaResponse inicial = busca.buscar("maré", null, 0, 0, null);
        Long idJamendo = inicial.jamendo().itens().get(0).id();
        Musica favJamendo = repository.findById(idJamendo).orElseThrow();
        Usuario u = novoUsuario();
        for (Musica m : List.of(fav, favJamendo)) {
            Favorito f = new Favorito();
            f.setUsuario(u);
            f.setMusica(m);
            favoritos.save(f);
        }

        BuscaResponse r = busca.buscar("maré", null, 0, 0, u.getId());
        r.publicadas().conteudo().forEach(i -> assertEquals(i.id().equals(fav.getId()), i.favorita()));
        r.jamendo().itens().forEach(i -> assertEquals(i.id().equals(idJamendo), i.favorita()));
        assertEquals(2, r.publicadas().conteudo().size());
        assertEquals(2, r.jamendo().itens().size());
    }

    @Test
    void anonimoNaoRecebeFavorita() {
        publicada("Maré Um");
        when(jamendoClient.buscar(any(), any(), anyInt()))
                .thenReturn(new PaginaJamendo(List.of(faixa("7", "Maré Alta")), false));
        BuscaResponse r = busca.buscar("maré", null, 0, 0, null);
        r.publicadas().conteudo().forEach(i -> assertNull(i.favorita()));
        r.jamendo().itens().forEach(i -> assertNull(i.favorita()));
    }
}
