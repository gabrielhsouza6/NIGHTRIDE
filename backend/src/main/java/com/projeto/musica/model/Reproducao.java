package com.projeto.musica.model;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "reproducoes")
@Getter
@Setter
@NoArgsConstructor
public class Reproducao {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "musica_id", nullable = false)
    private Musica musica;

    @Column(name = "tocada_em", nullable = false)
    private Instant tocadaEm;

    @Column(nullable = false, columnDefinition = "boolean not null default false")
    private boolean completa;

    @PrePersist
    void aoCriar() {
        if (tocadaEm == null) {
            tocadaEm = Instant.now();
        }
    }
}
