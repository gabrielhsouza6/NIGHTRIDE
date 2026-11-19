package com.projeto.musica.integracao;

import java.io.InputStream;
import org.springframework.http.HttpHeaders;

/** Resposta aberta do Jamendo. Quem recebe é responsável por fechar o {@code corpo}. */
public record StreamExterno(int status, HttpHeaders cabecalhos, InputStream corpo) {
}
