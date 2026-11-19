# Fluxo: compartilhar

**Ciclo 3.** Compartilhar uma música fora da plataforma por link.

```mermaid
flowchart TD
    U["Botão Compartilhar"] --> N{"navigator.share<br/>existe?"}
    N -->|sim| S["menu nativo do sistema<br/>(WhatsApp, Instagram, e-mail...)"]
    N -->|não| C["copia o link<br/>aviso: 'Link copiado'"]
    S --> L["Quem recebe abre<br/>/musica/{id}"]
    C --> L
    L --> P["Página pública:<br/>ouvir, ver letra e créditos"]
    P -->|"favoritar, playlist, baixar"| E["pede login e volta à música"]
```

## Regras

- Link: `{origem do frontend}/musica/{id}`. Texto compartilhado: "{título} — {artista}".
- Sem integração com APIs de outras redes: o menu nativo do sistema (`navigator.share`) cobre WhatsApp, Instagram e afins no celular; no computador, copia para a área de transferência (`navigator.clipboard.writeText`).
- A página `/musica/:id` funciona sem login, usando as rotas públicas (`GET /api/musicas/{id}`, `/audio`, `/capa`, `/letra`, `/materiais`). O visitante ouve a música, mas não registra reprodução.
- Ações que exigem conta levam a `/entrar` e, depois do login, voltam para a música.
- Música apagada: a página mostra "Esta música não está mais disponível."

## Testes mínimos

- `GET /api/musicas/{id}` sem token → 200 com `favorita` ausente.
- Componente de compartilhar: com `navigator.share` simulado chama o share; sem ele, copia e mostra o aviso.
