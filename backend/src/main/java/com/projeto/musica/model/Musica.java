package com.projeto.musica.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "musicas",
        uniqueConstraints = @UniqueConstraint(columnNames = {"origem", "id_externo"}))
@Getter
@Setter
@NoArgsConstructor
public class Musica {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Origem origem;

    @Column(name = "id_externo", length = 60)
    private String idExterno;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "publicador_id")
    private Usuario publicador;

    @Column(nullable = false, length = 120)
    private String titulo;

    @Column(nullable = false, length = 120)
    private String artista;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Genero genero;

    @Column(name = "duracao_segundos")
    private Integer duracaoSegundos;

    @Column(name = "audio_path")
    private String audioPath;

    @Column(name = "audio_url", length = 1000)
    private String audioUrl;

    @Column(name = "capa_path")
    private String capaPath;

    @Column(name = "capa_url", length = 1000)
    private String capaUrl;

    @Column(name = "video_path")
    private String videoPath;

    @Column(columnDefinition = "TEXT")
    private String letra;

    @Enumerated(EnumType.STRING)
    @Column(name = "letra_origem", length = 20)
    private LetraOrigem letraOrigem;

    @Column(name = "letra_buscada", nullable = false)
    private boolean letraBuscada;

    @Column(name = "permite_download", nullable = false)
    private boolean permiteDownload = true;

    @Column(name = "download_url", length = 1000)
    private String downloadUrl;

    @Column(name = "licenca_url", length = 1000)
    private String licencaUrl;

    @Column(name = "criado_em", nullable = false)
    private Instant criadoEm;

    /** Data de lançamento informada pelo Jamendo; nula nas publicadas (a data delas é {@code criadoEm}). */
    @Column(name = "lancada_em")
    private LocalDate lancadaEm;

    @PrePersist
    void aoCriar() {
        if (criadoEm == null) {
            criadoEm = Instant.now();
        }
    }
}
