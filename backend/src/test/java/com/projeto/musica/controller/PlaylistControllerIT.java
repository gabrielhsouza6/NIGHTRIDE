package com.projeto.musica.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Playlist;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.model.PlaylistItem;
import com.projeto.musica.repository.PlaylistItemRepository;
import com.projeto.musica.repository.PlaylistRepository;
import com.projeto.musica.repository.UsuarioRepository;
import com.projeto.musica.service.TokenService;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class PlaylistControllerIT {

    @Autowired
    MockMvc mvc;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    MusicaRepository musicas;
    @Autowired
    PlaylistItemRepository itensRepo;
    @Autowired
    PlaylistRepository playlistsRepo;
    @Autowired
    TokenService tokens;
    @MockitoBean
    JamendoClient jamendoClient;

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setUsername("pl" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Pl");
        return usuarios.save(u);
    }

    private Musica musica(String titulo) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setTitulo(titulo);
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        return musicas.save(m);
    }

    private String bearer(Usuario u) {
        return "Bearer " + tokens.gerar(u).token();
    }

    private long criar(Usuario u, String json) throws Exception {
        String corpo = mvc.perform(post("/api/playlists").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(corpo, "$.id")).longValue();
    }

    private long adicionar(Usuario u, long playlistId, Musica m) throws Exception {
        String corpo = mvc.perform(post("/api/playlists/" + playlistId + "/musicas")
                        .header("Authorization", bearer(u)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"musicaId\":" + m.getId() + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(corpo, "$.itemId")).longValue();
    }

    @Test
    void criarSemPublicaFicaPrivada() throws Exception {
        Usuario u = usuario();
        mvc.perform(post("/api/playlists").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"nome\":\"Minha\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.publica").value(false))
                .andExpect(jsonPath("$.souDono").value(true));
    }

    @Test
    void editarSemPublicaMantemVisibilidade() throws Exception {
        Usuario u = usuario();
        long id = criar(u, "{\"nome\":\"Aberta\",\"publica\":true}");
        mvc.perform(put("/api/playlists/" + id).header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"nome\":\"Nova\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Nova"))
                .andExpect(jsonPath("$.publica").value(true));
    }

    @Test
    void adicionarNaPlaylistCom500ItensDa409() throws Exception {
        Usuario u = usuario();
        long id = criar(u, "{\"nome\":\"Cheia\"}");
        Playlist p = playlistsRepo.findById(id).orElseThrow();
        Musica base = musica("Base");
        List<PlaylistItem> itens = new ArrayList<>();
        for (int i = 0; i < 500; i++) {
            PlaylistItem item = new PlaylistItem();
            item.setPlaylist(p);
            item.setMusica(base);
            item.setPosicao(i);
            itens.add(item);
        }
        itensRepo.saveAll(itens);
        mvc.perform(post("/api/playlists/" + id + "/musicas").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"musicaId\":" + musica("Extra").getId() + "}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.mensagem").value("Uma playlist pode ter no máximo 500 músicas."));
    }

    @Test
    void reordenarComItemDeOutraPlaylistDa400() throws Exception {
        Usuario u = usuario();
        long id = criar(u, "{\"nome\":\"P\"}");
        long outra = criar(u, "{\"nome\":\"Outra\"}");
        adicionar(u, id, musica("A"));
        long itemAlheio = adicionar(u, outra, musica("B"));
        mvc.perform(put("/api/playlists/" + id + "/ordem").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"itemIds\":[" + itemAlheio + "]}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void minhasOrdenaPelaMaisRecente() throws Exception {
        Usuario u = usuario();
        criar(u, "{\"nome\":\"Antiga\"}");
        criar(u, "{\"nome\":\"Recente\"}");
        mvc.perform(get("/api/playlists/minhas").header("Authorization", bearer(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].nome").value("Recente"))
                .andExpect(jsonPath("$[1].nome").value("Antiga"));
    }

    @Test
    void adicoesSeguidasTemPosicoesDistintas() throws Exception {
        Usuario u = usuario();
        long id = criar(u, "{\"nome\":\"P\"}");
        String primeira = mvc.perform(post("/api/playlists/" + id + "/musicas").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"musicaId\":" + musica("A").getId() + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String segunda = mvc.perform(post("/api/playlists/" + id + "/musicas").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"musicaId\":" + musica("B").getId() + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Assertions.assertEquals(0, ((Number) JsonPath.read(primeira, "$.posicao")).intValue());
        Assertions.assertEquals(1, ((Number) JsonPath.read(segunda, "$.posicao")).intValue());
    }

    @Test
    void outroUsuarioNaoVePrivadaNemAdiciona() throws Exception {
        Usuario dono = usuario();
        Usuario outro = usuario();
        long id = criar(dono, "{\"nome\":\"Segredo\"}");
        Musica a = musica("A");
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(outro)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(dono)))
                .andExpect(status().isOk());

        mvc.perform(put("/api/playlists/" + id).header("Authorization", bearer(dono))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"nome\":\"Segredo\",\"publica\":true}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(outro)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.souDono").value(false));
        mvc.perform(post("/api/playlists/" + id + "/musicas").header("Authorization", bearer(outro))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"musicaId\":" + a.getId() + "}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void mutacaoEmPrivadaAlheiaDa404() throws Exception {
        Usuario dono = usuario();
        Usuario outro = usuario();
        long id = criar(dono, "{\"nome\":\"Segredo\"}");
        Musica a = musica("A");
        mvc.perform(post("/api/playlists/" + id + "/musicas").header("Authorization", bearer(outro))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"musicaId\":" + a.getId() + "}"))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/" + id).header("Authorization", bearer(outro)))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/playlists/999999999").header("Authorization", bearer(outro)))
                .andExpect(status().isNotFound());
    }

    @Test
    void adicionarRepetidaMantemPosicoes() throws Exception {
        Usuario u = usuario();
        long id = criar(u, "{\"nome\":\"P\"}");
        Musica a = musica("A");
        Musica b = musica("B");
        adicionar(u, id, a);
        adicionar(u, id, b);
        adicionar(u, id, a);
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itens.length()").value(3))
                .andExpect(jsonPath("$.itens[0].posicao").value(0))
                .andExpect(jsonPath("$.itens[1].posicao").value(1))
                .andExpect(jsonPath("$.itens[2].posicao").value(2))
                .andExpect(jsonPath("$.itens[0].musica.id").value(a.getId()))
                .andExpect(jsonPath("$.itens[2].musica.id").value(a.getId()))
                .andExpect(jsonPath("$.itens[0].musica.favorita").value(false));
    }

    @Test
    void removerItemDoMeioRenumera() throws Exception {
        Usuario u = usuario();
        long id = criar(u, "{\"nome\":\"P\"}");
        Musica a = musica("A");
        Musica b = musica("B");
        Musica c = musica("C");
        adicionar(u, id, a);
        long meio = adicionar(u, id, b);
        adicionar(u, id, c);
        mvc.perform(delete("/api/playlists/" + id + "/itens/" + meio).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(u)))
                .andExpect(jsonPath("$.itens.length()").value(2))
                .andExpect(jsonPath("$.itens[0].posicao").value(0))
                .andExpect(jsonPath("$.itens[1].posicao").value(1))
                .andExpect(jsonPath("$.itens[1].musica.id").value(c.getId()));
    }

    @Test
    void reordenarValidaConjuntoEGravaNovaOrdem() throws Exception {
        Usuario u = usuario();
        long id = criar(u, "{\"nome\":\"P\"}");
        Musica a = musica("A");
        Musica b = musica("B");
        long i1 = adicionar(u, id, a);
        long i2 = adicionar(u, id, b);
        mvc.perform(put("/api/playlists/" + id + "/ordem").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"itemIds\":[" + i1 + "]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.mensagem").value("A nova ordem precisa conter todas as músicas da playlist."));
        mvc.perform(put("/api/playlists/" + id + "/ordem").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"itemIds\":[" + i1 + "," + i1 + "]}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/playlists/" + id + "/ordem").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"itemIds\":[" + i2 + "," + i1 + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itens[0].itemId").value(i2))
                .andExpect(jsonPath("$.itens[0].posicao").value(0))
                .andExpect(jsonPath("$.itens[1].itemId").value(i1));
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(u)))
                .andExpect(jsonPath("$.itens[0].itemId").value(i2));
    }

    @Test
    void buscaTrazSoPublicasEMinhasListaTotal() throws Exception {
        Usuario u = usuario();
        Usuario outro = usuario();
        String marca = "Zq" + System.nanoTime();
        criar(u, "{\"nome\":\"" + marca + " publica\",\"publica\":true}");
        criar(u, "{\"nome\":\"" + marca + " privada\"}");
        mvc.perform(get("/api/playlists/busca").param("q", marca.toUpperCase()).header("Authorization", bearer(outro)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItens").value(1))
                .andExpect(jsonPath("$.conteudo[0].publica").value(true))
                .andExpect(jsonPath("$.conteudo[0].donoUsername").value(u.getUsername()));
        mvc.perform(get("/api/playlists/busca").header("Authorization", bearer(outro)))
                .andExpect(status().isOk());
        Musica a = musica("A");
        long id = criar(outro, "{\"nome\":\"Nova\"}");
        adicionar(outro, id, a);
        mvc.perform(get("/api/playlists/minhas").header("Authorization", bearer(outro)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].nome").value("Nova"))
                .andExpect(jsonPath("$[0].totalMusicas").value(1));
    }

    @Test
    void apagarRemoveItens() throws Exception {
        Usuario u = usuario();
        long id = criar(u, "{\"nome\":\"P\"}");
        adicionar(u, id, musica("A"));
        long antes = itensRepo.count();
        mvc.perform(delete("/api/playlists/" + id).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
        Assertions.assertEquals(antes - 1, itensRepo.count());
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(u)))
                .andExpect(status().isNotFound());
    }
}
