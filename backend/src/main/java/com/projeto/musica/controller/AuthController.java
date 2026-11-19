package com.projeto.musica.controller;

import com.projeto.musica.dto.ErroResponse;
import com.projeto.musica.dto.LoginResponse;
import com.projeto.musica.exception.NaoEncontradoException;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import com.projeto.musica.dto.RegistroRequest;
import com.projeto.musica.dto.TokenGerado;
import com.projeto.musica.dto.UsuarioResponse;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.service.TokenService;
import com.projeto.musica.service.UsuarioService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final UsuarioService usuarios;
    private final TokenService tokens;

    @PostMapping("/registrar")
    @ResponseStatus(HttpStatus.CREATED)
    public UsuarioResponse registrar(@Valid @RequestBody RegistroRequest req) {
        return usuarios.registrar(req);
    }

    @PostMapping("/login")
    public LoginResponse login(Authentication authentication) {
        Usuario usuario = usuarios.buscarPorLogin(authentication.getName());
        TokenGerado token = tokens.gerar(usuario);
        return new LoginResponse(token.token(), token.expiraEm(), UsuarioService.paraResponse(usuario));
    }

    @GetMapping("/eu")
    public ResponseEntity<?> eu(@AuthenticationPrincipal Jwt jwt) {
        try {
            return ResponseEntity.ok(usuarios.buscarResponse(Autenticacao.idDe(jwt)));
        } catch (NaoEncontradoException e) {
            // token válido de um usuário que não existe mais (ex.: banco recriado)
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(new ErroResponse(401, "Não autenticado",
                    "Entre na sua conta para continuar.", Map.of()));
        }
    }
}
