package com.projeto.musica.controller;

import com.projeto.musica.dto.OpcaoResponse;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Instrumento;
import java.util.Arrays;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OpcoesController {

    @GetMapping("/api/generos")
    public List<OpcaoResponse> generos() {
        return Arrays.stream(Genero.values()).map(g -> new OpcaoResponse(g.name(), g.getRotulo())).toList();
    }

    @GetMapping("/api/instrumentos")
    public List<OpcaoResponse> instrumentos() {
        return Arrays.stream(Instrumento.values()).map(i -> new OpcaoResponse(i.name(), i.getRotulo())).toList();
    }
}
