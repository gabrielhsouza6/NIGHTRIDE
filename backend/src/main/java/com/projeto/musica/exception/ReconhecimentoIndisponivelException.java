package com.projeto.musica.exception;

public class ReconhecimentoIndisponivelException extends RuntimeException {

	public ReconhecimentoIndisponivelException() {
		super("O reconhecimento da letra não está ativo neste servidor.");
	}
}
