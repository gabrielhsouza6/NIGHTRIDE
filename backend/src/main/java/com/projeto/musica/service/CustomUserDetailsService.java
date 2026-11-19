package com.projeto.musica.service;

import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.UsuarioRepository;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class CustomUserDetailsService implements UserDetailsService {

    private final UsuarioRepository usuarios;

    @Override
    public UserDetails loadUserByUsername(String login) throws UsernameNotFoundException {
        String chave = login == null ? "" : login.trim().toLowerCase(Locale.ROOT);
        Usuario usuario = usuarios.findByUsernameOrEmail(chave, chave)
                .orElseThrow(() -> new UsernameNotFoundException("Usuário não encontrado."));
        return new User(usuario.getUsername(), usuario.getSenhaHash(), List.of());
    }
}
