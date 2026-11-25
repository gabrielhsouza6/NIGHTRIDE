package com.projeto.musica.repository;

import static org.junit.jupiter.api.Assertions.assertThrows;

import com.projeto.musica.model.Usuario;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;

@DataJpaTest
class UsuarioRepositoryTest {

    @Autowired
    UsuarioRepository repository;

    private Usuario usuario(String username, String email) {
        Usuario u = new Usuario();
        u.setUsername(username);
        u.setEmail(email);
        u.setSenhaHash("hash");
        u.setNomeExibicao("Nome");
        u.setCriadoEm(Instant.now());
        return u;
    }

    @Test
    void usernameDuplicadoViolaRestricaoUnica() {
        repository.saveAndFlush(usuario("ana", "ana@exemplo.com"));
        assertThrows(DataIntegrityViolationException.class,
                () -> repository.saveAndFlush(usuario("ana", "outra@exemplo.com")));
    }

    @Test
    void emailDuplicadoViolaRestricaoUnica() {
        repository.saveAndFlush(usuario("ana", "ana@exemplo.com"));
        assertThrows(DataIntegrityViolationException.class,
                () -> repository.saveAndFlush(usuario("outra", "ana@exemplo.com")));
    }
}
