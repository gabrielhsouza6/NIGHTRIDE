package com.projeto.musica.analise;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import org.junit.jupiter.api.Test;

class LeitorEventosTest {

	@Test
	void leOEventoDeInicio() {
		LeitorEventos leitor = new LeitorEventos();
		leitor.processar("{\"tipo\":\"inicio\",\"duracao\":185.2}");
		assertThat(leitor.duracao()).isEqualTo(185.2);
	}

	@Test
	void progressoAcumulaPalavrasESegundos() {
		LeitorEventos leitor = new LeitorEventos();
		leitor.processar("{\"tipo\":\"progresso\",\"segundos\":30.0,\"palavras\":[{\"texto\":\"o\",\"inicio\":12.4,\"fim\":12.6}]}");
		leitor.processar("{\"tipo\":\"progresso\",\"segundos\":61.0,\"palavras\":[{\"texto\":\"céu\",\"inicio\":40.1,\"fim\":40.5}]}");
		assertThat(leitor.segundos()).isEqualTo(61.0);
		assertThat(leitor.palavras()).containsExactly(new PalavraOuvida("o", 12.4, 12.6),
				new PalavraOuvida("céu", 40.1, 40.5));
	}

	@Test
	void fimGuardaOIdioma() {
		LeitorEventos leitor = new LeitorEventos();
		leitor.processar("{\"tipo\":\"fim\",\"idioma\":\"pt\"}");
		assertThat(leitor.terminou()).isTrue();
		assertThat(leitor.idioma()).isEqualTo("pt");
	}

	@Test
	void erroGuardaAMensagem() {
		LeitorEventos leitor = new LeitorEventos();
		leitor.processar("{\"tipo\":\"erro\",\"mensagem\":\"falhou\"}");
		assertThat(leitor.erro()).isEqualTo("falhou");
		assertThat(leitor.terminou()).isFalse();
	}

	@Test
	void linhaInvalidaNaoLanca() {
		LeitorEventos leitor = new LeitorEventos();
		assertThatCode(() -> {
			leitor.processar("isto não é json");
			leitor.processar("");
			leitor.processar("[1,2]");
			leitor.processar("{\"tipo\":");
		}).doesNotThrowAnyException();
		assertThat(leitor.palavras()).isEmpty();
	}
}
