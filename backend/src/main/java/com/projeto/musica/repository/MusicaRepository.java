package com.projeto.musica.repository;

import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MusicaRepository extends JpaRepository<Musica, Long>, MusicaRepositoryCustom {
    Optional<Musica> findByOrigemAndIdExterno(Origem origem, String idExterno);
}
