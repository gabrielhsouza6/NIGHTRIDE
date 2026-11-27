package com.projeto.musica.analise;

import java.io.IOException;
import java.nio.file.Path;

public interface ExecutorReconhecimento {

	ProcessoReconhecimento iniciar(Path audio) throws IOException;

	/** Roda o script com --verificar: true se o faster-whisper está instalado. */
	boolean verificar();
}
