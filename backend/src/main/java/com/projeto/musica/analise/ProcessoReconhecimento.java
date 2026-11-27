package com.projeto.musica.analise;

import java.io.InputStream;

/** Um reconhecimento em andamento: o que o script escreve e como matá-lo. */
public interface ProcessoReconhecimento {

	/** O stdout do script (UTF-8, uma linha JSON por evento). */
	InputStream saida();

	/** Mata o processo (e para de escrever). Pode ser chamado mais de uma vez. */
	void destruir();
}
