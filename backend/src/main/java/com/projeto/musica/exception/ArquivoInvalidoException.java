package com.projeto.musica.exception;

public class ArquivoInvalidoException extends RuntimeException {

    private final String campo;

    public ArquivoInvalidoException(String mensagem) {
        this(null, mensagem);
    }

    public ArquivoInvalidoException(String campo, String mensagem) {
        super(mensagem);
        this.campo = campo;
    }

    public String getCampo() {
        return campo;
    }
}
