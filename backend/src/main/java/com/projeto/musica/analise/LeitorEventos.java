package com.projeto.musica.analise;

import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Acumula o estado descrito pelas linhas JSON do script. Não é thread-safe: quem usa sincroniza. */
public class LeitorEventos {

	private static final Logger log = LoggerFactory.getLogger(LeitorEventos.class);
	private static final ObjectMapper JSON = new ObjectMapper();

	private static final int MAX_LINHAS_NAO_JSON = 20;

	private final java.util.ArrayDeque<String> naoJson = new java.util.ArrayDeque<>();
	private double duracao;
	private double segundos;
	private final List<PalavraOuvida> palavras = new ArrayList<>();
	private String idioma;
	private String erro;
	private boolean terminou;

	/** Aplica uma linha; qualquer coisa que não seja um evento JSON válido é ignorada. */
	public void processar(String linha) {
		if (linha == null || linha.isBlank()) {
			return;
		}
		try {
			JsonNode no = JSON.readTree(linha);
			if (no == null || !no.isObject()) {
				ignorar(linha);
				return;
			}
			switch (no.path("tipo").asString("")) {
				case "inicio" -> duracao = no.path("duracao").asDouble(0);
				case "progresso" -> {
					segundos = no.path("segundos").asDouble(segundos);
					for (JsonNode p : no.path("palavras")) {
						palavras.add(new PalavraOuvida(p.path("texto").asString(""), p.path("inicio").asDouble(0),
								p.path("fim").asDouble(0)));
					}
				}
				case "fim" -> {
					idioma = no.path("idioma").asString(null);
					terminou = true;
				}
				case "erro" -> erro = no.path("mensagem").asString("");
				default -> log.debug("Evento desconhecido do reconhecimento: {}", linha);
			}
		}
		catch (RuntimeException e) {
			ignorar(linha);
		}
	}

	/** Linha que não é evento (em geral a saída de erro do Python): guarda as últimas para o log de uma falha. */
	private void ignorar(String linha) {
		log.debug("Linha ignorada do reconhecimento: {}", linha);
		if (naoJson.size() == MAX_LINHAS_NAO_JSON) {
			naoJson.removeFirst();
		}
		naoJson.addLast(linha);
	}

	/** As últimas linhas que não eram eventos JSON (no máximo 20). */
	public List<String> linhasNaoJson() {
		return List.copyOf(naoJson);
	}

	public double duracao() {
		return duracao;
	}

	public double segundos() {
		return segundos;
	}

	public List<PalavraOuvida> palavras() {
		return List.copyOf(palavras);
	}

	public String idioma() {
		return idioma;
	}

	/** Mensagem do evento de erro, ou null se não houve. */
	public String erro() {
		return erro;
	}

	public boolean terminou() {
		return terminou;
	}
}
