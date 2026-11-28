package com.projeto.musica.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.StreamExterno;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.MusicaRepository;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class MusicaMidiaIT {

    @Autowired
    MockMvc mvc;
    @Autowired
    MusicaRepository musicas;
    @Autowired
    AppProperties props;
    @MockitoBean
    JamendoClient jamendoClient;
    /** Nenhum teste acessa a internet: sem configuração, o mock responde "o LRCLIB não tem esta faixa". */
    @MockitoBean
    com.projeto.musica.integracao.LrclibClient lrclibClient;

    private String arquivo;

    @BeforeEach
    void preparar() throws Exception {
        Path pasta = Path.of(props.storage().dir()).toAbsolutePath().normalize().resolve("audio");
        Files.createDirectories(pasta);
        String nome = UUID.randomUUID() + ".mp3";
        Files.write(pasta.resolve(nome), new byte[100]);
        arquivo = "audio/" + nome;
    }

    private Musica salvar(Origem origem, boolean download) {
        Musica m = new Musica();
        m.setOrigem(origem);
        m.setTitulo("Faixa");
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        m.setPermiteDownload(download);
        if (origem == Origem.JAMENDO) {
            m.setIdExterno(UUID.randomUUID().toString());
            m.setAudioUrl("https://jamendo.test/a.mp3");
        } else {
            m.setAudioPath(arquivo);
        }
        return musicas.save(m);
    }

    @Test
    void detalheEPublicoEPodeBaixarSegueOFlag() throws Exception {
        Musica livre = salvar(Origem.PUBLICADA, true);
        Musica restrita = salvar(Origem.PUBLICADA, false);
        mvc.perform(get("/api/musicas/" + livre.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favorita").doesNotExist())
                .andExpect(jsonPath("$.podeBaixar").value(true));
        mvc.perform(get("/api/musicas/" + restrita.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.podeBaixar").value(false))
                .andExpect(jsonPath("$.souPublicador").value(false));
    }

    @Test
    void detalheComQueryStringContinuaPublico() throws Exception {
        Musica m = salvar(Origem.PUBLICADA, true);
        mvc.perform(get("/api/musicas/" + m.getId() + "?x=y")).andExpect(status().isOk());
    }

    @Test
    void detalheInexistenteDa404() throws Exception {
        mvc.perform(get("/api/musicas/999999")).andExpect(status().isNotFound());
    }

    @Test
    void audioLocalAtendeRange() throws Exception {
        Musica m = salvar(Origem.PUBLICADA, true);
        mvc.perform(get("/api/musicas/" + m.getId() + "/audio").header(HttpHeaders.RANGE, "bytes=0-9"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes 0-9/100"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
    }

    @Test
    void audioDoJamendoRepassaStatusECabecalhos() throws Exception {
        Musica m = salvar(Origem.JAMENDO, true);
        HttpHeaders h = new HttpHeaders();
        h.set(HttpHeaders.CONTENT_RANGE, "bytes 0-9/50");
        h.set(HttpHeaders.CONTENT_TYPE, "audio/mpeg");
        when(jamendoClient.abrir(eq("https://jamendo.test/a.mp3"), eq("bytes=0-9")))
                .thenReturn(new StreamExterno(206, h, new ByteArrayInputStream(new byte[10])));
        mvc.perform(get("/api/musicas/" + m.getId() + "/audio").header(HttpHeaders.RANGE, "bytes=0-9"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes 0-9/50"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().bytes(new byte[10]));
    }

    @Test
    void falhaDoJamendoDa502() throws Exception {
        Musica m = salvar(Origem.JAMENDO, true);
        when(jamendoClient.abrir(any(), any())).thenThrow(new ServicoExternoException("fora do ar"));
        mvc.perform(get("/api/musicas/" + m.getId() + "/audio")).andExpect(status().isBadGateway());
    }

    @Test
    void capaDeMusicaSemCapaDa404() throws Exception {
        Musica m = salvar(Origem.PUBLICADA, true);
        mvc.perform(get("/api/musicas/" + m.getId() + "/capa"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.mensagem").value("Esta música não tem capa."));
    }

    @Test
    void letraSemTextoGravadoDa200ComNulos() throws Exception {
        Musica m = salvar(Origem.PUBLICADA, true);
        mvc.perform(get("/api/musicas/" + m.getId() + "/letra"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.letra").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.origem").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    void letraGravadaEMusicaInexistente() throws Exception {
        Musica m = salvar(Origem.PUBLICADA, true);
        m.setLetra("la la la");
        m.setLetraOrigem(com.projeto.musica.model.LetraOrigem.PUBLICADOR);
        musicas.save(m);
        mvc.perform(get("/api/musicas/" + m.getId() + "/letra"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.letra").value("la la la"))
                .andExpect(jsonPath("$.origem").value("PUBLICADOR"));
        mvc.perform(get("/api/musicas/999999/letra")).andExpect(status().isNotFound());
    }

    @Test
    void letraReconhecidaDoAudioNaoDisparaBuscaNoLrclib() throws Exception {
        Musica m = salvar(Origem.JAMENDO, true);
        m.setLetra("verso reconhecido");
        m.setLetraOrigem(com.projeto.musica.model.LetraOrigem.TRANSCRICAO);
        musicas.save(m);
        mvc.perform(get("/api/musicas/" + m.getId() + "/letra"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.letra").value("verso reconhecido"))
                .andExpect(jsonPath("$.origem").value("TRANSCRICAO"));
        org.mockito.Mockito.verifyNoInteractions(lrclibClient);
    }

    @Test
    void letraBuscadaUmaVezNoLrclibEGuardadaComTempos() throws Exception {
        Musica m = salvar(Origem.JAMENDO, true);
        m.setDuracaoSegundos(200);
        musicas.save(m);
        when(lrclibClient.buscar("Faixa", "Artista", 200)).thenReturn(java.util.Optional.of(
                new com.projeto.musica.integracao.LetraLrclib("Primeiro verso", "[00:01.00] Primeiro verso")));

        for (int i = 0; i < 2; i++) {
            mvc.perform(get("/api/musicas/" + m.getId() + "/letra"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.letra").value("Primeiro verso"))
                    .andExpect(jsonPath("$.origem").value("LRCLIB"))
                    .andExpect(jsonPath("$.sincronizada").value("[00:01.00] Primeiro verso"));
        }
        // A segunda visita lê do banco: o LRCLIB foi consultado uma vez só, e o Jamendo nem precisou.
        org.mockito.Mockito.verify(lrclibClient, org.mockito.Mockito.times(1)).buscar(any(), any(), any());
        org.mockito.Mockito.verify(jamendoClient, org.mockito.Mockito.never()).letra(any());
        Musica gravada = musicas.findById(m.getId()).orElseThrow();
        org.junit.jupiter.api.Assertions.assertTrue(gravada.isLetraBuscada());
    }

    private static class FluxoRastreado extends java.io.InputStream {
        final java.util.concurrent.atomic.AtomicBoolean fechado = new java.util.concurrent.atomic.AtomicBoolean();
        final boolean falha;
        int restante = 10;

        FluxoRastreado(boolean falha) {
            this.falha = falha;
        }

        @Override
        public int read() throws java.io.IOException {
            if (falha) {
                throw new java.io.IOException("conexão caiu");
            }
            return restante-- > 0 ? 1 : -1;
        }

        @Override
        public void close() {
            fechado.set(true);
        }
    }

    @Test
    void fluxoDoJamendoEFechadoNoSucesso() throws Exception {
        Musica m = salvar(Origem.JAMENDO, true);
        FluxoRastreado fluxo = new FluxoRastreado(false);
        HttpHeaders h = new HttpHeaders();
        h.set(HttpHeaders.CONTENT_TYPE, "audio/mpeg");
        when(jamendoClient.abrir(any(), any())).thenReturn(new StreamExterno(200, h, fluxo));
        mvc.perform(get("/api/musicas/" + m.getId() + "/audio")).andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertTrue(fluxo.fechado.get());
    }

    @Test
    void fluxoDoJamendoEFechadoQuandoALeituraFalhaNoMeio() throws Exception {
        Musica m = salvar(Origem.JAMENDO, true);
        FluxoRastreado fluxo = new FluxoRastreado(true);
        HttpHeaders h = new HttpHeaders();
        h.set(HttpHeaders.CONTENT_TYPE, "audio/mpeg");
        when(jamendoClient.abrir(any(), any())).thenReturn(new StreamExterno(206, h, fluxo));
        mvc.perform(get("/api/musicas/" + m.getId() + "/audio"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "audio/mpeg"));
        org.junit.jupiter.api.Assertions.assertTrue(fluxo.fechado.get());
    }
}
