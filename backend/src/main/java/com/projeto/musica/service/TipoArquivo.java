package com.projeto.musica.service;

import java.util.Set;

public enum TipoArquivo {

	AUDIO("audio", Set.of("mp3", "ogg", "wav", "m4a"),
			Set.of("audio/mpeg", "audio/mp3", "audio/ogg", "audio/wav", "audio/x-wav", "audio/wave", "audio/mp4", "audio/x-m4a"),
			20L * 1024 * 1024, "Envie um arquivo MP3, OGG, WAV ou M4A de até 20 MB."),
	CAPA("capas", Set.of("jpg", "jpeg", "png", "webp"),
			Set.of("image/jpeg", "image/png", "image/webp"),
			5L * 1024 * 1024, "Envie uma imagem JPEG, PNG ou WebP de até 5 MB.");

	private final String pasta;
	private final Set<String> extensoes;
	private final Set<String> mimeTypes;
	private final long tamanhoMaximo;
	private final String mensagemInvalido;

	TipoArquivo(String pasta, Set<String> extensoes, Set<String> mimeTypes, long tamanhoMaximo,
			String mensagemInvalido) {
		this.pasta = pasta;
		this.extensoes = extensoes;
		this.mimeTypes = mimeTypes;
		this.tamanhoMaximo = tamanhoMaximo;
		this.mensagemInvalido = mensagemInvalido;
	}

	public String pasta() {
		return pasta;
	}

	public Set<String> extensoes() {
		return extensoes;
	}

	public Set<String> mimeTypes() {
		return mimeTypes;
	}

	public long tamanhoMaximo() {
		return tamanhoMaximo;
	}

	public String mensagemInvalido() {
		return mensagemInvalido;
	}

}
