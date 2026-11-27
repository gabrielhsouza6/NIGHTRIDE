package com.projeto.musica.service;

import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.ArquivoInvalidoException;
import com.projeto.musica.exception.NaoEncontradoException;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.UUID;
import org.springframework.core.io.PathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class ArmazenamentoService {

	private final Path raiz;

	public ArmazenamentoService(AppProperties props) {
		this.raiz = Path.of(props.storage().dir()).toAbsolutePath().normalize();
	}

	public String gravar(MultipartFile arquivo, TipoArquivo tipo, String campo) {
		return gravar(arquivo, tipo, campo, tipo.pasta());
	}

	/** Igual a {@link #gravar(MultipartFile, TipoArquivo, String)}, mas numa pasta escolhida (ex.: "analises"). */
	public String gravar(MultipartFile arquivo, TipoArquivo tipo, String campo, String pasta) {
		if (arquivo == null || arquivo.isEmpty() || arquivo.getSize() > tipo.tamanhoMaximo()) {
			throw new ArquivoInvalidoException(campo, tipo.mensagemInvalido());
		}
		String extensao = extensaoDe(arquivo.getOriginalFilename());
		if (!tipo.extensoes().contains(extensao) || !tipo.mimeTypes().contains(mimeSemParametros(arquivo))) {
			throw new ArquivoInvalidoException(campo, tipo.mensagemInvalido());
		}
		String caminho = pasta + "/" + UUID.randomUUID() + "." + extensao;
		Path destino = resolver(caminho);
		try {
			Files.createDirectories(destino.getParent());
			try (InputStream entrada = arquivo.getInputStream()) {
				Files.copy(entrada, destino, StandardCopyOption.REPLACE_EXISTING);
			}
		}
		catch (IOException e) {
			throw new UncheckedIOException("Falha ao gravar o arquivo.", e);
		}
		return caminho;
	}

	/** Copia um arquivo já guardado para outra pasta, com nome novo (UUID); devolve o caminho relativo. */
	public String copiar(String caminhoOrigem, String pastaDestino) {
		Path origem = resolver(caminhoOrigem);
		if (!Files.isRegularFile(origem)) {
			throw new NaoEncontradoException("Arquivo não encontrado.");
		}
		String nome = origem.getFileName().toString();
		int ponto = nome.lastIndexOf('.');
		String extensao = ponto < 0 ? "" : nome.substring(ponto).toLowerCase(Locale.ROOT);
		String caminho = pastaDestino + "/" + UUID.randomUUID() + extensao;
		Path destino = resolver(caminho);
		try {
			Files.createDirectories(destino.getParent());
			Files.copy(origem, destino, StandardCopyOption.REPLACE_EXISTING);
		}
		catch (IOException e) {
			throw new UncheckedIOException("Falha ao copiar o arquivo.", e);
		}
		return caminho;
	}

	/** Caminho absoluto de um arquivo guardado (sempre dentro da pasta de armazenamento). */
	public Path caminhoAbsoluto(String caminho) {
		return resolver(caminho);
	}

	public Resource abrir(String caminho) {
		if (caminho == null || caminho.isBlank()) {
			throw new NaoEncontradoException("Arquivo não encontrado.");
		}
		Path arquivo = resolver(caminho);
		if (!Files.isRegularFile(arquivo)) {
			throw new NaoEncontradoException("Arquivo não encontrado.");
		}
		return new PathResource(arquivo);
	}

	public MediaType tipoDeConteudo(String caminho) {
		return MediaTypeFactory.getMediaType(caminho).orElse(MediaType.APPLICATION_OCTET_STREAM);
	}

	public void apagar(String caminho) {
		if (caminho == null) {
			return;
		}
		try {
			Files.deleteIfExists(resolver(caminho));
		}
		catch (IOException e) {
			throw new UncheckedIOException("Falha ao apagar o arquivo.", e);
		}
	}

	private Path resolver(String caminho) {
		Path resolvido = raiz.resolve(caminho).normalize();
		if (!resolvido.startsWith(raiz) || resolvido.equals(raiz)) {
			throw new IllegalArgumentException("Caminho fora da pasta de armazenamento.");
		}
		return resolvido;
	}

	private static String extensaoDe(String nome) {
		if (nome == null) {
			return "";
		}
		int ponto = nome.lastIndexOf('.');
		return ponto < 0 ? "" : nome.substring(ponto + 1).toLowerCase(Locale.ROOT);
	}

	private static String mimeSemParametros(MultipartFile arquivo) {
		String tipo = arquivo.getContentType();
		if (tipo == null) {
			return "";
		}
		int ponto = tipo.indexOf(';');
		return (ponto < 0 ? tipo : tipo.substring(0, ponto)).trim().toLowerCase(Locale.ROOT);
	}

}
