package com.projeto.musica.integracao;

import java.util.List;

public record PaginaJamendo(List<FaixaJamendo> faixas, boolean temMais) {
}
