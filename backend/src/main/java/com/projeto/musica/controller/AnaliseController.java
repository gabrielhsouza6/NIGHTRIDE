package com.projeto.musica.controller;

import com.projeto.musica.analise.AnaliseResponse;
import com.projeto.musica.analise.AnaliseService;
import com.projeto.musica.exception.ReconhecimentoIndisponivelException;
import com.projeto.musica.service.AudioParaAnaliseService;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/analises")
@RequiredArgsConstructor
public class AnaliseController {

    private final AnaliseService analises;
    private final AudioParaAnaliseService audios;

    @GetMapping("/disponivel")
    public Map<String, Boolean> disponivel() {
        return Map.of("disponivel", analises.disponivel());
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, UUID> criarComAudio(@RequestPart("audio") MultipartFile audio,
                                           @AuthenticationPrincipal Jwt jwt) {
        exigirDisponivel();
        return iniciar(Autenticacao.idDe(jwt), audios.doUpload(audio));
    }

    @PostMapping(params = "musicaId")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, UUID> criarDaMusica(@RequestParam("musicaId") Long musicaId,
                                           @AuthenticationPrincipal Jwt jwt) {
        exigirDisponivel();
        Long usuarioId = Autenticacao.idDe(jwt);
        return iniciar(usuarioId, audios.daMusica(usuarioId, musicaId));
    }

    @GetMapping("/{id}")
    public AnaliseResponse consultar(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) {
        return analises.consultar(Autenticacao.idDe(jwt), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelar(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) {
        analises.cancelar(Autenticacao.idDe(jwt), id);
    }

    private void exigirDisponivel() {
        if (!analises.disponivel()) {
            throw new ReconhecimentoIndisponivelException();
        }
    }

    /** A cópia temporária passa a ser do serviço quando ele aceita; se recusar, apagamos aqui. */
    private Map<String, UUID> iniciar(Long usuarioId, Path copia) {
        try {
            return Map.of("id", analises.criar(usuarioId, copia));
        }
        catch (RuntimeException e) {
            try {
                Files.deleteIfExists(copia);
            }
            catch (IOException ignorada) {
                // melhor esforço
            }
            throw e;
        }
    }
}
