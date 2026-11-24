package com.projeto.musica.integracao;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.projeto.musica.exception.ServicoExternoException;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * LRCLIB (lrclib.net): base aberta de letras, muitas com tempo por verso (formato LRC). Gratuita e sem chave.
 * Com a duração, usa /get, que só aceita a faixa com duração parecida (evita letra de outra versão);
 * sem ela, usa /search e fica com o primeiro resultado que tem letra.
 */
@Slf4j
@Component
public class LrclibClient {

    private static final String MSG_FALHA = "O LRCLIB não respondeu.";

    private final RestClient restClient;

    public LrclibClient(@Qualifier("lrclibRestClient") RestClient lrclibRestClient) {
        this.restClient = lrclibRestClient;
    }

    /** Vazio quando o LRCLIB não conhece a faixa ou ela é instrumental. Falha de rede vira ServicoExternoException. */
    public Optional<LetraLrclib> buscar(String titulo, String artista, Integer duracaoSegundos) {
        Map<String, Object> vars = new HashMap<>();
        vars.put("titulo", titulo);
        vars.put("artista", artista);
        try {
            if (duracaoSegundos != null && duracaoSegundos > 0) {
                vars.put("duracao", duracaoSegundos);
                ItemLrclib item = restClient.get()
                        .uri(b -> b.path("/get")
                                .queryParam("track_name", "{titulo}")
                                .queryParam("artist_name", "{artista}")
                                .queryParam("duration", "{duracao}")
                                .build(vars))
                        .retrieve()
                        .body(ItemLrclib.class);
                return paraLetra(item);
            }
            ItemLrclib[] itens = restClient.get()
                    .uri(b -> b.path("/search")
                            .queryParam("track_name", "{titulo}")
                            .queryParam("artist_name", "{artista}")
                            .build(vars))
                    .retrieve()
                    .body(ItemLrclib[].class);
            return itens == null ? Optional.empty()
                    : Arrays.stream(itens).map(LrclibClient::paraLetra).flatMap(Optional::stream).findFirst();
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        } catch (RestClientResponseException e) {
            log.warn("LRCLIB falhou: HTTP {}", e.getStatusCode().value());
            throw new ServicoExternoException(MSG_FALHA);
        } catch (RuntimeException e) {
            log.warn("LRCLIB falhou: {}", JamendoClient.descrever(e));
            throw new ServicoExternoException(MSG_FALHA);
        }
    }

    private static Optional<LetraLrclib> paraLetra(ItemLrclib item) {
        if (item == null || Boolean.TRUE.equals(item.instrumental())) {
            return Optional.empty();
        }
        String texto = limpar(item.plainLyrics());
        String sincronizada = limpar(item.syncedLyrics());
        if (texto == null && sincronizada == null) {
            return Optional.empty();
        }
        return Optional.of(new LetraLrclib(texto, sincronizada));
    }

    static String limpar(String s) {
        if (s == null) {
            return null;
        }
        String t = s.replace("\r\n", "\n").replace('\r', '\n').strip();
        return t.isEmpty() ? null : t;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ItemLrclib(String plainLyrics, String syncedLyrics, Boolean instrumental) {
    }

}
