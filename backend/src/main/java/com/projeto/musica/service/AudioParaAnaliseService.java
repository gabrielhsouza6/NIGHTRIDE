package com.projeto.musica.service;

import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ProibidoException;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.MusicaRepository;
import java.nio.file.Path;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Prepara a cópia do áudio que a análise de letra vai consumir (e apagar) em STORAGE_DIR/analises/.
 * Nunca entrega o arquivo guardado da música.
 */
@Service
@RequiredArgsConstructor
public class AudioParaAnaliseService {

	static final String PASTA = "analises";

	private final MusicaRepository musicas;
	private final ArmazenamentoService armazenamento;

	/** Valida o áudio enviado (mesmos tipos e limite do Publicar) e o grava na pasta das análises. */
	public Path doUpload(MultipartFile audio) {
		return armazenamento.caminhoAbsoluto(armazenamento.gravar(audio, TipoArquivo.AUDIO, "audio", PASTA));
	}

	/** Copia o áudio guardado de uma música publicada por este usuário. */
	public Path daMusica(Long usuarioId, Long musicaId) {
		Musica m = musicas.findById(musicaId)
				.orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
		if (m.getOrigem() != Origem.PUBLICADA || m.getPublicador() == null
				|| !m.getPublicador().getId().equals(usuarioId)) {
			// Inclui as do Jamendo: não têm áudio nosso nem publicador.
			throw new ProibidoException("Só quem publicou pode analisar esta música.");
		}
		if (m.getAudioPath() == null || m.getAudioPath().isBlank()) {
			throw new NaoEncontradoException("Esta música não tem áudio guardado para analisar.");
		}
		return armazenamento.caminhoAbsoluto(armazenamento.copiar(m.getAudioPath(), PASTA));
	}
}
