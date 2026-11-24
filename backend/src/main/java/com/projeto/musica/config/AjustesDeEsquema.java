package com.projeto.musica.config;

import com.projeto.musica.model.LetraOrigem;
import jakarta.persistence.EntityManagerFactory;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Arrays;
import java.util.stream.Collectors;
import javax.sql.DataSource;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.stereotype.Component;

/**
 * Ajustes que o {@code ddl-auto=update} não faz. O Hibernate cria, junto com a tabela, uma restrição CHECK com os
 * valores de cada enum gravado como texto, e nunca mais a atualiza: um valor novo no enum passaria a ser recusado
 * pelo banco. Aqui a restrição de {@code letra_origem} é refeita com os valores atuais de {@link LetraOrigem}.
 *
 * Depende do EntityManagerFactory só para rodar depois que o Hibernate ajustou o esquema, e antes de a API
 * começar a atender.
 */
@Component
class AjustesDeEsquema implements InitializingBean {

    private final DataSource dataSource;

    AjustesDeEsquema(DataSource dataSource, EntityManagerFactory esquemaPronto) {
        this.dataSource = dataSource;
    }

    @Override
    public void afterPropertiesSet() throws SQLException {
        String valores = Arrays.stream(LetraOrigem.values())
                .map(v -> "'" + v.name() + "'")
                .collect(Collectors.joining(", "));
        try (Connection conexao = dataSource.getConnection(); Statement sql = conexao.createStatement()) {
            sql.execute("ALTER TABLE musicas DROP CONSTRAINT IF EXISTS musicas_letra_origem_check");
            sql.execute("ALTER TABLE musicas ADD CONSTRAINT musicas_letra_origem_check CHECK (letra_origem IN ("
                    + valores + "))");
        }
    }
}
