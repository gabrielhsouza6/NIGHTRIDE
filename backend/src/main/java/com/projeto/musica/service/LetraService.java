package com.projeto.musica.service;

import com.projeto.musica.dto.LetraResponse;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.LetraLrclib;
import com.projeto.musica.integracao.LrclibClient;
import com.projeto.musica.model.LetraOrigem;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.MusicaRepository;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Letra de uma música. A de quem publicou vem sempre primeiro; sem ela, a letra é procurada uma vez fora e
 * guardada (o banco marca {@code letraBuscada}, com ou sem resultado). Ordem da busca:
 * <ol>
 *   <li>LRCLIB com tempos por verso: deixa o "tocando agora" destacar o verso cantado;</li>
 *   <li>a letra que o artista enviou ao Jamendo (só faixas do Jamendo);</li>
 *   <li>LRCLIB só com o texto.</li>
 * </ol>
 * Se uma fonte falhar (rede) e nada for achado, a busca não é marcada como feita: a próxima visita tenta de novo.
 * Nenhuma transação fica aberta durante as chamadas externas.
 */
@Service
@RequiredArgsConstructor
public class LetraService {

    private final MusicaRepository musicas;
    private final LrclibClient lrclib;
    private final JamendoClient jamendo;

    public LetraResponse letra(Long id) {
        Musica m = musicas.findById(id).orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
        if (m.getLetra() != null || m.isLetraBuscada()) {
            return resposta(m.getLetra(), m.getLetraOrigem(), m.getLetraSincronizada());
        }
        Busca busca = procurar(m);
        if (busca.achou() || !busca.falhou()) {
            int gravou = musicas.gravarLetraBuscada(id, busca.letra(), busca.origem(), busca.sincronizada());
            if (gravou == 0) {
                // Alguém gravou antes (quem publicou ou outra busca): vale o que está no banco.
                Musica atual = musicas.findById(id).orElse(m);
                return resposta(atual.getLetra(), atual.getLetraOrigem(), atual.getLetraSincronizada());
            }
        }
        return resposta(busca.letra(), busca.origem(), busca.sincronizada());
    }

    private Busca procurar(Musica m) {
        boolean falhou = false;
        Optional<LetraLrclib> doLrclib = Optional.empty();
        try {
            doLrclib = lrclib.buscar(m.getTitulo(), m.getArtista(), m.getDuracaoSegundos());
        } catch (ServicoExternoException e) {
            falhou = true;
        }
        if (doLrclib.isPresent() && doLrclib.get().sincronizada() != null) {
            LetraLrclib l = doLrclib.get();
            String texto = l.texto() != null ? l.texto() : LetraSincronizada.semTempos(l.sincronizada());
            return new Busca(texto, LetraOrigem.LRCLIB, l.sincronizada(), falhou);
        }
        if (m.getOrigem() == Origem.JAMENDO && m.getIdExterno() != null) {
            try {
                String doJamendo = jamendo.letra(m.getIdExterno());
                if (doJamendo != null) {
                    return new Busca(doJamendo, LetraOrigem.JAMENDO, null, falhou);
                }
            } catch (ServicoExternoException e) {
                falhou = true;
            }
        }
        if (doLrclib.isPresent() && doLrclib.get().texto() != null) {
            return new Busca(doLrclib.get().texto(), LetraOrigem.LRCLIB, null, falhou);
        }
        return new Busca(null, null, null, falhou);
    }

    private static LetraResponse resposta(String letra, LetraOrigem origem, String sincronizada) {
        return new LetraResponse(letra, letra == null ? null : origem, letra == null ? null : sincronizada);
    }

    private record Busca(String letra, LetraOrigem origem, String sincronizada, boolean falhou) {
        boolean achou() {
            return letra != null;
        }
    }
}
