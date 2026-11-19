package com.projeto.musica.service;

import com.projeto.musica.dto.RegistroRequest;
import com.projeto.musica.dto.UsuarioResponse;
import com.projeto.musica.exception.ConflitoException;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.UsuarioRepository;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UsuarioService {

    private final UsuarioRepository usuarios;
    private final PasswordEncoder encoder;

    @Transactional
    public UsuarioResponse registrar(RegistroRequest req) {
        String username = req.username().trim().toLowerCase(Locale.ROOT);
        String email = req.email().trim().toLowerCase(Locale.ROOT);
        if (usuarios.existsByUsername(username)) {
            throw new ConflitoException("username", "Este nome de usuário já está em uso.");
        }
        if (usuarios.existsByEmail(email)) {
            throw new ConflitoException("email", "Este e-mail já está cadastrado.");
        }
        Usuario usuario = new Usuario();
        usuario.setUsername(username);
        usuario.setEmail(email);
        usuario.setNomeExibicao(req.nomeExibicao().trim());
        usuario.setSenhaHash(encoder.encode(req.senha()));
        try {
            return paraResponse(usuarios.saveAndFlush(usuario));
        } catch (DataIntegrityViolationException e) {
            throw new ConflitoException("username", "Este nome de usuário já está em uso.");
        }
    }

    @Transactional(readOnly = true)
    public UsuarioResponse buscarResponse(Long id) {
        return paraResponse(usuarios.findById(id)
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado.")));
    }

    @Transactional(readOnly = true)
    public Usuario buscarPorLogin(String login) {
        String chave = login == null ? "" : login.trim().toLowerCase(Locale.ROOT);
        return usuarios.findByUsernameOrEmail(chave, chave)
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
    }

    public static UsuarioResponse paraResponse(Usuario u) {
        return new UsuarioResponse(u.getId(), u.getUsername(), u.getNomeExibicao(), u.getInstrumentoPrincipal());
    }
}
