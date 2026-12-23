# LinkedIn Networking Search — DEV

Documento técnico do projeto. Última atualização: 20/12/2026 (v0.2.0).

## Visão geral

Extensão de navegador (Manifest V3) que tria contatos do LinkedIn por
palavra-chave na headline, com score de afinidade, mini-CRM local
(status + nota), fila "Ação hoje" e exportação CSV/JSON/backup.
100% local: nenhum servidor, nenhuma telemetria, sem senha.

Publicada na Chrome Web Store:
<https://chromewebstore.google.com/detail/linkedin-networking-searc/blmbbckkbmapidbgapalcgkcmdiblbml>
(ID `blmbbckkbmapidbgapalcgkcmdiblbml`). Pacotes de Edge e Firefox são
gerados pelo mesmo build; submissão é manual, com aprovação do dono.

## Arquitetura

| Arquivo | Papel |
| --- | --- |
| `background.js` | Service worker (Chrome/Edge) ou event page (Firefox). Abre/alterna o painel sem sequestrar a aba, badge de erro em falha de injeção. |
| `shared.js` | Helpers puros testados: matcher/score, parser de consulta (OU + `-exclusão`), escape, validação de URL, backup, jitter e teto de consultas. Global `LNSShared` no navegador, `module.exports` no Node. |
| `contentScript.js` | Painel injetado + scanners Rede/Mercado/DOM. Delega os helpers ao `shared.js` (cópias locais só como reserva). |
| `contentScript.css` | Estilos do painel, prefixo `lns-`. |
| `_locales/{pt_BR,en,es}` | Nome e descrição da loja por idioma. UI do painel é PT/EN. |
| `tests/*.test.mjs` | Testes com `node --test`, sem dependências (23). |
| `build.js` | Gera `dist/*.zip` Chrome/Edge e Firefox (só runtime). |
| `scripts/validate.mjs` | Valida manifest, locales, versões e arquivos. |
| `store/` | Fichas PT/EN/ES, checklists de submissão, roteiro de capturas. |

## Como a leitura funciona (transparente)

- **Rede** (inversão de dependência, 20/12/2026): caminho principal é
  a leitura da página — cards ancorados em links `/in/<id>`, rolagem
  automática com jitter, teto de 500 perfis e parada sem perfis
  novos. O endpoint interno
  (`/voyager/api/relationships/dash/connections`, CSRF da sessão) é só
  acelerador opcional quando a página rende menos de 200 perfis:
  uma tentativa por página, falha invisível ao usuário (registrada no
  diagnóstico persistido, sem dado de contato), 401/403/429 param as
  consultas diretas na sessão e a leitura da página conclui mesmo
  assim.
- **Mercado**: busca de pessoas do próprio LinkedIn (2º/3º grau),
  lendo o HTML retornado e os dados embutidos na página.
- Nenhuma ação é executada em nome do usuário: sem mensagens, sem
  convites, sem cliques automáticos em perfis.

## Segurança e limites operacionais

- Pausa com variação entre páginas em todos os scanners e teto de
  **20 consultas/minuto** (janela deslizante) cobrindo Rede, Mercado
  e enriquecimento de nomes.
- Tetos por varredura com aviso visível ao usuário: 500 perfis
  (Rede), 12–14 páginas (Mercado).
- Cooldown anti-ban persistido (`lns_cooldown_v1`): varredura com
  300+ perfis ou Mercado completo => 15 min antes da próxima;
  sinal 429/403 ou verificação/captcha detectado na página =>
  parada imediata com parcial preservado e 24 h de pausa. Trocar
  de modo/fechar painel não contorna (relê do storage).
- Permissões mínimas: `scripting` + `storage`, host só
  `https://www.linkedin.com/*`. Sem `eval`, sem código remoto.
- Links de perfil validados (https + host LinkedIn) antes de abrir/copiar.
- Backup importado é saneado (chave, status, tamanho da nota) antes
  de entrar no storage.
- Notas e status ficam em texto plano no `chrome.storage.local`
  (risco residual conhecido; criptografia opcional segue no roadmap).

## Roadmap

### Fase 1: Core engine — feita (0.1.0)
- [x] CSRF da sessão, fetch assíncrono, parser de conexões.
- [x] Matcher por headline com score de afinidade.

### Fase 2: UI e destaque — feita (0.1.1)
- [x] Painel com lista, KPIs, fila Ação hoje, mini-CRM, exportações.
- [x] Destaque nos cards nativos desativado de propósito (estabilidade
  do React do LinkedIn); painel é a interface oficial.

### Fase 3: Safety e speed — feita (0.2.0)
- [x] Delays com variação entre páginas em todos os scanners.
- [x] Teto de 20 consultas/minuto com janela deslizante.
- [x] Aviso honesto de truncamento ao bater nos tetos.
- [ ] Perfis de velocidade (Lento/Normal/Rápido) — só se houver demanda.

### Próximos candidatos
- [ ] Criptografia opcional das notas.
- [ ] Smoke test ao vivo assistido a cada mudança grande do LinkedIn.
- [ ] Filtro por empresa/localização e busca dentro das notas.
- [ ] UI em espanhol (hoje a ficha é ES, o painel é PT/EN).

## Comandos

```bash
npm run check     # sintaxe
npm test          # testes unitários
npm run validate  # manifest + locales
npm run build     # dist/ Chrome/Edge + Firefox
```

CI (`.github/workflows/ci.yml`) roda os quatro e sobe os zips como artefato.

## Ao entregar uma versão

1. Atualizar `version` no `manifest.json` **e** no `package.json`.
2. Entrada nova no `CHANGELOG.md` e nos textos de `store/`.
3. `npm run check && npm test && npm run validate && npm run build`.
4. Commit + push. Submissão às lojas é manual e aprovada pelo dono.
