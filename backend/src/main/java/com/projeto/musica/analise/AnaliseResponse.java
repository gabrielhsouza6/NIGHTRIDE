package com.projeto.musica.analise;

import java.util.List;

public record AnaliseResponse(EstadoAnalise estado, int posicaoNaFila, double progresso, double segundosOuvidos,
		double duracao, List<PalavraOuvida> palavras, String idioma, String mensagemErro) {
}
