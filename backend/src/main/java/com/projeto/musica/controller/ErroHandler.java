package com.projeto.musica.controller;

import com.projeto.musica.dto.ErroResponse;
import com.projeto.musica.exception.ArquivoInvalidoException;
import com.projeto.musica.exception.ConflitoException;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ProibidoException;
import com.projeto.musica.exception.ReconhecimentoIndisponivelException;
import com.projeto.musica.exception.ServicoExternoException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.LinkedHashMap;
import java.util.Map;

@Slf4j
@RestControllerAdvice
public class ErroHandler {

    private static final String REQUISICAO_INVALIDA = "Requisição inválida";
    private static final String MENSAGEM_PADRAO = "Confira os dados enviados.";

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErroResponse> validacao(MethodArgumentNotValidException ex) {
        Map<String, String> campos = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors()
                .forEach(e -> campos.putIfAbsent(e.getField(), e.getDefaultMessage()));
        return resposta(HttpStatus.BAD_REQUEST, REQUISICAO_INVALIDA, "Confira os campos destacados.", campos);
    }

    @ExceptionHandler({MissingServletRequestPartException.class, HttpMessageNotReadableException.class})
    public ResponseEntity<ErroResponse> dadosInvalidos(Exception ex) {
        return resposta(HttpStatus.BAD_REQUEST, REQUISICAO_INVALIDA, MENSAGEM_PADRAO, Map.of());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErroResponse> argumentoIlegal(IllegalArgumentException ex) {
        return resposta(HttpStatus.BAD_REQUEST, REQUISICAO_INVALIDA,
                ex.getMessage() == null ? MENSAGEM_PADRAO : ex.getMessage(), Map.of());
    }

    @ExceptionHandler(ArquivoInvalidoException.class)
    public ResponseEntity<ErroResponse> arquivoInvalido(ArquivoInvalidoException ex) {
        return resposta(HttpStatus.BAD_REQUEST, "Arquivo inválido", ex.getMessage(),
                campo(ex.getCampo(), ex.getMessage()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErroResponse> arquivoGrande(MaxUploadSizeExceededException ex) {
        return resposta(HttpStatus.CONTENT_TOO_LARGE, "Arquivo grande demais",
                "O arquivo passa do tamanho máximo permitido.", Map.of());
    }

    @ExceptionHandler(ProibidoException.class)
    public ResponseEntity<ErroResponse> proibido(ProibidoException ex) {
        return resposta(HttpStatus.FORBIDDEN, "Ação não permitida", ex.getMessage(), Map.of());
    }

    @ExceptionHandler(NaoEncontradoException.class)
    public ResponseEntity<ErroResponse> naoEncontrado(NaoEncontradoException ex) {
        return resposta(HttpStatus.NOT_FOUND, "Não encontrado", ex.getMessage(), Map.of());
    }

    @ExceptionHandler(ConflitoException.class)
    public ResponseEntity<ErroResponse> conflito(ConflitoException ex) {
        return resposta(HttpStatus.CONFLICT, "Conflito", ex.getMessage(),
                campo(ex.getCampo(), ex.getMessage()));
    }

    @ExceptionHandler(ServicoExternoException.class)
    public ResponseEntity<ErroResponse> servicoExterno(ServicoExternoException ex) {
        return resposta(HttpStatus.BAD_GATEWAY, "Serviço externo indisponível", ex.getMessage(), Map.of());
    }

    @ExceptionHandler(ReconhecimentoIndisponivelException.class)
    public ResponseEntity<ErroResponse> reconhecimentoIndisponivel(ReconhecimentoIndisponivelException ex) {
        return resposta(HttpStatus.SERVICE_UNAVAILABLE, "Serviço indisponível", ex.getMessage(), Map.of());
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErroResponse> tipoIncorreto(MethodArgumentTypeMismatchException ex) {
        return resposta(HttpStatus.BAD_REQUEST, REQUISICAO_INVALIDA, "Confira os dados enviados.", Map.of());
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErroResponse> acessoNegado(AccessDeniedException ex) {
        return resposta(HttpStatus.FORBIDDEN, "Ação não permitida",
                "Você não tem permissão para esta ação.", Map.of());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErroResponse> inesperado(Exception ex) {
        if (ex instanceof org.springframework.web.ErrorResponse erroSpring) {
            return erroDoFramework(erroSpring, ex);
        }
        log.error("Erro inesperado", ex);
        return resposta(HttpStatus.INTERNAL_SERVER_ERROR, "Erro interno",
                "Algo deu errado. Tente de novo.", Map.of());
    }

    private ResponseEntity<ErroResponse> erroDoFramework(org.springframework.web.ErrorResponse erro, Exception ex) {
        HttpStatus status = HttpStatus.resolve(erro.getStatusCode().value());
        if (status == null) {
            status = HttpStatus.BAD_REQUEST;
        }
        if (status.value() >= 500) {
            log.error("Erro do framework", ex);
        } else {
            log.debug("Erro de requisição: {}", ex.toString());
        }
        HttpHeaders cabecalhos = erro.getHeaders();
        return switch (status) {
            case BAD_REQUEST -> resposta(status, REQUISICAO_INVALIDA, MENSAGEM_PADRAO, Map.of(), cabecalhos);
            case NOT_FOUND -> resposta(status, "Não encontrado", "Recurso não encontrado.", Map.of(), cabecalhos);
            case METHOD_NOT_ALLOWED -> resposta(status, "Método não permitido",
                    "Este método não é aceito neste endereço.", Map.of(), cabecalhos);
            case UNSUPPORTED_MEDIA_TYPE -> resposta(status, "Tipo de conteúdo não suportado",
                    "Envie os dados em um formato aceito.", Map.of(), cabecalhos);
            default -> resposta(status, status.getReasonPhrase(),
                    "Não foi possível concluir a requisição.", Map.of(), cabecalhos);
        };
    }

    private static Map<String, String> campo(String campo, String mensagem) {
        return campo == null ? Map.of() : Map.of(campo, mensagem);
    }

    private static ResponseEntity<ErroResponse> resposta(HttpStatus status, String erro, String mensagem,
                                                         Map<String, String> campos) {
        return resposta(status, erro, mensagem, campos, HttpHeaders.EMPTY);
    }

    private static ResponseEntity<ErroResponse> resposta(HttpStatus status, String erro, String mensagem,
                                                         Map<String, String> campos, HttpHeaders cabecalhos) {
        return ResponseEntity.status(status)
                .headers(cabecalhos)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new ErroResponse(status.value(), erro, mensagem, campos));
    }
}
