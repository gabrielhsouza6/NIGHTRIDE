package com.projeto.musica.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.projeto.musica.analise.AnaliseResponse;
import com.projeto.musica.analise.AnaliseService;
import com.projeto.musica.analise.EstadoAnalise;
import com.projeto.musica.analise.PalavraOuvida;
import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ReconhecimentoIndisponivelException;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.UsuarioRepository;
import com.projeto.musica.service.ArmazenamentoService;
import com.projeto.musica.service.TipoArquivo;
import com.projeto.musica.service.TokenService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class AnaliseControllerIT {

    @Autowired
    MockMvc mvc;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    MusicaRepository musicas;
    @Autowired
    TokenService tokens;
    @Autowired
    ArmazenamentoService armazenamento;
    @Autowired
    AppProperties props;
    @MockitoBean
    AnaliseService analises;
    @MockitoBean
    JamendoClient jamendoClient;

    @BeforeEach
    void preparar() {
        reset(analises);
        when(analises.disponivel()).thenReturn(true);
    }

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setUsername("ana" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Ana");
        return usuarios.save(u);
    }

    private String bearer(Usuario u) {
        return "Bearer " + tokens.gerar(u).token();
    }

    private static MockMultipartFile audio() {
        return new MockMultipartFile("audio", "faixa.mp3", "audio/mpeg", new byte[] {1, 2, 3, 4});
    }

    private Musica musicaPublicadaPor(Usuario dono, String audioPath) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setPublicador(dono);
        m.setTitulo("Faixa");
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        m.setAudioPath(audioPath);
        return musicas.save(m);
    }

    private String guardarAudio() {
        return armazenamento.gravar(new MockMultipartFile("audio", "orig.mp3", "audio/mpeg", new byte[] {9, 8, 7}),
                TipoArquivo.AUDIO, "audio");
    }

    private Path pastaAnalises() {
        return Path.of(props.storage().dir()).toAbsolutePath().normalize().resolve("analises");
    }

    @Test
    void semLoginDa401EmTodas() throws Exception {
        UUID id = UUID.randomUUID();
        mvc.perform(get("/api/analises/disponivel")).andExpect(status().isUnauthorized());
        mvc.perform(multipart("/api/analises").file(audio())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/analises").param("musicaId", "1")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/analises/" + id)).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/analises/" + id)).andExpect(status().isUnauthorized());
    }

    @Test
    void disponivelDevolveOFlag() throws Exception {
        when(analises.disponivel()).thenReturn(false);
        mvc.perform(get("/api/analises/disponivel").header("Authorization", bearer(usuario())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.disponivel").value(false));
    }

    @Test
    void criarComAudioDevolveId() throws Exception {
        Usuario u = usuario();
        UUID id = UUID.randomUUID();
        when(analises.criar(eq(u.getId()), any(Path.class))).thenReturn(id);
        mvc.perform(multipart("/api/analises").file(audio()).header("Authorization", bearer(u)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(id.toString()));
        ArgumentCaptor<Path> copia = ArgumentCaptor.forClass(Path.class);
        verify(analises).criar(eq(u.getId()), copia.capture());
        assertThat(copia.getValue().getParent()).isEqualTo(pastaAnalises());
        assertThat(Files.exists(copia.getValue())).isTrue();
        Files.deleteIfExists(copia.getValue());
    }

    @Test
    void criarComArquivoQueNaoEAudioDa400() throws Exception {
        MockMultipartFile texto = new MockMultipartFile("audio", "nota.txt", "text/plain", "oi".getBytes());
        mvc.perform(multipart("/api/analises").file(texto).header("Authorization", bearer(usuario())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.audio").exists());
        verify(analises, never()).criar(any(), any());
    }

    @Test
    void criarDeMusicaCopiaOAudioGuardadoSemEntregarOOriginal() throws Exception {
        Usuario u = usuario();
        String guardado = guardarAudio();
        Musica m = musicaPublicadaPor(u, guardado);
        UUID id = UUID.randomUUID();
        when(analises.criar(eq(u.getId()), any(Path.class))).thenReturn(id);
        mvc.perform(post("/api/analises").param("musicaId", m.getId().toString())
                        .header("Authorization", bearer(u)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(id.toString()));
        ArgumentCaptor<Path> copia = ArgumentCaptor.forClass(Path.class);
        verify(analises).criar(eq(u.getId()), copia.capture());
        assertThat(copia.getValue()).isNotEqualTo(armazenamento.caminhoAbsoluto(guardado));
        assertThat(copia.getValue().getParent()).isEqualTo(pastaAnalises());
        assertThat(Files.readAllBytes(copia.getValue())).containsExactly(9, 8, 7);
        assertThat(Files.exists(armazenamento.caminhoAbsoluto(guardado))).isTrue();
        Files.deleteIfExists(copia.getValue());
    }

    @Test
    void criarDeMusicaDeOutroPublicadorDa403() throws Exception {
        Musica m = musicaPublicadaPor(usuario(), guardarAudio());
        mvc.perform(post("/api/analises").param("musicaId", m.getId().toString())
                        .header("Authorization", bearer(usuario())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.mensagem").value("Só quem publicou pode analisar esta música."));
        verify(analises, never()).criar(any(), any());
    }

    @Test
    void criarDeMusicaDoJamendoDa403() throws Exception {
        Musica m = new Musica();
        m.setOrigem(Origem.JAMENDO);
        m.setTitulo("Jam");
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        m = musicas.save(m);
        mvc.perform(post("/api/analises").param("musicaId", m.getId().toString())
                        .header("Authorization", bearer(usuario())))
                .andExpect(status().isForbidden());
    }

    @Test
    void criarDeMusicaInexistenteDa404() throws Exception {
        mvc.perform(post("/api/analises").param("musicaId", "999999999")
                        .header("Authorization", bearer(usuario())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.mensagem").value("Música não encontrada."));
    }

    @Test
    void indisponivelDa503ComAMensagem() throws Exception {
        when(analises.disponivel()).thenReturn(false);
        mvc.perform(multipart("/api/analises").file(audio()).header("Authorization", bearer(usuario())))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.erro").value("Serviço indisponível"))
                .andExpect(jsonPath("$.mensagem").value("O reconhecimento da letra não está ativo neste servidor."));
    }

    @Test
    void recusaDoServicoApagaACopiaTemporaria() throws Exception {
        Usuario u = usuario();
        when(analises.criar(any(), any(Path.class))).thenThrow(new ReconhecimentoIndisponivelException());
        mvc.perform(multipart("/api/analises").file(audio()).header("Authorization", bearer(u)))
                .andExpect(status().isServiceUnavailable());
        ArgumentCaptor<Path> copia = ArgumentCaptor.forClass(Path.class);
        verify(analises).criar(any(), copia.capture());
        assertThat(Files.exists(copia.getValue())).isFalse();
    }

    @Test
    void consultarDevolveOEstado() throws Exception {
        Usuario u = usuario();
        UUID id = UUID.randomUUID();
        when(analises.consultar(u.getId(), id)).thenReturn(new AnaliseResponse(EstadoAnalise.OUVINDO, 0, 0.5, 10,
                20, List.of(new PalavraOuvida("olá", 0.5, 0.9)), null, null));
        mvc.perform(get("/api/analises/" + id).header("Authorization", bearer(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("OUVINDO"))
                .andExpect(jsonPath("$.posicaoNaFila").value(0))
                .andExpect(jsonPath("$.palavras[0].texto").value("olá"));
    }

    @Test
    void consultarDeOutroUsuarioDa404() throws Exception {
        Usuario u = usuario();
        UUID id = UUID.randomUUID();
        when(analises.consultar(u.getId(), id)).thenThrow(new NaoEncontradoException("Análise não encontrada."));
        mvc.perform(get("/api/analises/" + id).header("Authorization", bearer(u)))
                .andExpect(status().isNotFound());
    }

    @Test
    void cancelarDa204() throws Exception {
        Usuario u = usuario();
        UUID id = UUID.randomUUID();
        mvc.perform(delete("/api/analises/" + id).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
        verify(analises).cancelar(u.getId(), id);
    }

    @Test
    void cancelarDeOutroUsuarioDa404() throws Exception {
        Usuario u = usuario();
        UUID id = UUID.randomUUID();
        doThrow(new NaoEncontradoException("Análise não encontrada.")).when(analises).cancelar(u.getId(), id);
        mvc.perform(delete("/api/analises/" + id).header("Authorization", bearer(u)))
                .andExpect(status().isNotFound());
    }
}
