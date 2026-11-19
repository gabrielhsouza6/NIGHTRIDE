package com.projeto.musica.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "usuarios")
@Getter
@Setter
@NoArgsConstructor
public class Usuario {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 30)
    private String username;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(name = "senha_hash", nullable = false)
    private String senhaHash;

    @Column(name = "nome_exibicao", nullable = false, length = 60)
    private String nomeExibicao;

    @Column(length = 300)
    private String bio;

    @Column(name = "foto_path")
    private String fotoPath;

    @Enumerated(EnumType.STRING)
    @Column(name = "instrumento_principal", length = 30)
    private Instrumento instrumentoPrincipal;

    @Column(name = "criado_em", nullable = false)
    private Instant criadoEm;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "seguidores",
            joinColumns = @JoinColumn(name = "seguidor_id"),
            inverseJoinColumns = @JoinColumn(name = "seguido_id"))
    private Set<Usuario> seguindo = new HashSet<>();

    @PrePersist
    void aoCriar() {
        if (criadoEm == null) {
            criadoEm = Instant.now();
        }
    }
}
