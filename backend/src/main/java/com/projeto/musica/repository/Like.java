package com.projeto.musica.repository;

/** Neutraliza os curingas do LIKE para que o termo digitado case literalmente. */
final class Like {

    private Like() {
    }

    /** Escapa a barra invertida, o porcentual e o sublinhado com barra invertida; usar com {@code escape '\'}. */
    static String escapar(String termo) {
        if (termo == null) {
            return "";
        }
        return termo.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
