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

    /** Letra com tempos (formato LRC, "[mm:ss.cc] verso"), quando a fonte tem. Só o LRCLIB fornece. */
    @Column(name = "letra_sincronizada", columnDefinition = "TEXT")
    private String letraSincronizada;

    /** A busca automática de letra (LetraService) já foi feita, com ou sem resultado. */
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

    /**
     * Etiquetas do som (gêneros, clima, instrumentos) vindas do Jamendo, em minúsculas e separadas por vírgula.
     * Alimentam a recomendação; nulas nas publicadas e nas faixas importadas antes de existirem.
     */
    @Column(length = 500)
    private String etiquetas;

    /** Andamento segundo o Jamendo: verylow, low, medium, high ou veryhigh. Texto livre (sem CHECK no banco). */
    @Column(length = 12)
    private String andamento;

    /** "vocal" ou "instrumental", segundo o Jamendo. */
    @Column(length = 14)
    private String voz;

    /** Data de lançamento informada pelo Jamendo; nula nas publicadas (a data delas é {@code criadoEm}). */
    @Column(name = "lancada_em")
    private LocalDate lancadaEm;

    /** Conta nos números do painel do artista; só faz sentido nas músicas publicadas. */
    @Column(name = "no_painel", nullable = false, columnDefinition = "boolean not null default true")
    private boolean noPainel = true;

    @PrePersist
    void aoCriar() {
        if (criadoEm == null) {
            criadoEm = Instant.now();
        }
    }
}
