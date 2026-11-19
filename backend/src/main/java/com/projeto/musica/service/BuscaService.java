package com.projeto.musica.service;

import com.projeto.musica.dto.BuscaResponse;
import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.Pagina;
import com.projeto.musica.dto.SecaoJamendo;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.PaginaJamendo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

/** Sem @Transactional próprio: cada importação roda na sua transação (CatalogoService). */
@Slf4j
@Service
@RequiredArgsConstructor
public class BuscaService {

    private static final int TAMANHO_PAGINA = 20;

    private final MusicaRepository musicas;
    private final ReproducaoRepository reproducoes;
    private final FavoritoRepository favoritos;
    private final CatalogoService catalogo;
    private final JamendoClient jamendo;
    private final MusicaMapper mapper;

    public BuscaResponse buscar(String q, Genero genero, int page, int paginaJamendo, Long usuarioId) {
        String termo = q == null ? "" : q.trim();
        if (termo.length() == 1) {
            throw new IllegalArgumentException("Digite pelo menos 2 letras.");
        }
        PageRequest pedido = PageRequest.of(Math.max(page, 0), TAMANHO_PAGINA);
        Page<Musica> publicadas;
        List<Musica> doJamendo = List.of();
        int paginaSecao = 0;
        boolean temMais = false;
        boolean indisponivel = false;

        if (termo.isEmpty() && genero == null) {
            publicadas = reproducoes.maisTocadas(pedido);
        } else {
            publicadas = musicas.buscarPublicadas(termo.toLowerCase(Locale.ROOT),
                    genero, pedido);
            paginaSecao = Math.max(paginaJamendo, 0);
            try {
                PaginaJamendo resposta = jamendo.buscar(termo.isEmpty() ? null : termo, genero, paginaSecao);
                doJamendo = importar(resposta.faixas());
                temMais = resposta.temMais();
            } catch (ServicoExternoException e) {
                indisponivel = true;
                paginaSecao = 0;
            }
        }

        Set<Long> favoritas = resolverFavoritas(usuarioId, publicadas.getContent(), doJamendo);
        Pagina<MusicaResumo> secaoPublicadas = Pagina.de(publicadas, m -> mapper.paraResumo(m, marca(favoritas, m)));
        SecaoJamendo secaoJamendo = new SecaoJamendo(
                doJamendo.stream().map(m -> mapper.paraResumo(m, marca(favoritas, m))).toList(),
                paginaSecao, temMais);
        return new BuscaResponse(secaoPublicadas, secaoJamendo, indisponivel);
    }

    private List<Musica> importar(List<FaixaJamendo> faixas) {
        List<Musica> resultado = new ArrayList<>();
        for (FaixaJamendo f : faixas) {
            if (f.idExterno() == null) {
                continue;
            }
            try {
                resultado.add(catalogo.importar(f));
            } catch (DataIntegrityViolationException e) {
                // outra busca gravou a mesma faixa entre o select e o insert
                musicas.findByOrigemAndIdExterno(Origem.JAMENDO, f.idExterno()).ifPresentOrElse(resultado::add,
                        () -> log.warn("Faixa {} do Jamendo ignorada: não foi possível gravar ({})",
                                f.idExterno(), e.getMostSpecificCause().getMessage()));
            }
        }
        return resultado;
    }

    private Set<Long> resolverFavoritas(Long usuarioId, List<Musica> a, List<Musica> b) {
        if (usuarioId == null) {
            return null;
        }
        List<Long> ids = new ArrayList<>();
        a.forEach(m -> ids.add(m.getId()));
        b.forEach(m -> ids.add(m.getId()));
        return ids.isEmpty() ? Set.of() : favoritos.idsFavoritas(usuarioId, ids);
    }

    private static Boolean marca(Set<Long> favoritas, Musica m) {
        return favoritas == null ? null : favoritas.contains(m.getId());
    }
}
