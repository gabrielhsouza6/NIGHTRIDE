package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.projeto.musica.config.AppProperties;
import com.projeto.musica.model.Favorito;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.LetraOrigem;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Playlist;
import com.projeto.musica.model.PlaylistItem;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.PlaylistItemRepository;
import com.projeto.musica.repository.PlaylistRepository;
import com.projeto.musica.repository.UsuarioRepository;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class PublicacaoServiceIT {

    @Autowired
    MockMvc mvc;
    @Autowired
    MusicaRepository musicas;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    PlaylistRepository playlists;
    @Autowired
    PlaylistItemRepository itens;
    @Autowired
    FavoritoRepository favoritos;
    @Autowired
    TokenService tokens;
    @Autowired
    AppProperties props;

    private Usuario usuario(String nome) {
        Usuario u = new Usuario();
        u.setUsername("pub" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao(nome);
        return usuarios.save(u);
    }

    private String auth(Usuario u) {
        return "Bearer " + tokens.gerar(u).token();
    }

    private static MockMultipartFile dados(String json) {
        return new MockMultipartFile("dados", "", "application/json", json.getBytes(StandardCharsets.UTF_8));
    }

    private static String json(String extra) {
        return "{\"titulo\":\"Minha faixa\",\"genero\":\"ROCK\",\"duracaoSegundos\":120" + extra + "}";
    }

    private static MockMultipartFile mp3() {
        return new MockMultipartFile("audio", "a.mp3", "audio/mpeg", new byte[64]);
    }

    private static MockMultipartFile png() {
        return new MockMultipartFile("capa", "c.png", "image/png", new byte[32]);
    }

    private MockMultipartHttpServletRequestBuilder put(long id) {
        return multipart(HttpMethod.PUT, "/api/musicas/{id}", id);
    }

    private Path arquivo(String relativo) {
        return Path.of(props.storage().dir()).toAbsolutePath().normalize().resolve(relativo);
    }

    private Musica publicar(Usuario u, String extra, boolean comCapa) throws Exception {
        MockMultipartHttpServletRequestBuilder req = multipart("/api/musicas")
                .file(dados(json(extra))).file(mp3()).header("Authorization", auth(u));
        if (comCapa) {
            req.file(png());
        }
        MvcResult r = mvc.perform(req).andExpect(status().isCreated()).andReturn();
        Number id = com.jayway.jsonpath.JsonPath.read(r.getResponse().getContentAsString(), "$.id");
        return musicas.findById(id.longValue()).orElseThrow();
    }

    @Test
    void publicaComMp3EUsaNomeDeExibicaoComoArtista() throws Exception {
        Usuario u = usuario("Ana Souza");
        mvc.perform(multipart("/api/musicas").file(dados(json(""))).file(mp3())
                        .header("Authorization", auth(u)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.origem").value("PUBLICADA"))
                .andExpect(jsonPath("$.artista").value("Ana Souza"))
                .andExpect(jsonPath("$.souPublicador").value(true))
                .andExpect(jsonPath("$.podeBaixar").value(true));
        Musica m = musicas.findAll().stream()
                .filter(x -> x.getPublicador() != null && x.getPublicador().getId().equals(u.getId()))
                .findFirst().orElseThrow();
        assertTrue(Files.exists(arquivo(m.getAudioPath())));
        assertFalse(m.isLetraBuscada());
        assertNull(m.getLetraOrigem());
    }

    @Test
    void letraInformadaGravaOrigemPublicador() throws Exception {
        Musica m = publicar(usuario("A"), ",\"letra\":\"la la\"", false);
        assertEquals("la la", m.getLetra());
        assertEquals("PUBLICADOR", m.getLetraOrigem().name());
        assertTrue(m.isLetraBuscada());
    }

    @Test
    void semParteAudioDa400() throws Exception {
        Usuario u = usuario("A");
        mvc.perform(multipart("/api/musicas").file(dados(json(""))).header("Authorization", auth(u)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void audioTxtDa400ComCampoAudio() throws Exception {
        Usuario u = usuario("A");
        MockMultipartFile txt = new MockMultipartFile("audio", "a.txt", "text/plain", new byte[10]);
        mvc.perform(multipart("/api/musicas").file(dados(json(""))).file(txt).header("Authorization", auth(u)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.audio").exists());
    }

    @Test
    void duracaoZeroDa400() throws Exception {
        Usuario u = usuario("A");
        String ruim = "{\"titulo\":\"X\",\"genero\":\"ROCK\",\"duracaoSegundos\":0}";
        mvc.perform(multipart("/api/musicas").file(dados(ruim)).file(mp3()).header("Authorization", auth(u)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.duracaoSegundos").exists());
    }

    @Test
    void semTokenDa401() throws Exception {
        mvc.perform(multipart("/api/musicas").file(dados(json(""))).file(mp3()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void outroUsuarioNaoEditaEJamendoNaoEdita() throws Exception {
        Usuario dono = usuario("Dono");
        Usuario outro = usuario("Outro");
        Musica m = publicar(dono, "", false);
        mvc.perform(put(m.getId()).file(dados(json(""))).header("Authorization", auth(outro)))
                .andExpect(status().isForbidden());

        Musica j = new Musica();
        j.setOrigem(Origem.JAMENDO);
        j.setIdExterno("j-" + System.nanoTime());
        j.setTitulo("J");
        j.setArtista("J");
        j.setGenero(Genero.POP);
        j.setPublicador(dono);
        musicas.save(j);
        mvc.perform(put(j.getId()).file(dados(json(""))).header("Authorization", auth(dono)))
                .andExpect(status().isForbidden());
    }

    @Test
    void editarComLetraVaziaLimpaLetra() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, ",\"letra\":\"la la\"", false);
        mvc.perform(put(m.getId()).file(dados(json(",\"letra\":\"\""))).header("Authorization", auth(u)))
                .andExpect(status().isOk());
        Musica depois = musicas.findById(m.getId()).orElseThrow();
        assertNull(depois.getLetra());
        assertNull(depois.getLetraOrigem());
        assertFalse(depois.isLetraBuscada());
    }

    @Test
    void editarSemMudarLetraMantemOrigem() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, ",\"letra\":\"la la\"", false);
        m.setLetraOrigem(LetraOrigem.LRCLIB);
        m.setLetraSincronizada("[00:01.00] la la");
        musicas.saveAndFlush(m);
        mvc.perform(put(m.getId()).file(dados(json(",\"letra\":\"la la\""))).header("Authorization", auth(u)))
                .andExpect(status().isOk());
        Musica depois = musicas.findById(m.getId()).orElseThrow();
        assertEquals("la la", depois.getLetra());
        assertEquals(LetraOrigem.LRCLIB, depois.getLetraOrigem());
        assertEquals("[00:01.00] la la", depois.getLetraSincronizada());
        assertTrue(depois.isLetraBuscada());
    }

    private static final String TEMPOS = "[00:01.00] <00:01.00>la <00:01.50>la";

    @Test
    void publicarComTemposGravaASincronizada() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, ",\"letra\":\"la la\",\"letraSincronizada\":\"" + TEMPOS + "\"", false);
        assertEquals("PUBLICADOR", m.getLetraOrigem().name());
        mvc.perform(get("/api/musicas/{id}/letra", m.getId()).header("Authorization", auth(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sincronizada").value(TEMPOS));
    }

    @Test
    void publicarComTemposQueNaoConferemDa400NoCampoLetra() throws Exception {
        Usuario u = usuario("A");
        String extra = ",\"letra\":\"la la la\",\"letraSincronizada\":\"" + TEMPOS + "\"";
        mvc.perform(multipart("/api/musicas").file(dados(json(extra))).file(mp3())
                        .header("Authorization", auth(u)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.letra").value("Os tempos da letra não conferem com o texto."));
    }

    @Test
    void editarSoOTituloMantemOsTempos() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, ",\"letra\":\"la la\",\"letraSincronizada\":\"" + TEMPOS + "\"", false);
        mvc.perform(put(m.getId()).file(dados(json(",\"letra\":\"la la\"").replace("Minha faixa", "Outro nome")))
                        .header("Authorization", auth(u)))
                .andExpect(status().isOk());
        assertEquals(TEMPOS, musicas.findById(m.getId()).orElseThrow().getLetraSincronizada());
    }

    @Test
    void editarComTemposQueNaoConferemDa400() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, ",\"letra\":\"la la\",\"letraSincronizada\":\"" + TEMPOS + "\"", false);
        mvc.perform(put(m.getId()).file(dados(json(",\"letra\":\"la la la\",\"letraSincronizada\":\"" + TEMPOS + "\"")))
                        .header("Authorization", auth(u)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.letra").value("Os tempos da letra não conferem com o texto."));
        assertEquals(TEMPOS, musicas.findById(m.getId()).orElseThrow().getLetraSincronizada());
    }

    @Test
    void editarOTextoSemTemposApagaOsTempos() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, ",\"letra\":\"la la\",\"letraSincronizada\":\"" + TEMPOS + "\"", false);
        mvc.perform(put(m.getId()).file(dados(json(",\"letra\":\"la la la\""))).header("Authorization", auth(u)))
                .andExpect(status().isOk());
        assertNull(musicas.findById(m.getId()).orElseThrow().getLetraSincronizada());
    }

    @Test
    void editarSubstituiAudioEApagaOAntigo() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, "", false);
        String antigo = m.getAudioPath();
        MockMultipartFile novo = new MockMultipartFile("audio", "b.mp3", "audio/mpeg", new byte[8]);
        mvc.perform(put(m.getId()).file(dados(json(""))).file(novo)
                        .header("Authorization", auth(u)))
                .andExpect(status().isOk());
        Musica depois = musicas.findById(m.getId()).orElseThrow();
        assertFalse(antigo.equals(depois.getAudioPath()));
        assertFalse(Files.exists(arquivo(antigo)));
        assertTrue(Files.exists(arquivo(depois.getAudioPath())));
    }

    @Test
    void removerCapaApagaArquivoEGetCapaDa404() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, "", true);
        String capa = m.getCapaPath();
        assertTrue(Files.exists(arquivo(capa)));
        mvc.perform(put(m.getId()).file(dados(json(",\"removerCapa\":true"))).header("Authorization", auth(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.capaUrl").doesNotExist());
        assertFalse(Files.exists(arquivo(capa)));
        mvc.perform(get("/api/musicas/" + m.getId() + "/capa")).andExpect(status().isNotFound());
    }

    @Test
    void apagarTiraDePlaylistEFavoritosEApagaArquivos() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, "", true);
        String audio = m.getAudioPath();
        String capa = m.getCapaPath();

        Playlist p = new Playlist();
        p.setNome("Lista");
        p.setDono(u);
        p = playlists.save(p);
        PlaylistItem item = new PlaylistItem();
        item.setPlaylist(p);
        item.setMusica(m);
        item.setPosicao(0);
        itens.save(item);
        Favorito f = new Favorito();
        f.setUsuario(u);
        f.setMusica(m);
        favoritos.save(f);

        mvc.perform(delete("/api/musicas/" + m.getId()).header("Authorization", auth(u)))
                .andExpect(status().isNoContent());

        assertFalse(musicas.existsById(m.getId()));
        assertTrue(itens.findAll().stream().noneMatch(i -> i.getId().equals(item.getId())));
        assertFalse(favoritos.existsById(f.getId()));
        assertFalse(Files.exists(arquivo(audio)));
        assertFalse(Files.exists(arquivo(capa)));
    }

    @Test
    void apagarMusicaDoMeioEAdicionarNaoRepetePosicao() throws Exception {
        Usuario u = usuario("A");
        Musica a = publicar(u, "", false);
        Musica b = publicar(u, "", false);
        Musica c = publicar(u, "", false);
        Musica d = publicar(u, "", false);
        Playlist p = new Playlist();
        p.setNome("Lista");
        p.setDono(u);
        p = playlists.save(p);
        int pos = 0;
        for (Musica m : new Musica[] {a, b, c}) {
            PlaylistItem item = new PlaylistItem();
            item.setPlaylist(p);
            item.setMusica(m);
            item.setPosicao(pos++);
            itens.save(item);
        }
        mvc.perform(delete("/api/musicas/" + b.getId()).header("Authorization", auth(u)))
                .andExpect(status().isNoContent());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/api/playlists/" + p.getId() + "/musicas").header("Authorization", auth(u))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"musicaId\":" + d.getId() + "}"))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/playlists/" + p.getId()).header("Authorization", auth(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itens.length()").value(3))
                .andExpect(jsonPath("$.itens[0].posicao").value(0))
                .andExpect(jsonPath("$.itens[1].posicao").value(1))
                .andExpect(jsonPath("$.itens[2].posicao").value(2))
                .andExpect(jsonPath("$.itens[0].musica.id").value(a.getId()))
                .andExpect(jsonPath("$.itens[1].musica.id").value(c.getId()))
                .andExpect(jsonPath("$.itens[2].musica.id").value(d.getId()));
    }

    @Test
    void apagarDeOutroUsuarioDa403() throws Exception {
        Musica m = publicar(usuario("A"), "", false);
        mvc.perform(delete("/api/musicas/" + m.getId()).header("Authorization", auth(usuario("B"))))
                .andExpect(status().isForbidden());
        assertTrue(musicas.existsById(m.getId()));
    }

    private long contarArquivos() throws Exception {
        long total = 0;
        for (String pasta : new String[] {"audio", "capas"}) {
            Path p = arquivo(pasta);
            if (Files.isDirectory(p)) {
                try (var s = Files.list(p)) {
                    total += s.count();
                }
            }
        }
        return total;
    }

    private static MockMultipartFile capaTxt() {
        return new MockMultipartFile("capa", "c.txt", "text/plain", new byte[10]);
    }

    @Test
    void publicarComCapaInvalidaNaoDeixaArquivoOrfao() throws Exception {
        Usuario u = usuario("A");
        long antes = contarArquivos();
        mvc.perform(multipart("/api/musicas").file(dados(json(""))).file(mp3()).file(capaTxt())
                        .header("Authorization", auth(u)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.capa").exists());
        assertEquals(antes, contarArquivos());
    }

    @Test
    void editarComCapaInvalidaMantemAudioAntigoENaoDeixaOrfao() throws Exception {
        Usuario u = usuario("A");
        Musica m = publicar(u, "", false);
        long antes = contarArquivos();
        mvc.perform(put(m.getId()).file(dados(json(""))).file(mp3()).file(capaTxt())
                        .header("Authorization", auth(u)))
                .andExpect(status().isBadRequest());
        assertTrue(Files.exists(arquivo(m.getAudioPath())));
        assertEquals(m.getAudioPath(), musicas.findById(m.getId()).orElseThrow().getAudioPath());
        assertEquals(antes, contarArquivos());
    }

    @Test
    void editarProibidoComAudioNaoGravaNada() throws Exception {
        Musica m = publicar(usuario("Dono"), "", false);
        long antes = contarArquivos();
        mvc.perform(put(m.getId()).file(dados(json(""))).file(mp3())
                        .header("Authorization", auth(usuario("Outro"))))
                .andExpect(status().isForbidden());
        assertEquals(antes, contarArquivos());
    }
}
