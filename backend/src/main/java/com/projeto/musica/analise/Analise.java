package com.projeto.musica.analise;

import java.nio.file.Path;
import java.time.Instant;
import java.util.UUID;

/** Estado de uma análise. Só é lido e alterado com o lock do {@link AnaliseService}. */
class Analise {

	final UUID id = UUID.randomUUID();
	final Long usuarioId;
	final Path audio;
	final LeitorEventos leitor = new LeitorEventos();

	EstadoAnalise estado = EstadoAnalise.NA_FILA;
	ProcessoReconhecimento processo;
	Instant inicioExecucao;
	Instant terminouEm;
	boolean cancelada;

	Analise(Long usuarioId, Path audio) {
		this.usuarioId = usuarioId;
		this.audio = audio;
	}
}
