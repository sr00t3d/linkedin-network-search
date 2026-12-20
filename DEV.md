# LinkedIn Networking Search - DEV

Este documento centraliza a especificacao tecnica, o status de implementacao e
as decisoes do projeto. Use este arquivo como fonte unica para acompanhar o
desenvolvimento e atualizar o time.

Ultima atualizacao: February 25, 2026

## Visao geral

O LinkedIn Networking Search e um assistente de prospeccao que opera sobre a
API Voyager do LinkedIn para identificar, filtrar e destacar contatos de alto
valor com base em analise semantica de headlines.

## Arquitetura de endpoints (Voyager API)

Os endpoints abaixo sao os alvos principais mapeados para o Script 2.

| Funcionalidade | Endpoint | Metodo | Detalhe crucial |
| --- | --- | --- | --- |
| Sessao | `/voyager/api/graphql?...voyagerIdentityDashProfiles` | `GET` | Extrai `memberIdentity` do usuario logado. |
| Conexoes | `/voyager/api/relationships/dash/connections` | `GET` | Lista contatos de 1 grau (nome, headline e URN). |
| Sugestoes | `/voyager/api/relationships/dash/itemCollections` | `GET` | Analisa perfis sugeridos na aba **My Network**. |
| Tracking | `/rest/trackObserveApi/trackObserve` | `POST` | Monitorar uso para evitar padroes agressivos de automacao. |

## Sistema de autenticacao (CSRF)

Todas as requisicoes `fetch` para Voyager precisam incluir token CSRF.

- Origem: cookie `JSESSIONID`.
- Header obrigatorio: `csrf-token`.
- Versao de protocolo: `x-restli-protocol-version: 2.0.0`.
- Recomendacao: manter `credentials: "include"` nas chamadas.

## Logica de inteligencia (matcher)

O matcher prioriza resultados por nivel de afinidade com base na headline.

- Match exato (`100`): palavra-chave no inicio da headline ou cargo principal.
- Match parcial (`70`): palavra-chave em subtitulo ou descricao curta.
- Match negativo (`0`): perfil fora do nicho definido.

### Parser de dados

Os dados chegam no array `included`. O parser deve filtrar itens com
`$type = com.linkedin.voyager.dash.identity.profile.Profile` (e variantes
`MiniProfile`, quando aplicavel) para montar os registros.

## Especificacoes de UI/UX

Elementos planejados para a interface do script:

- **Radar search input**: campo na modal para definir a area de networking.
- **Affinity badge**: etiqueta visual (`ALINHADO`) para perfis aderentes.
- **Borda de destaque**: efeito azul neon `#00a0dc` para contatos filtrados.

## Roadmap de implementacao

### Fase 1: Core engine

- [x] Captura dinamica do `csrf-token`.
- [x] Implementacao de `fetch` assincrono para Voyager (`connections`).
- [x] Parser para extracao de nome e headline do `included`.

### Fase 2: UI e destaque

- [x] Injecao do campo de busca na modal.
- [x] Funcao de highlight no DOM nativo do LinkedIn (cards da pagina).
- [x] Affinity badge injetado nos cards nativos (modo Hunter).

### Fase 3: Safety e speed

- [ ] Herdar perfis de velocidade (Slow, Normal, Fast) da base Instagram.
- [ ] Implementar delays randomicos entre paginas.
- [ ] Limitar rate para no maximo 10 requisicoes por minuto.
- [ ] Simular scroll humano para gatilhos naturais de carregamento.

## Seguranca e limites operacionais

- Aplicar rate limiting para reduzir risco de bloqueio temporario.
- Evitar bursts de requests sem interacao do usuario.
- Validar sessao e token antes de iniciar scans longos.
- Tratar falhas HTTP (`401`, `403`, `429`) com mensagens claras na UI.

## Estado atual da implementacao

Implementado no repositorio em February 25, 2026:

- Extensao adaptada para LinkedIn no `background.js`.
- `host_permissions` com suporte a `https://www.linkedin.com/*`.
- Scanner funcional em `contentScript.js` para conexoes Voyager.
- UI basica para nicho + listagem de matches por afinidade.
- Estilo dedicado em `contentScript.css`.
- Fallback automatico para varredura via DOM quando Voyager retorna `400`.
- Indicador visual de modo na UI (`Modo: Voyager` ou `Modo: DOM Fallback`).

## Pendencias tecnicas imediatas

- Dedupe de resultados por `publicIdentifier` para evitar repeticao entre paginas.
- Captura opcional de `memberIdentity` via GraphQL de sessao.
- Modo Hunter (destaque direto nos cards de sugestao).
- Persistencia de filtros e historico em `chrome.storage`.

## Historico de atualizacoes

Use este bloco para manter rastreabilidade do desenvolvimento.

### 2026-02-25

- Criado `DEV.md` com especificacao consolidada do projeto.
- Registrado status inicial do scanner e roadmap em 3 fases.
- Mapeados endpoints Voyager e requisitos de autenticacao CSRF.
- Implementado modo Hunter com destaque de cards nativos no LinkedIn.
- Adicionado badge `ALINHADO` e borda neon `#00a0dc` para matches.
- Adicionado dedupe por `publicIdentifier` no motor de matching.
- Adicionado fallback de scanner por DOM para contas com erro `400` na API Voyager.
- Adicionado indicador de modo de scan na toolbar da extensao.
- Melhorado parser DOM (seletores amplos + fallback por ancestral) para aumentar cobertura de perfis.
- Matcher atualizado com normalizacao de acentos e match parcial mais tolerante.
- Matcher ajustado para reduzir falso positivo (tokenizacao minima e sem fuzzy por prefixo).
- Extracao de nome/headline no fallback DOM mais estrita para evitar texto de UI como resultado.
- Selecionador de link de perfil por score no card para reduzir URLs internas/404.
- Upgrade de UI com KPIs de scan, abas por afinidade e cards com acoes (abrir/copiar link).
- Ordenacao clicavel adicionada (Afinidade e Nome, com asc/desc).
- Hotfix de compatibilidade: destaque no LinkedIn agora usa camada flutuante externa (sem mutar cards React).
- Modo ultra-compatibilidade ativo: destaque apenas manual (sem observer continuo e sem auto-scroll agressivo).
- Rollback de estabilidade: modo `scanner-only` ativo (sem destaque no DOM nativo) para reduzir risco de erro React.
- Rollback aplicado: ordenacao clicavel removida para restaurar comportamento estavel da UI.
- Reativada ordenacao clicavel (Afinidade/Nome) apos limitar execucao a URL suportada.
- Extensao agora direciona automaticamente para `.../mynetwork/network-manager/people-follow/followers/`.
- Auto-carregamento reforcado apos redirect via `background.js` (sem necessidade de segundo clique).
- Cards agora exibem avatar (com fallback de iniciais).
- Adicionado mini-CRM local: status por contato + nota persistidos em `chrome.storage`.
- UI alinhada ao padrao do projeto base: links no header (Site/GitHub/Colaborar) e menu de acoes rapidas.
- Acoes rapidas atuais: export CSV, export JSON, copiar links visiveis, limpar notas visiveis, resetar status visiveis.
- Compactacao visual aplicada para maior densidade: fontes menores, cards mais baixos, toolbar/summary reduzidos e lista com mais area util.
- Acoes e botoes receberam icones e labels curtos para leitura rapida no fluxo de prospeccao.

## Como atualizar este arquivo

Quando houver nova entrega:

1. Atualize `Ultima atualizacao` no topo.
2. Marque checkboxes do roadmap.
3. Acrescente uma entrada no `Historico de atualizacoes` com data ISO.
4. Registre riscos novos em `Seguranca e limites operacionais`.
