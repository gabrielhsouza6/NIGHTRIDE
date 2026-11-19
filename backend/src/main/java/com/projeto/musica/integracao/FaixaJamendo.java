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
		LocalDate lancadaEm) {
}
