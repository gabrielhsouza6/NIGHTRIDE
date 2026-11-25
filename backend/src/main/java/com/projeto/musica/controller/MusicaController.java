package com.projeto.musica.controller;

import com.projeto.musica.dto.BuscaResponse;
import com.projeto.musica.dto.LetraResponse;
import com.projeto.musica.dto.MusicaDadosRequest;
import com.projeto.musica.dto.MusicaDetalhe;
import com.projeto.musica.dto.ReproducaoRegistrada;
import com.projeto.musica.integracao.StreamExterno;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.OrdemBusca;
import com.projeto.musica.service.BuscaService;
import com.projeto.musica.service.LetraService;
import com.projeto.musica.service.Midia;
import com.projeto.musica.service.MidiaService;
import com.projeto.musica.service.MusicaService;
import com.projeto.musica.service.PublicacaoService;
import com.projeto.musica.service.ReproducaoService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.io.IOException;
import java.io.InputStream;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@Slf4j
@RestController
@RequestMapping("/api/musicas")
@RequiredArgsConstructor
public class MusicaController {

    private static final String NOSNIFF = "nosniff";

    private final BuscaService buscaService;
    private final MusicaService musicaService;
    private final LetraService letraService;
    private final MidiaService midiaService;
    private final ReproducaoService reproducaoService;
    private final PublicacaoService publicacaoService;

    @GetMapping("/busca")
    public BuscaResponse buscar(@RequestParam(required = false) String q,
                                @RequestParam(required = false) Genero genero,
                                @RequestParam(defaultValue = "MAIS_TOCADAS") OrdemBusca ordem,
                                @RequestParam(defaultValue = "0") int local,
                                @RequestParam(defaultValue = "0") int jamendo,
                                @AuthenticationPrincipal Jwt jwt) {
        return buscaService.buscar(q, genero, ordem, local, jamendo, Autenticacao.idDe(jwt));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public MusicaDetalhe publicar(@RequestPart("dados") @Valid MusicaDadosRequest dados,
                                  @RequestPart("audio") MultipartFile audio,
                                  @RequestPart(value = "capa", required = false) MultipartFile capa,
                                  @AuthenticationPrincipal Jwt jwt) {
        return publicacaoService.publicar(Autenticacao.idDe(jwt), dados, audio, capa);
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public MusicaDetalhe editar(@PathVariable Long id,
                                @RequestPart("dados") @Valid MusicaDadosRequest dados,
                                @RequestPart(value = "audio", required = false) MultipartFile audio,
                                @RequestPart(value = "capa", required = false) MultipartFile capa,
                                @AuthenticationPrincipal Jwt jwt) {
        return publicacaoService.editar(Autenticacao.idDe(jwt), id, dados, audio, capa);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void apagar(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        publicacaoService.apagar(Autenticacao.idDe(jwt), id);
    }

    @GetMapping("/{id}")
    public MusicaDetalhe detalhe(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        return musicaService.detalhe(id, Autenticacao.idDe(jwt));
    }

    @GetMapping("/{id}/letra")
    public LetraResponse letra(@PathVariable Long id) {
        return letraService.letra(id);
    }

    @GetMapping("/{id}/audio")
    public ResponseEntity<Resource> audio(@PathVariable Long id,
                                          @RequestHeader(value = HttpHeaders.RANGE, required = false) String range,
                                          HttpServletResponse saida) throws IOException {
        return resposta(midiaService.audio(id, range), saida);
    }

    @GetMapping("/{id}/capa")
    public ResponseEntity<Resource> capa(@PathVariable Long id, HttpServletResponse saida) throws IOException {
        return resposta(midiaService.capa(id), saida);
    }

    @PostMapping("/{id}/reproducoes")
    @ResponseStatus(HttpStatus.CREATED)
    public ReproducaoRegistrada registrarReproducao(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        return new ReproducaoRegistrada(reproducaoService.registrar(Autenticacao.idDe(jwt), id));
    }

    /**
     * Local: o Spring atende Range sobre o Resource. Externa: repassa status e cabeçalhos do Jamendo e copia o
     * corpo direto na resposta (o tipo ResponseEntity&lt;Resource&gt; impede devolver um StreamingResponseBody
     * no mesmo método); o fluxo é sempre fechado.
     */
    private ResponseEntity<Resource> resposta(Midia midia, HttpServletResponse saida) throws IOException {
        return switch (midia) {
            case Midia.Local l -> ResponseEntity.ok()
                    .contentType(l.tipo())
                    .header("X-Content-Type-Options", NOSNIFF)
                    .body(l.recurso());
            case Midia.Externa e -> {
                copiar(e.stream(), saida);
                yield null;
            }
        };
    }

    private void copiar(StreamExterno s, HttpServletResponse saida) throws IOException {
        try (InputStream entrada = s.corpo()) {
            saida.setStatus(s.status());
            s.cabecalhos().forEach((nome, valores) -> valores.forEach(v -> saida.addHeader(nome, v)));
            saida.setHeader("X-Content-Type-Options", NOSNIFF);
            try {
                entrada.transferTo(saida.getOutputStream());
            }
            catch (IOException e) {
                // cliente abortou (seek/parada) ou o Jamendo caiu no meio; a resposta já foi iniciada
                log.debug("Cópia do áudio interrompida: {}", e.getClass().getSimpleName());
            }
        }
    }
}
