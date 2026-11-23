package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.projeto.musica.dto.BuscaResponse;
import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.PaginaJamendo;
import com.projeto.musica.model.Favorito;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.OrdemBusca;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Reproducao;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import com.projeto.musica.repository.UsuarioRepository;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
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
        return faixa(id, titulo, null);
    }

    private static FaixaJamendo faixa(String id, String titulo, LocalDate lancada) {
        return faixa(id, titulo, lancada, Genero.POP);
    }

    private static FaixaJamendo faixa(String id, String titulo, LocalDate lancada, Genero genero) {
        return new FaixaJamendo(id, titulo, "Banda", 100, "http://a/" + id, null, false, null, null,
                genero, lancada);
    }

    private Musica publicada(String titulo) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setTitulo(titulo);
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        return repository.save(m);
    }

    private void jamendoDevolve(List<FaixaJamendo> faixas, boolean temMais) {
        when(jamendoClient.buscar(any(), any(), any(), anyInt())).thenReturn(new PaginaJamendo(faixas, temMais));
    }

    private static List<String> titulos(BuscaResponse r) {
        return r.itens().stream().map(MusicaResumo::titulo).toList();
    }

    @Test
    void importaFaixasEnaoDuplicaNaSegundaBusca() {
        jamendoDevolve(List.of(faixa("1", "Um"), faixa("2", "Dois")), true);
        BuscaResponse r = busca.buscar("um", null, OrdemBusca.NOME, 0, 0, null);
        assertEquals(2, r.itens().size());
        r.itens().forEach(i -> assertNotNull(i.id()));
        assertTrue(r.temMais());
        busca.buscar("um", null, OrdemBusca.NOME, 0, 0, null);
        assertEquals(2, repository.count());
    }

    @Test
    void faixaComNomeLongoOuSemArtistaNaoQuebraABusca() {
        FaixaJamendo longa = new FaixaJamendo("10", "T".repeat(200), "Banda", 100, "http://a/10", null, false,
                null, null, Genero.OUTRO, null);
        FaixaJamendo semArtista = new FaixaJamendo("11", "Sem Artista", null, 100, "http://a/11", null, false,
                null, null, Genero.OUTRO, null);
        jamendoDevolve(List.of(longa, semArtista), false);
        BuscaResponse r = busca.buscar("tt", null, OrdemBusca.RELEVANCIA, 0, 0, null);
        assertEquals(2, r.itens().size());
        assertEquals(120, r.itens().get(0).titulo().length());
        assertEquals("Artista desconhecido", r.itens().get(1).artista());
    }

    @Test
    void intercalaPublicadasEJamendoNumaListaSoPorNome() {
        publicada("Maré B");
        publicada("Maré D");
        jamendoDevolve(List.of(faixa("1", "Maré A"), faixa("2", "Maré C"), faixa("3", "Maré E")), false);
        BuscaResponse r = busca.buscar("maré", null, OrdemBusca.NOME, 0, 0, null);
        assertEquals(List.of("Maré A", "Maré B", "Maré C", "Maré D", "Maré E"), titulos(r));
        assertEquals(Origem.JAMENDO, r.itens().get(0).origem());
        assertEquals(Origem.PUBLICADA, r.itens().get(1).origem());
        assertEquals(2, r.proximoLocal());
        assertEquals(3, r.proximoJamendo());
        assertFalse(r.temMais());
    }

    @Test
    void mostrarMaisContinuaDeOndeCadaFonteParouSemRepetirNemPular() {
        IntStream.rangeClosed(1, 15).forEach(i -> publicada("P%02d".formatted(i)));
        List<FaixaJamendo> primeira = new ArrayList<>();
        IntStream.rangeClosed(1, 20).forEach(i -> primeira.add(faixa("j" + i, "J%02d".formatted(i))));
        when(jamendoClient.buscar(any(), any(), any(), eq(0))).thenReturn(new PaginaJamendo(primeira, true));
        when(jamendoClient.buscar(any(), any(), any(), eq(20)))
                .thenReturn(new PaginaJamendo(List.of(faixa("j21", "Q01")), false));

        BuscaResponse p1 = busca.buscar("", Genero.POP, OrdemBusca.NOME, 0, 0, null);
        // "J.." vem antes de "P..": a primeira página é toda do Jamendo e nenhuma publicada foi usada.
        assertEquals(20, p1.itens().size());
        assertTrue(titulos(p1).stream().allMatch(t -> t.startsWith("J")));
        assertEquals(0, p1.proximoLocal());
        assertEquals(20, p1.proximoJamendo());
        assertTrue(p1.temMais());

        BuscaResponse p2 = busca.buscar("", Genero.POP, OrdemBusca.NOME, p1.proximoLocal(), p1.proximoJamendo(), null);
        List<String> esperado = new ArrayList<>();
        IntStream.rangeClosed(1, 15).forEach(i -> esperado.add("P%02d".formatted(i)));
        esperado.add("Q01");
        assertEquals(esperado, titulos(p2));
        assertEquals(15, p2.proximoLocal());
        assertEquals(21, p2.proximoJamendo());
        assertFalse(p2.temMais());
    }

    @Test
    void naoPassaPublicadaNaFrenteDeFaixaDoJamendoQueAindaNaoVeio() {
        publicada("Zebra");
        // Uma faixa só, mas o Jamendo diz que tem mais: a publicada "Zebra" precisa esperar.
        jamendoDevolve(List.of(faixa("1", "Abelha")), true);
        BuscaResponse r = busca.buscar("", Genero.POP, OrdemBusca.NOME, 0, 0, null);
        assertEquals(List.of("Abelha"), titulos(r));
        assertEquals(0, r.proximoLocal());
        assertTrue(r.temMais());
    }

    @Test
    void filtroDeGeneroDescartaFaixaDoJamendoDeOutroGenero() {
        jamendoDevolve(List.of(faixa("1", "Rock A", null, Genero.ROCK), faixa("2", "Pop B", null, Genero.POP),
                faixa("3", "Rock C", null, Genero.ROCK)), false);
        BuscaResponse r = busca.buscar("", Genero.ROCK, OrdemBusca.NOME, 0, 0, null);
        assertEquals(List.of("Rock A", "Rock C"), titulos(r));
        r.itens().forEach(i -> assertEquals(Genero.ROCK, i.genero()));
        assertEquals(3, r.proximoJamendo());
    }

    @Test
    void paginaDoJamendoTodaDescartadaAindaAvancaOOffset() {
        jamendoDevolve(List.of(faixa("1", "Pop A", null, Genero.POP), faixa("2", "Pop B", null, Genero.POP)), true);
        BuscaResponse r = busca.buscar("", Genero.ROCK, OrdemBusca.NOME, 0, 40, null);
        assertTrue(r.itens().isEmpty());
        assertEquals(42, r.proximoJamendo());
        assertTrue(r.temMais());
    }

    @Test
    void faixaDescartadaNaImportacaoContaNoOffsetDoJamendo() {
        FaixaJamendo semId = new FaixaJamendo(null, "Sem id", "Banda", 100, null, null, false, null, null,
                Genero.OUTRO, null);
        jamendoDevolve(List.of(semId, faixa("2", "Dois")), false);
        BuscaResponse r = busca.buscar("do", null, OrdemBusca.NOME, 0, 10, null);
        assertEquals(List.of("Dois"), titulos(r));
        assertEquals(12, r.proximoJamendo());
    }

    @Test
    void maisTocadasPoeQuemTemMaisReproducoesAquiPrimeiroEPublicadaNoEmpate() {
        Usuario u = novoUsuario();
        Musica tocada = publicada("Maré Tocada");
        publicada("Maré Nunca");
        jamendoDevolve(List.of(faixa("1", "Maré Jamendo Tocada"), faixa("2", "Maré Jamendo Nunca")), false);
        BuscaResponse inicial = busca.buscar("maré", null, OrdemBusca.MAIS_TOCADAS, 0, 0, null);
        Musica jamendoTocada = repository.findByOrigemAndIdExterno(Origem.JAMENDO, "1").orElseThrow();
        tocar(u, tocada, 1);
        tocar(u, jamendoTocada, 3);

        BuscaResponse r = busca.buscar("maré", null, OrdemBusca.MAIS_TOCADAS, 0, 0, null);
        assertEquals(List.of("Maré Jamendo Tocada", "Maré Tocada", "Maré Nunca", "Maré Jamendo Nunca"), titulos(r));
        assertEquals(4, inicial.itens().size());
    }

    @Test
    void relevanciaPoeTituloIgualAntesDeQualquerOrigem() {
        publicada("Amar");
        jamendoDevolve(List.of(faixa("1", "Mar")), false);
        BuscaResponse r = busca.buscar("mar", null, OrdemBusca.RELEVANCIA, 0, 0, null);
        assertEquals(List.of("Mar", "Amar"), titulos(r));
    }

    @Test
    void recentesComparaPublicacaoAquiComLancamentoNoJamendo() {
        publicada("Maré Publicada Hoje");
        jamendoDevolve(List.of(faixa("1", "Maré Futura", LocalDate.now().plusYears(1)),
                faixa("2", "Maré Antiga", LocalDate.of(2001, 1, 1)),
                faixa("3", "Maré Sem Data", null)), false);
        BuscaResponse r = busca.buscar("maré", null, OrdemBusca.RECENTES, 0, 0, null);
        assertEquals(List.of("Maré Futura", "Maré Publicada Hoje", "Maré Antiga", "Maré Sem Data"), titulos(r));
    }

    @Test
    void jamendoForaDoArDevolveSoPublicadasEMantemOOffsetDele() {
        publicada("Maré de Março");
        when(jamendoClient.buscar(any(), any(), any(), anyInt())).thenThrow(new ServicoExternoException("x"));
        BuscaResponse r = busca.buscar("maré", null, null, 0, 40, null);
        assertTrue(r.externoIndisponivel());
        assertEquals(List.of("Maré de Março"), titulos(r));
        assertEquals(40, r.proximoJamendo());
        assertFalse(r.temMais());
    }

    @Test
    void termoDeUmaLetraRecusa() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> busca.buscar("a", null, OrdemBusca.MAIS_TOCADAS, 0, 0, null));
        assertEquals("Digite pelo menos 2 letras.", e.getMessage());
    }

    @Test
    void termoVazioNaoChamaJamendoEMostraAsMaisTocadas() {
        Usuario u = novoUsuario();
        Musica m = publicada("Qualquer");
        tocar(u, m, 1);
        BuscaResponse r = busca.buscar("", null, OrdemBusca.NOME, 0, 0, null);
        verifyNoInteractions(jamendoClient);
        assertFalse(r.externoIndisponivel());
        assertEquals(List.of("Qualquer"), titulos(r));
        assertEquals(1, r.proximoLocal());
        assertFalse(r.temMais());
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
        jamendoDevolve(List.of(faixa("55", "Nova")), false);
        BuscaResponse r = busca.buscar("nova", null, OrdemBusca.NOME, 0, 0, null);
        assertEquals(existente.getId(), r.itens().get(0).id());
        assertEquals(1, repository.count());
    }

    @Test
    void favoritaMarcadaNasDuasOrigens() {
        Musica fav = publicada("Maré Um");
        publicada("Maré Dois");
        jamendoDevolve(List.of(faixa("7", "Maré Alta"), faixa("8", "Maré Baixa")), false);
        busca.buscar("maré", null, OrdemBusca.NOME, 0, 0, null);
        Musica favJamendo = repository.findByOrigemAndIdExterno(Origem.JAMENDO, "7").orElseThrow();
        Usuario u = novoUsuario();
        for (Musica m : List.of(fav, favJamendo)) {
            Favorito f = new Favorito();
            f.setUsuario(u);
            f.setMusica(m);
            favoritos.save(f);
        }

        BuscaResponse r = busca.buscar("maré", null, OrdemBusca.NOME, 0, 0, u.getId());
        assertEquals(4, r.itens().size());
        r.itens().forEach(i -> assertEquals(i.id().equals(fav.getId()) || i.id().equals(favJamendo.getId()),
                i.favorita()));
    }

    @Test
    void anonimoNaoRecebeFavorita() {
        publicada("Maré Um");
        jamendoDevolve(List.of(faixa("7", "Maré Alta")), false);
        BuscaResponse r = busca.buscar("maré", null, OrdemBusca.NOME, 0, 0, null);
        r.itens().forEach(i -> assertNull(i.favorita()));
    }

    private Usuario novoUsuario() {
        Usuario u = new Usuario();
        u.setUsername("fav" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Fav");
        return usuarios.save(u);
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
