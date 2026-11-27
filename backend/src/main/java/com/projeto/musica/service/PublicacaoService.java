package com.projeto.musica.service;

import com.projeto.musica.dto.MusicaDadosRequest;
import com.projeto.musica.dto.MusicaDetalhe;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ProibidoException;
import com.projeto.musica.model.LetraOrigem;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.PlaylistItemRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import com.projeto.musica.repository.UsuarioRepository;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class PublicacaoService {

    private final MusicaRepository musicas;
    private final UsuarioRepository usuarios;
    private final PlaylistItemRepository itens;
    private final ReproducaoRepository reproducoes;
    private final FavoritoRepository favoritos;
    private final ArmazenamentoService armazenamento;
    private final MusicaMapper mapper;

    @Transactional
    public MusicaDetalhe publicar(Long usuarioId, MusicaDadosRequest dados, MultipartFile audio, MultipartFile capa) {
        Usuario usuario = usuarios.findById(usuarioId)
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
        List<String> gravados = new ArrayList<>();
        try {
            Musica m = new Musica();
            m.setOrigem(Origem.PUBLICADA);
            m.setPublicador(usuario);
            aplicarTexto(m, dados, usuario);
            m.setAudioPath(gravar(audio, TipoArquivo.AUDIO, "audio", gravados));
            if (presente(capa)) {
                m.setCapaPath(gravar(capa, TipoArquivo.CAPA, "capa", gravados));
            }
            String letra = textoOuNulo(dados.letra());
            String tempos = temposValidos(dados, letra);
            m.setLetra(letra);
            m.setLetraOrigem(letra == null ? null : LetraOrigem.PUBLICADOR);
            m.setLetraSincronizada(tempos);
            // Sem letra de quem publicou, a busca automática (LetraService) tenta o LRCLIB na primeira visita.
            m.setLetraBuscada(letra != null);
            musicas.saveAndFlush(m);
            // rollback posterior (falha no commit) também limpa o que foi gravado
            depoisDaTransacao(List.of(), gravados);
            return mapper.paraDetalhe(m, usuarioId, false);
        }
        catch (RuntimeException e) {
            gravados.forEach(this::apagarSilencioso);
            throw e;
        }
    }

    @Transactional
    public MusicaDetalhe editar(Long usuarioId, Long musicaId, MusicaDadosRequest dados,
                                MultipartFile audio, MultipartFile capa) {
        Musica m = doPublicador(usuarioId, musicaId, "editar");
        Usuario usuario = m.getPublicador();
        List<String> gravados = new ArrayList<>();
        List<String> antigos = new ArrayList<>();
        try {
            aplicarTexto(m, dados, usuario);
            if (presente(audio)) {
                antigos.add(m.getAudioPath());
                m.setAudioPath(gravar(audio, TipoArquivo.AUDIO, "audio", gravados));
            }
            if (presente(capa)) {
                antigos.add(m.getCapaPath());
                m.setCapaPath(gravar(capa, TipoArquivo.CAPA, "capa", gravados));
            }
            else if (dados.removerCapa() && m.getCapaPath() != null) {
                antigos.add(m.getCapaPath());
                m.setCapaPath(null);
            }
            String letra = textoOuNulo(dados.letra());
            String tempos = temposValidos(dados, letra);
            if (letra == null) {
                m.setLetra(null);
                m.setLetraOrigem(null);
                m.setLetraSincronizada(null);
                m.setLetraBuscada(false);
            }
            else if (tempos != null || !letra.equals(m.getLetra())) {
                // Letra nova de quem publicou: os tempos de uma letra buscada antes não valem mais
                // (a não ser que venham tempos novos junto).
                m.setLetra(letra);
                m.setLetraOrigem(LetraOrigem.PUBLICADOR);
                m.setLetraSincronizada(tempos);
                m.setLetraBuscada(true);
            }
            musicas.saveAndFlush(m);
            depoisDaTransacao(antigos, gravados);
            return mapper.paraDetalhe(m, usuarioId, false);
        }
        catch (RuntimeException e) {
            gravados.forEach(this::apagarSilencioso);
            throw e;
        }
    }

    @Transactional
    public void apagar(Long usuarioId, Long musicaId) {
        Musica m = doPublicador(usuarioId, musicaId, "apagar");
        List<String> arquivos = new ArrayList<>();
        arquivos.add(m.getAudioPath());
        arquivos.add(m.getCapaPath());
        arquivos.add(m.getVideoPath());
        itens.deleteByMusicaId(musicaId);
        reproducoes.deleteByMusicaId(musicaId);
        favoritos.deleteByMusicaId(musicaId);
        musicas.delete(m);
        musicas.flush();
        depoisDaTransacao(arquivos, List.of());
    }

    private Musica doPublicador(Long usuarioId, Long musicaId, String acao) {
        Musica m = musicas.findById(musicaId)
                .orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
        Usuario pub = m.getPublicador();
        if (m.getOrigem() != Origem.PUBLICADA || pub == null || !pub.getId().equals(usuarioId)) {
            throw new ProibidoException("Só quem publicou pode " + acao + " esta música.");
        }
        return m;
    }

    private void aplicarTexto(Musica m, MusicaDadosRequest d, Usuario usuario) {
        m.setTitulo(d.titulo().trim());
        String artista = textoOuNulo(d.artista());
        m.setArtista(artista == null ? usuario.getNomeExibicao() : artista.trim());
        m.setGenero(d.genero());
        m.setDuracaoSegundos(d.duracaoSegundos());
        m.setPermiteDownload(d.permiteDownload() == null || d.permiteDownload());
    }

    private String gravar(MultipartFile arquivo, TipoArquivo tipo, String campo, List<String> gravados) {
        String caminho = armazenamento.gravar(arquivo, tipo, campo);
        gravados.add(caminho);
        return caminho;
    }

    /**
     * Commit: apaga os arquivos que saíram de uso. Rollback (inclusive falha no commit): apaga os gravados
     * nesta chamada.
     */
    private void depoisDaTransacao(List<String> aoConfirmar, List<String> aoDesfazer) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                List<String> alvo = status == STATUS_COMMITTED ? aoConfirmar : aoDesfazer;
                alvo.forEach(PublicacaoService.this::apagarSilencioso);
            }
        });
    }

    private void apagarSilencioso(String caminho) {
        try {
            armazenamento.apagar(caminho);
        }
        catch (RuntimeException ignorada) {
            // melhor esforço: não esconder o erro original nem quebrar a resposta
        }
    }

    /** Os tempos enviados, já conferidos com a letra; nulo quando não vieram. */
    private static String temposValidos(MusicaDadosRequest dados, String letra) {
        String tempos = textoOuNulo(dados.letraSincronizada());
        if (tempos != null) {
            LetraSincronizada.validarParaLetra(tempos, letra, dados.duracaoSegundos());
        }
        return tempos;
    }

    private static boolean presente(MultipartFile f) {
        return f != null && !f.isEmpty();
    }

    private static String textoOuNulo(String s) {
        return s == null || s.isBlank() ? null : s;
    }
}
