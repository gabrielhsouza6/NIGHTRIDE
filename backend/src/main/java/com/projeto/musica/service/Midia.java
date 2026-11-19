package com.projeto.musica.service;

import com.projeto.musica.integracao.StreamExterno;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;

public sealed interface Midia permits Midia.Local, Midia.Externa {

    record Local(Resource recurso, MediaType tipo) implements Midia {
    }

    record Externa(StreamExterno stream) implements Midia {
    }
}
