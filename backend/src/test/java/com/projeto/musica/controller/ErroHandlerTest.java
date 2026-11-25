package com.projeto.musica.controller;

import com.projeto.musica.exception.ArquivoInvalidoException;
import com.projeto.musica.exception.ConflitoException;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ProibidoException;
import com.projeto.musica.exception.ServicoExternoException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ErroHandlerTest {

    record Corpo(@NotBlank(message = "Informe o nome.") String nome) {
    }

    @RestController
    static class ControllerDeTeste {
        @PostMapping("/valida")
        void valida(@Valid @RequestBody Corpo corpo) {
        }

        @PostMapping("/parte")
        void parte(@RequestPart("arquivo") MultipartFile arquivo) {
        }

        @GetMapping("/ilegal")
        void ilegal() {
            throw new IllegalArgumentException("Informe uma busca com ao menos 2 letras.");
        }

        @GetMapping("/ilegal-sem-mensagem")
        void ilegalSemMensagem() {
            throw new IllegalArgumentException();
        }

        @GetMapping("/arquivo")
        void arquivo() {
            throw new ArquivoInvalidoException("audio", "Envie um arquivo MP3, OGG, WAV ou M4A.");
        }

        @GetMapping("/arquivo-sem-campo")
        void arquivoSemCampo() {
            throw new ArquivoInvalidoException(null, "Arquivo inválido.");
        }

        @GetMapping("/grande")
        void grande() {
            throw new MaxUploadSizeExceededException(1);
        }

        @GetMapping("/proibido")
        void proibido() {
            throw new ProibidoException("Você não pode alterar esta playlist.");
        }

        @GetMapping("/naoencontrado")
        void naoEncontrado() {
            throw new NaoEncontradoException("Música não encontrada.");
        }

        @GetMapping("/conflito")
        void conflito() {
            throw new ConflitoException("username", "Este nome de usuário já está em uso.");
        }

        @GetMapping("/externo")
        void externo() {
            throw new ServicoExternoException("O Jamendo não respondeu. Tente de novo em instantes.");
        }

        @GetMapping("/conflito-sem-campo")
        void conflitoSemCampo() {
            throw new ConflitoException(null, "Já existe.");
        }

        @GetMapping("/negado")
        void negado() {
            throw new AccessDeniedException("negado");
        }

        @GetMapping("/item/{id}")
        void item(@PathVariable Long id) {
        }

        @GetMapping("/erro")
        void erro() {
            throw new RuntimeException("segredo interno: SELECT * FROM usuario");
        }
    }

    private MockMvc mvc;

    @BeforeEach
    void preparar() {
        mvc = MockMvcBuilders.standaloneSetup(new ControllerDeTeste())
                .setControllerAdvice(new ErroHandler())
                .build();
    }

    @Test
    void dtoInvalidoRetorna400ComCampos() throws Exception {
        mvc.perform(post("/valida").contentType(MediaType.APPLICATION_JSON).content("{\"nome\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.erro").value("Requisição inválida"))
                .andExpect(jsonPath("$.mensagem").value("Confira os campos destacados."))
                .andExpect(jsonPath("$.campos.nome").value("Informe o nome."));
    }

    @Test
    void jsonIlegivelRetorna400() throws Exception {
        mvc.perform(post("/valida").contentType(MediaType.APPLICATION_JSON).content("{nao é json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("Requisição inválida"))
                .andExpect(jsonPath("$.mensagem").value("Confira os dados enviados."))
                .andExpect(jsonPath("$.campos").isEmpty());
    }

    @Test
    void parteAusenteRetorna400() throws Exception {
        mvc.perform(multipart("/parte"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("Requisição inválida"))
                .andExpect(jsonPath("$.mensagem").value("Confira os dados enviados."));
    }

    @Test
    void argumentoIlegalExpoeMensagem() throws Exception {
        mvc.perform(get("/ilegal"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("Requisição inválida"))
                .andExpect(jsonPath("$.mensagem").value("Informe uma busca com ao menos 2 letras."));
    }

    @Test
    void arquivoInvalidoRetorna400ComCampo() throws Exception {
        mvc.perform(get("/arquivo"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("Arquivo inválido"))
                .andExpect(jsonPath("$.mensagem").value("Envie um arquivo MP3, OGG, WAV ou M4A."))
                .andExpect(jsonPath("$.campos.audio").value("Envie um arquivo MP3, OGG, WAV ou M4A."));
    }

    @Test
    void arquivoInvalidoSemCampoNaoGeraEntrada() throws Exception {
        mvc.perform(get("/arquivo-sem-campo"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos").isEmpty());
    }

    @Test
    void uploadGrandeRetorna413EmJson() throws Exception {
        mvc.perform(get("/grande"))
                .andExpect(status().isContentTooLarge())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(413))
                .andExpect(jsonPath("$.erro").value("Arquivo grande demais"))
                .andExpect(jsonPath("$.mensagem").value("O arquivo passa do tamanho máximo permitido."));
    }

    @Test
    void proibidoRetorna403() throws Exception {
        mvc.perform(get("/proibido"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.erro").value("Ação não permitida"))
                .andExpect(jsonPath("$.mensagem").value("Você não pode alterar esta playlist."));
    }

    @Test
    void naoEncontradoRetorna404() throws Exception {
        mvc.perform(get("/naoencontrado"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.erro").value("Não encontrado"))
                .andExpect(jsonPath("$.mensagem").value("Música não encontrada."));
    }

    @Test
    void conflitoRetorna409ComCampo() throws Exception {
        mvc.perform(get("/conflito"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.erro").value("Conflito"))
                .andExpect(jsonPath("$.mensagem").value("Este nome de usuário já está em uso."))
                .andExpect(jsonPath("$.campos.username").value("Este nome de usuário já está em uso."));
    }

    @Test
    void servicoExternoRetorna502() throws Exception {
        mvc.perform(get("/externo"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.erro").value("Serviço externo indisponível"))
                .andExpect(jsonPath("$.mensagem").value("O Jamendo não respondeu. Tente de novo em instantes."));
    }

    @Test
    void metodoNaoPermitidoRetorna405() throws Exception {
        mvc.perform(post("/ilegal"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.status").value(405))
                .andExpect(jsonPath("$.erro").value("Método não permitido"))
                .andExpect(jsonPath("$.campos").isEmpty());
    }

    @Test
    void tipoDeParametroErradoRetorna400() throws Exception {
        mvc.perform(get("/item/abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("Requisição inválida"))
                .andExpect(jsonPath("$.mensagem").value("Confira os dados enviados."));
    }

    @Test
    void acessoNegadoRetorna403() throws Exception {
        mvc.perform(get("/negado"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.erro").value("Ação não permitida"))
                .andExpect(jsonPath("$.mensagem").value("Você não tem permissão para esta ação."));
    }

    @Test
    void conflitoSemCampoTemCamposVazio() throws Exception {
        mvc.perform(get("/conflito-sem-campo"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.mensagem").value("Já existe."))
                .andExpect(jsonPath("$.campos").isEmpty());
    }

    @Test
    void erroInesperadoRetorna500SemVazarDetalhe() throws Exception {
        mvc.perform(get("/erro"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.erro").value("Erro interno"))
                .andExpect(jsonPath("$.mensagem").value("Algo deu errado. Tente de novo."))
                .andExpect(content().string(not(containsString("segredo interno"))));
    }

    @Test
    void argumentoIlegalSemMensagemUsaTextoPadrao() throws Exception {
        mvc.perform(get("/ilegal-sem-mensagem"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.mensagem").value("Confira os dados enviados."));
    }

    @Test
    void metodoNaoPermitidoRepassaCabecalhoAllow() throws Exception {
        mvc.perform(post("/ilegal"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(header().string("Allow", containsString("GET")));
    }
}
