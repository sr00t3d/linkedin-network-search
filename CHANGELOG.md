# Changelog — LinkedIn Networking Search

## Versão 0.3.0 (22 de dezembro de 2026)

Organização local de verdade, sem nenhum toque novo na sua conta:
nada de mensagem, convite ou ação em seu nome — só o mini-CRM
ficou mais capaz, tudo guardado no seu navegador.

- **Tags coloridas** por contato (até 8, cor estável por tag),
  com filtro por tag na lista. Tags entram na exportação CSV/JSON
  e no backup.
- **Lembrete de follow-up com data**: o contato entra na fila
  "Ação hoje" no vencimento — vencidos primeiro, depois os de
  hoje. Sem notificação externa: a fila aparece ao abrir o painel.
- **Buscas salvas**: salve nicho + modo com nome ("DevOps BR",
  "cPanel") e execute com um clique. Execução continua manual,
  sem agendamento e sem varredura automática.
- **Ações em lote locais**: selecione vários resultados e aplique
  status/tag de uma vez, ou exporte só os selecionados em CSV.
  É organização local; nada é feito na sua conta do LinkedIn.
- **Importação do Connections.csv oficial**: o arquivo que o
  próprio LinkedIn entrega nas configurações enriquece o mini-CRM
  (nome, URL e data de conexão), sem apagar status/notas/tags e
  sem varrer nada. Ressalva honesta: o arquivo oficial não traz
  e-mail, empresa nem cargo, então só isso é importado.
- **Novos e mudaram desde a última varredura**: cada busca guarda
  um retrato local dos matches; na próxima varredura da mesma
  busca, quem é novo e quem mudou de headline vem marcado na
  lista. Quem sumiu não é anunciado, porque resultado parcial
  não prova saída.
- Backup agora é versão 2 (status, notas, tags, lembretes e
  buscas salvas); backup da 0.2.0 continua importável, e seus
  status/notas existentes são preservados na atualização.

## Versão 0.2.0 (20 de dezembro de 2026)

Relançamento profissional: mesma ideia, acabamento de produto.

### Leitura que não depende de contrato interno

- A varredura da Rede agora lê primeiro os perfis da própria página,
  rolando com calma (teto de 500 perfis, parada quando não surgem
  perfis novos, aviso honesto se parar no teto). A consulta direta
  interna virou complemento opcional, só quando a página rende pouco:
  se o LinkedIn mudar o contrato dela, a varredura conclui com a
  leitura da página, sem erro na sua cara.
- Resultados progressivos: o painel abre na hora, mesmo com a
  página ainda carregando, e os matches aparecem conforme a leitura
  avança — contadores ao vivo, novos resultados entrando no fim da
  lista sem embaralhar o que você está vendo. Botão **Parar**
  durante a varredura mantém tudo que já foi lido como resultado
  parcial válido (dá para organizar e exportar); a ordenação por
  afinidade entra ao concluir ou parar. Rede grande não é mais
  espera cega até o fim.
- Painel reabre sozinho ao trocar entre Rede e Mercado pelos botões
  do painel, já no modo certo, com o nicho preservado e varrendo
  naquele modo sem precisar clicar de novo. A abertura é imediata ao
  chegar na página, sem esperar o carregamento completo dela.
- Completude honesta: a varredura lê o total que a própria página
  exibe (ex.: seguidores/conexões) e, se a lista parar de carregar
  antes de cobrir esse total (ou o teto de 500), o resultado se
  declara parcial com os números — incompleto nunca se apresenta
  como completo. Antes de encerrar, ela espera mais, tenta o outro
  contêiner de rolagem e relê o fim da lista, sempre em ritmo
  humano. E o dono da conta não aparece mais como lead: uma vez por
  sessão do painel, a extensão pergunta ao LinkedIn quem é você (o
  mesmo endereço `/in/me` que o navegador usa, contando no teto de
  consultas e sem guardar nada), com as fontes da própria página
  (navegação, foto do topo, card lateral, dados embutidos) como
  reserva; sem identificação nenhuma, ninguém é excluído por chute.
  O diagnóstico registra se essa consulta foi tentada e o status
  dela, sem nenhum dado pessoal. Se a resposta vier sem o endereço
  do perfil, a extensão lê o endereço canônico da própria resposta
  (com teto de tamanho, descartando o resto). Se ainda assim não
  identificar você, ela faz uma segunda consulta de identidade à
  sua própria sessão (o mesmo tipo de consulta interna que a
  página já faz), também uma vez por sessão, contando no mesmo
  teto, com o corpo lido sob teto e descartado — nada sai do seu
  navegador e nenhum dado pessoal entra no diagnóstico, que
  registra só se cada consulta foi tentada, o status dela e se as
  fontes estavam presentes. A leitura da Rede começa do topo da
  lista, para a cobertura não depender de onde a página estava
  rolada, e o resultado parcial diz o motivo em linguagem simples
  (lista que parou de carregar, limite de segurança ou busca que
  parou de responder).
- Diagnóstico sobrevive à navegação (guardado localmente, sem dado
  de contato) e toda saída de erro deixa um status final claro.
- Leitura em ritmo de gente, sem espera à toa: a rolagem espera os
  cards novos aparecerem em vez de dormir um tempo fixo, com piso
  de 800–1.200 ms entre rolagens e passo um pouco maior. Nada de
  consultas em paralelo nem de acelerar além do ritmo de leitura
  rápida — proteger sua conta vale mais que ganhar segundos. Se o
  LinkedIn pedir pausa (limite/bloqueio), a varredura para na hora
  e mantém o que já foi lido. Identificador interno opaco não
  aparece mais na lista, só o slug legível do perfil.

### Segurança da sua conta

- Pausa com variação entre todas as páginas da varredura da Rede
  (antes era rajada sem pausa) e teto de 20 consultas por minuto
  valendo para Rede, Mercado e enriquecimento de nomes.
- Aviso visível e honesto quando a varredura para no teto
  (500 perfis na Rede, 12–14 páginas no Mercado): você sabe
  que parte ficou de fora, em vez de receber resultado parcial calado.
- Descrição da loja alinhada ao comportamento real da extensão.
- Endurecimento anti-ban: teto por varredura de 500 perfis (antes
  1.000) e pausa obrigatória entre varreduras — 15 minutos depois
  de varredura grande (300+ perfis) ou Mercado completo, guardada
  no navegador para trocar de modo não contornar. Se o LinkedIn
  sinalizar limite (429/403) ou mostrar verificação/captcha, a
  varredura para na hora, mantém o parcial e a pausa vira 24
  horas: repetir depois de aviso é o que coloca a conta em risco.
  O guia de primeiro uso e as fichas pedem uso ocasional, sem
  emendar varreduras e com Mercado moderado. Isso reduz o risco
  para sua conta; não promete que leitura automatizada seja
  oficialmente permitida.

### Uso no dia a dia

- Clique no ícone não sequestra mais sua aba: fora das páginas
  suportadas, abre uma aba nova. Segundo clique fecha/abre o painel.
- Falha ao abrir agora mostra aviso no ícone, em vez de silêncio.
- Erros em linguagem simples, dizendo o que fazer.
- Guia rápido de primeiro uso dentro do painel.
- Foto de perfil nas linhas dos dois modos (a mesma URL pública que
  a página já mostra; nada é baixado nem guardado), com inicial como
  reserva quando não há foto. Nome de exibição real em vez do
  endereço do perfil quando o card o traz.
- Busca avançada do nicho: vírgula separa alternativas (OU) e
  `-termo` exclui. Ex.: `devops, sre -junior`.
- Backup do mini-CRM: exportar e importar status e notas em JSON.
- Botão de diagnóstico que copia um relatório sem dado de contato.
- Pedido de avaliação uma única vez, após a primeira varredura
  concluída com resultado.
- Painel compacto com a lista dominando: cabeçalho numa fileira,
  contadores numa fileira só, progresso numa linha e filtros junto
  da Ação hoje (que abre como painel flutuante). A lista de
  resultados fica com o resto da tela e rola sozinha — várias
  linhas visíveis de uma vez, inclusive em notebook baixo. O guia
  de primeiro uso, dispensado com "Entendi", não volta a cada
  recarregamento; quem já concluiu uma varredura também não o vê
  de novo.
- Texto de presença do card ("O status está off-line" e afins em
  PT/EN/ES) nunca mais aparece como nome da pessoa: vale o nome
  real do card ou, sem ele, o endereço do perfil formatado.

### Engenharia e presença

- Helpers puros em `shared.js`, testados com `node --test` (36 testes).
- CI no GitHub Actions: sintaxe, testes, validação de manifest/locales
  e geração dos pacotes como artefato.
- Build reproduzível gerando zip limpo para Chrome/Edge e variante
  Firefox (event page, id do Gecko, coleta de dados: nenhuma).
- Nome e descrição em português, inglês e espanhol (`_locales`).
- Versão exibida lida do manifest, sem duplicação manual.
- README de verdade em inglês e português; devlog virou este changelog.

## Versão 0.1.0 (25 de fevereiro de 2026)

Primeira baseline funcional focada em colocar o scanner para rodar de ponta a
ponta no LinkedIn.

Entregas desta fase:

- Overlay principal da extensão injetado no LinkedIn.
- Campo de nicho e score de afinidade por headline.
- Renderização da lista de leads com ações por linha.
- Workflow de status e nota por contato.
- Primeiras ações rápidas (exportação e cópia).
- Tratamento inicial de contexto de página e redirecionamento.

## Versão 0.1.1 (26 de fevereiro de 2026)

Versão de estabilização com foco em confiabilidade, compactação da UI,
segurança de URL, bilinguismo e produtividade operacional.

### Scanner e coleta

- Fluxo de dois contextos:
  - **Rede** (`/mynetwork/.../followers/`)
  - **Mercado** (`/search/results/people/...`)
- Fallback DOM reforçado para sessões com `400` no Voyager.
- Mais passes de varredura para reduzir resultados parciais.
- Barra de progresso com texto de execução em tempo real.
- Melhorias de parsing para layouts dinâmicos/ofuscados do LinkedIn.
- Melhor extração de cards no modo mercado.

### Identidade de lead e confiabilidade de perfil

- Tratamento de identificadores opacos (`ACo...`) sem slug público direto.
- Fluxo de resolução de nome com cache para contatos sem nome inicial.
- Normalização de URL de perfil com fallback para URL de busca.
- Validação rígida de segurança de URL (`https` + host LinkedIn) antes de
  abrir/copiar links.

### UI/UX

- Modal reestruturada para layout mais compacto e foco em lista.
- Avatar na linha do lead.
- Hover e densidade visual melhorados nos cards.
- Prévia de nota no card e rótulo **Editar nota** quando existir nota.
- Feedback visual no botão de copiar link.
- Modal de nota customizada com blur de fundo.
- Botões de navegação rápida entre **Rede** e **Mercado**.

### Produtividade

- Menu de ações rápidas com:
  - Exportar CSV
  - Exportar JSON
  - Copiar links visíveis
  - Limpar notas visíveis
  - Resetar status visíveis
- Mini dashboard com:
  - Matches
  - Escaneados
  - Taxa de match
  - Tempo
  - Visíveis
  - Novos/Repetidos
- Fila **Ação hoje** para priorização de follow-up.

### Internacionalização

- UI bilíngue PT/EN em labels e mensagens principais.
- Preferência manual de idioma persistida em `chrome.storage.local`.
- Ajustes de escrita em português (por exemplo, `ações`).

### Manifesto e pacote

- Versão da extensão atualizada para `0.1.1`.
- Badge de versão da UI atualizado para `0.1.1`.
- Permissões de host do Instagram removidas.
- Escopo de host mantido apenas para LinkedIn:
  - `https://www.linkedin.com/*`
- Artefato de backup `contentScript.js.bak` removido do pacote.

### Resumo de segurança

Varredura estática de segurança concluída no código da extensão:

- Nenhum achado crítico de XSS/RCE no fluxo atual.
- Navegação/cópia de links protegida por validação de URL segura.
- Campos renderizados na UI passam por escaping na composição HTML.

Riscos residuais de baixo impacto:

- Notas e status ficam em texto plano no storage local.
- Varreduras agressivas podem acionar proteções anti-automação do LinkedIn.
