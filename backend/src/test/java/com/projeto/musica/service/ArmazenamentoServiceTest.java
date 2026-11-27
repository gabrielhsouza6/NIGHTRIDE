package com.projeto.musica.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.ArquivoInvalidoException;
import com.projeto.musica.exception.NaoEncontradoException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;

class ArmazenamentoServiceTest {

	@TempDir
	Path raiz;

	@TempDir
	Path externo;

	ArmazenamentoService service;

	@BeforeEach
	void preparar() {
		AppProperties props = new AppProperties(null, null, new AppProperties.Storage(raiz.toString()), null, null);
		service = new ArmazenamentoService(props);
	}

	@Test
	void gravaMp3ValidoComNomeUuid() throws Exception {
		var arquivo = new MockMultipartFile("audio", "minha musica.mp3", "audio/mpeg", new byte[] {1, 2, 3});

		String caminho = service.gravar(arquivo, TipoArquivo.AUDIO, "audio");

		assertThat(caminho).matches("audio/[0-9a-f-]{36}[.]mp3");
		assertThat(Files.exists(raiz.resolve(caminho))).isTrue();
		Resource recurso = service.abrir(caminho);
		assertThat(recurso.contentLength()).isEqualTo(3);
	}

	@Test
	void aceitaAudioMp3ComoTipoMime() {
		var arquivo = new MockMultipartFile("audio", "faixa.mp3", "audio/mp3", new byte[] {1});

		assertThat(service.gravar(arquivo, TipoArquivo.AUDIO, "audio")).endsWith(".mp3");
	}

	@Test
	void extensaoMaiusculaEContentTypeComParametrosSaoAceitos() {
		var arquivo = new MockMultipartFile("audio", "FAIXA.MP3", "audio/mpeg; charset=binary", new byte[] {1});

		String caminho = service.gravar(arquivo, TipoArquivo.AUDIO, "audio");

		assertThat(caminho).endsWith(".mp3");
	}

	@Test
	void rejeitaExtensaoForaDaLista() {
		var arquivo = new MockMultipartFile("audio", "virus.exe", "audio/mpeg", new byte[] {1});

		assertThatThrownBy(() -> service.gravar(arquivo, TipoArquivo.AUDIO, "audio"))
				.isInstanceOf(ArquivoInvalidoException.class)
				.satisfies(e -> assertThat(((ArquivoInvalidoException) e).getCampo()).isEqualTo("audio"));
	}

	@Test
	void rejeitaContentTypeForaDaLista() {
		var arquivo = new MockMultipartFile("capa", "capa.png", "application/pdf", new byte[] {1});

		assertThatThrownBy(() -> service.gravar(arquivo, TipoArquivo.CAPA, "capa"))
				.isInstanceOf(ArquivoInvalidoException.class);
	}

	@Test
	void rejeitaArquivoVazio() {
		var arquivo = new MockMultipartFile("audio", "a.mp3", "audio/mpeg", new byte[0]);

		assertThatThrownBy(() -> service.gravar(arquivo, TipoArquivo.AUDIO, "audio"))
				.isInstanceOf(ArquivoInvalidoException.class);
	}

	@Test
	void audioDeExatamente20MbEAceito() {
		var arquivo = new MockMultipartFile("audio", "a.mp3", "audio/mpeg", new byte[20 * 1024 * 1024]);

		assertThat(service.gravar(arquivo, TipoArquivo.AUDIO, "audio")).endsWith(".mp3");
	}

	@Test
	void rejeitaAudioAcimaDe20Mb() {
		var arquivo = new MockMultipartFile("audio", "a.mp3", "audio/mpeg", new byte[20 * 1024 * 1024 + 1]);

		assertThatThrownBy(() -> service.gravar(arquivo, TipoArquivo.AUDIO, "audio"))
				.isInstanceOf(ArquivoInvalidoException.class)
				.hasMessageContaining("20 MB");
	}

	@Test
	void abrirCaminhoForaDaRaizLancaIllegalArgument() {
		assertThatThrownBy(() -> service.abrir("../fora.txt")).isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void abrirInexistenteLancaNaoEncontrado() {
		assertThatThrownBy(() -> service.abrir("audio/nada.mp3")).isInstanceOf(NaoEncontradoException.class);
	}

	@Test
	void abrirNuloLancaNaoEncontrado() {
		assertThatThrownBy(() -> service.abrir(null)).isInstanceOf(NaoEncontradoException.class);
	}

	@Test
	void abrirVazioLancaNaoEncontrado() {
		assertThatThrownBy(() -> service.abrir("")).isInstanceOf(NaoEncontradoException.class);
	}

	@Test
	void abrirCaminhoAbsolutoLancaIllegalArgument() {
		String absoluto = raiz.getParent().resolve("fora.txt").toString();

		assertThatThrownBy(() -> service.abrir(absoluto)).isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void apagarComTravessiaNaoApagaForaDaRaiz() throws Exception {
		Path alvo = externo.resolve("fora.txt");
		Files.writeString(alvo, "fora");
		String travessia = raiz.relativize(alvo).toString();

		assertThatThrownBy(() -> service.apagar(travessia)).isInstanceOf(IllegalArgumentException.class);
		assertThat(Files.exists(alvo)).isTrue();
	}

	@Test
	void apagarInexistenteOuNuloNaoLanca() {
		assertThatCode(() -> service.apagar("audio/nada.mp3")).doesNotThrowAnyException();
		assertThatCode(() -> service.apagar(null)).doesNotThrowAnyException();
	}

	@Test
	void apagaArquivoGravado() {
		var arquivo = new MockMultipartFile("capa", "c.webp", "image/webp", new byte[] {1});
		String caminho = service.gravar(arquivo, TipoArquivo.CAPA, "capa");

		service.apagar(caminho);

		assertThat(Files.exists(raiz.resolve(caminho))).isFalse();
	}

	@Test
	void tipoDeConteudoPorExtensao() {
		assertThat(service.tipoDeConteudo("audio/x.mp3")).isEqualTo(MediaType.parseMediaType("audio/mpeg"));
		assertThat(service.tipoDeConteudo("audio/x.desconhecido")).isEqualTo(MediaType.APPLICATION_OCTET_STREAM);
	}
}
