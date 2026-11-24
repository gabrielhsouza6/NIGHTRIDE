package com.projeto.musica.service;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * O cálculo da recomendação, sem banco nem rede (o RecomendacaoService junta os dados e chama aqui).
 *
 * 1. Perfil: o que as músicas recém-tocadas (sementes, as mais novas pesam mais) e o histórico do ouvinte têm em
 *    comum: gêneros, artistas, etiquetas do som (clima, instrumentos), andamento e voz.
 * 2. Nota de cada candidata: o quanto ela se parece com o perfil, mais o "quem ouviu estas também ouviu" (coescuta)
 *    e um pouco de popularidade.
 * 3. Escolha com variedade (relevância marginal máxima): cada nova escolhida perde pontos por se parecer demais com
 *    as já escolhidas, para a fila não virar cinco músicas do mesmo artista.
 */
final class Recomendador {

    /**
     * Pesos da nota. Somam 1: a nota fica entre 0 e 1. A coescuta pesa quase como o gênero: vem de gente de verdade
     * que ouviu as mesmas músicas e é o que faz a sugestão sair do óbvio (outro gênero que combina).
     */
    private static final double PESO_GENERO = 0.26;
    private static final double PESO_ETIQUETAS = 0.22;
    private static final double PESO_ARTISTA = 0.10;
    private static final double PESO_ANDAMENTO = 0.07;
    private static final double PESO_VOZ = 0.05;
    private static final double PESO_COESCUTA = 0.25;
    private static final double PESO_POPULARIDADE = 0.05;

    /** Parte do perfil que vem das sementes quando também há histórico. */
    private static final double PARTE_SEMENTES = 0.75;
    /** Cada semente mais antiga pesa 80% da seguinte. */
    private static final double DECAIMENTO_SEMENTES = 0.8;
    /** Quanto a semelhança com uma já escolhida tira da nota. */
    private static final double PENA_REPETICAO = 0.35;
    /** Mesmo artista da última tocada: tira um pouco, para não emendar o mesmo artista. */
    private static final double PENA_MESMO_ARTISTA_SEGUIDO = 0.1;

    private static final List<String> ANDAMENTOS = List.of("verylow", "low", "medium", "high", "veryhigh");

    private Recomendador() {
    }

    /** O que se compara de uma música. */
    record Traco(long id, Genero genero, String artista, Set<String> etiquetas, Integer andamento, String voz) {

        static Traco de(Musica m) {
            Set<String> etiquetas = m.getEtiquetas() == null || m.getEtiquetas().isBlank() ? Set.of()
                    : Arrays.stream(m.getEtiquetas().split(",")).map(String::trim).filter(s -> !s.isEmpty())
                            .collect(Collectors.toUnmodifiableSet());
            int andamento = m.getAndamento() == null ? -1 : ANDAMENTOS.indexOf(m.getAndamento().toLowerCase(Locale.ROOT));
            String voz = m.getVoz() == null ? null : m.getVoz().toLowerCase(Locale.ROOT);
            return new Traco(m.getId(), m.getGenero(), normalizar(m.getArtista()), etiquetas,
                    andamento < 0 ? null : andamento, voz);
        }
    }

    /** Uma candidata com os sinais que não dependem do perfil, já em 0..1. */
    record Candidata(Traco traco, double coescuta, double popularidade) {
    }

    record Escolhida(long id, double nota) {
    }

    static final class Perfil {
        final Map<Genero, Double> generos = new HashMap<>();
        final Map<String, Double> artistas = new HashMap<>();
        final Map<String, Double> etiquetas = new HashMap<>();
        final Map<String, Double> vozes = new HashMap<>();
        Double andamento;
        double normaEtiquetas;
        String ultimoArtista;
        boolean vazio = true;
    }

    /** Sementes em ordem de reprodução (a mais recente por último); histórico em qualquer ordem. */
    static Perfil perfil(List<Traco> sementes, List<Traco> historico) {
        Perfil p = new Perfil();
        if (sementes.isEmpty() && historico.isEmpty()) {
            return p;
        }
        p.vazio = false;
        double parteSementes = sementes.isEmpty() ? 0 : historico.isEmpty() ? 1 : PARTE_SEMENTES;

        double[] pesos = new double[sementes.size()];
        double soma = 0;
        for (int i = 0; i < sementes.size(); i++) {
            pesos[i] = Math.pow(DECAIMENTO_SEMENTES, sementes.size() - 1 - i);
            soma += pesos[i];
        }
        Acumulador acc = new Acumulador(p);
        for (int i = 0; i < sementes.size(); i++) {
            acc.somar(sementes.get(i), parteSementes * pesos[i] / soma);
        }
        for (Traco t : historico) {
            acc.somar(t, (1 - parteSementes) / historico.size());
        }
        acc.fechar();
        if (!sementes.isEmpty()) {
            p.ultimoArtista = sementes.get(sementes.size() - 1).artista();
        }
        return p;
    }

    /** Nota de 0 a 1: semelhança com o perfil, coescuta e popularidade. */
    static double nota(Perfil p, Candidata c) {
        Traco t = c.traco();
        double genero = p.generos.getOrDefault(t.genero(), 0.0) * (t.genero() == Genero.OUTRO ? 0.5 : 1);
        double etiquetas = 0;
        if (p.normaEtiquetas > 0 && !t.etiquetas().isEmpty()) {
            double produto = 0;
            for (String e : t.etiquetas()) {
                produto += p.etiquetas.getOrDefault(e, 0.0);
            }
            etiquetas = produto / (p.normaEtiquetas * Math.sqrt(t.etiquetas().size()));
        }
        double artista = p.artistas.getOrDefault(t.artista(), 0.0);
        double andamento = p.andamento != null && t.andamento() != null
                ? 1 - Math.abs(p.andamento - t.andamento()) / (ANDAMENTOS.size() - 1) : 0;
        double voz = t.voz() == null ? 0 : p.vozes.getOrDefault(t.voz(), 0.0);
        return PESO_GENERO * genero + PESO_ETIQUETAS * etiquetas + PESO_ARTISTA * artista
                + PESO_ANDAMENTO * andamento + PESO_VOZ * voz
                + PESO_COESCUTA * c.coescuta() + PESO_POPULARIDADE * c.popularidade();
    }

    /** As {@code quantidade} melhores, com variedade. Empate: id menor primeiro (resultado estável). */
    static List<Escolhida> escolher(Perfil p, List<Candidata> candidatas, int quantidade) {
        Map<Long, Double> notas = new HashMap<>();
        for (Candidata c : candidatas) {
            notas.put(c.traco().id(), nota(p, c));
        }
        List<Candidata> restantes = new ArrayList<>(candidatas);
        restantes.sort(Comparator.comparingLong(c -> c.traco().id()));
        List<Candidata> escolhidas = new ArrayList<>();
        List<Escolhida> resultado = new ArrayList<>();
        while (resultado.size() < quantidade && !restantes.isEmpty()) {
            Candidata melhor = null;
            double melhorValor = Double.NEGATIVE_INFINITY;
            for (Candidata c : restantes) {
                double valor = notas.get(c.traco().id()) - PENA_REPETICAO * semelhancaMaxima(c.traco(), escolhidas);
                if (p.ultimoArtista != null && p.ultimoArtista.equals(c.traco().artista())) {
                    valor -= PENA_MESMO_ARTISTA_SEGUIDO;
                }
                if (valor > melhorValor) {
                    melhorValor = valor;
                    melhor = c;
                }
            }
            restantes.remove(melhor);
            escolhidas.add(melhor);
            resultado.add(new Escolhida(melhor.traco().id(), notas.get(melhor.traco().id())));
        }
        return resultado;
    }

    private static double semelhancaMaxima(Traco t, List<Candidata> escolhidas) {
        double maior = 0;
        for (Candidata e : escolhidas) {
            Traco o = e.traco();
            double s = (t.artista().equals(o.artista()) ? 0.7 : 0) + (t.genero() == o.genero() ? 0.15 : 0)
                    + 0.3 * jaccard(t.etiquetas(), o.etiquetas());
            maior = Math.max(maior, Math.min(1, s));
        }
        return maior;
    }

    private static double jaccard(Set<String> a, Set<String> b) {
        if (a.isEmpty() || b.isEmpty()) {
            return 0;
        }
        Set<String> uniao = new HashSet<>(a);
        uniao.addAll(b);
        int comuns = 0;
        for (String e : a) {
            if (b.contains(e)) {
                comuns++;
            }
        }
        return (double) comuns / uniao.size();
    }

    static String normalizar(String artista) {
        return artista == null ? "" : artista.trim().toLowerCase(Locale.ROOT);
    }

    /** Soma os traços com pesos e normaliza no fim. */
    private static final class Acumulador {
        private final Perfil p;
        private double pesoEtiquetado;
        private double pesoAndamento;
        private double somaAndamento;
        private double pesoVoz;

        Acumulador(Perfil p) {
            this.p = p;
        }

        void somar(Traco t, double peso) {
            p.generos.merge(t.genero(), peso, Double::sum);
            p.artistas.merge(t.artista(), peso, Double::sum);
            if (!t.etiquetas().isEmpty()) {
                pesoEtiquetado += peso;
                for (String e : t.etiquetas()) {
                    p.etiquetas.merge(e, peso, Double::sum);
                }
            }
            if (t.andamento() != null) {
                pesoAndamento += peso;
                somaAndamento += peso * t.andamento();
            }
            if (t.voz() != null) {
                pesoVoz += peso;
                p.vozes.merge(t.voz(), peso, Double::sum);
            }
        }

        void fechar() {
            if (pesoEtiquetado > 0) {
                p.etiquetas.replaceAll((e, v) -> v / pesoEtiquetado);
                p.normaEtiquetas = Math.sqrt(p.etiquetas.values().stream().mapToDouble(v -> v * v).sum());
            }
            if (pesoVoz > 0) {
                p.vozes.replaceAll((v, x) -> x / pesoVoz);
            }
            p.andamento = pesoAndamento > 0 ? somaAndamento / pesoAndamento : null;
        }
    }
}
