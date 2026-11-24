package com.projeto.musica.integracao;

import com.projeto.musica.model.Genero;
import java.time.LocalDate;

public record FaixaJamendo(
		String idExterno,
		String titulo,
		String artista,
		int duracaoSegundos,
		String audioUrl,
		String downloadUrl,
		boolean downloadPermitido,
		String capaUrl,
		String licencaUrl,
		Genero genero,
		LocalDate lancadaEm,
		InfoMusical info) {

	public FaixaJamendo {
		if (info == null) {
			info = InfoMusical.VAZIA;
		}
	}

	/** Faixa sem informação musical (o Jamendo não mandou o bloco musicinfo). */
	public FaixaJamendo(String idExterno, String titulo, String artista, int duracaoSegundos, String audioUrl,
			String downloadUrl, boolean downloadPermitido, String capaUrl, String licencaUrl, Genero genero,
			LocalDate lancadaEm) {
		this(idExterno, titulo, artista, duracaoSegundos, audioUrl, downloadUrl, downloadPermitido, capaUrl, licencaUrl,
				genero, lancadaEm, InfoMusical.VAZIA);
	}
}
