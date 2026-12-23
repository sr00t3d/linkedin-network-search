# Ficha da loja — Português (Brasil)

## Nome (máx. 45 caracteres)

LinkedIn Networking Search — triagem

## Resumo (máx. 132 caracteres)

Ache conexões pelo cargo, organize com tags, status e lembretes. Grátis, sem assinatura, sem senha e 100% local.

## Descrição longa

Você já tem as pessoas certas na sua rede do LinkedIn. O problema é achar
quem é quem no meio de centenas de conexões, sem rolar a tela por uma hora.

O LinkedIn Networking Search resolve isso: digite um nicho, por exemplo
`devops, sre -junior`, e a extensão varre suas conexões (ou a busca de
pessoas), pontua cada cargo contra o nicho e entrega uma lista organizada
para você trabalhar de verdade.

O que você ganha:

- **Lista priorizada** por afinidade (0–100%), sem abrir perfil por perfil.
- **Busca do seu jeito**: vírgula separa alternativas (OU) e `-termo`
  exclui quem não interessa, como júnior, estágio ou qualquer palavra.
- **Mini-CRM no painel**: status por contato (Novo, Contatado, Follow-up,
  Qualificado), nota pessoal, **tags coloridas com filtro**, **lembrete
  de follow-up com data** alimentando a fila "Ação hoje" por vencimento
  (vencidos primeiro) e **ações em lote locais** (status/tag/exportar
  selecionados — organização no seu navegador, nada na sua conta).
- **Buscas salvas** com nome, executadas com um clique manual.
- **Importação do Connections.csv oficial** do LinkedIn para enriquecer
  o mini-CRM sem varrer nada (nome, URL e data de conexão; o arquivo
  oficial não traz e-mail, empresa nem cargo).
- **Novos e mudaram**: a mesma busca executada de novo marca quem é
  novo e quem mudou de headline desde a última varredura.
- **Exportação** em CSV e JSON, cópia de links e backup completo
  (status, notas, tags, lembretes, buscas salvas) em arquivo.
- **Grátis, sem assinatura, sem senha e sem conta**: nada para assinar,
  nenhum perfil para criar.
- **100% local**: pontuação, status, notas, tags e lembretes ficam só no seu navegador.
  Nenhum dado é enviado para servidor nenhum — não existe servidor.
- **Código aberto** (Apache-2.0): qualquer pessoa pode auditar o que a
  extensão faz.

Como funciona, sem letra miúda: a extensão lê apenas o que a sua própria
sessão logada no LinkedIn já pode ver: primeiro os perfis da própria
página, rolando com calma. A consulta interna que o próprio LinkedIn usa
só entra como complemento opcional quando a página rende pouco — se ela
falhar, a varredura conclui com a leitura da página. Pausas entre páginas
e teto de 20 consultas por minuto para não sobrecarregar sua conta. Uma
vez por sessão do painel, a extensão pergunta ao LinkedIn quem é você
(o mesmo endereço `/in/me` do navegador), para você não aparecer como
lead de si mesmo; se isso não identificar você, ela faz mais uma
consulta de identidade à sua própria sessão. As duas contam no mesmo
teto e nada sai do seu navegador. Uma varredura lê até
500 perfis (Rede) ou 12–14 páginas de resultado (Mercado) e avisa
claramente quando o resultado é parcial — nesse teto ou quando a lista
para de carregar antes de cobrir o total que a página mostra. Os resultados aparecem conforme a
leitura avança, com contadores ao vivo, e o botão Parar mantém o que
já apareceu como resultado parcial — rede grande não é espera cega.

Uso responsável, imposto pela extensão para proteger sua conta:
depois de uma varredura grande (300+ perfis) ou de um Mercado
completo, ela espera 15 minutos antes da próxima; se o LinkedIn
sinalizar limite ou mostrar verificação/captcha, ela para na hora
e espera 24 horas. Varra de vez em quando, sem emendar varreduras,
e use o Mercado com moderação.

O que ela nunca faz: enviar mensagens, convites de conexão ou qualquer
ação em seu nome. Você decide quem abordar; ela só organiza a lista.

Instale, clique no ícone, digite o nicho e ache quem você procurava.

## Categoria sugerida

Ferramentas / Produtividade (Chrome: "Tools"; Edge: "Productivity";
Firefox: "Other" ou categoria de ferramentas, conforme o formulário).

## Propósito único (single purpose)

Triar e organizar contatos do LinkedIn por palavra-chave no cargo,
com status, notas, tags, lembretes e exportação, tudo localmente.

## Justificativas de permissão

- **scripting**: mostrar o painel da extensão sobre a página do LinkedIn
  quando o usuário clica no ícone. Sem isso não há interface.
- **storage**: guardar localmente status, notas, tags, lembretes, buscas salvas e preferências
  (`chrome.storage.local`). Nada sai do navegador.
- **host `https://www.linkedin.com/*`**: ler, na sessão do próprio
  usuário, as conexões e resultados de busca que ele já pode ver, e
  mostrar o painel nessas páginas. Nenhum outro site é acessado.

## Privacidade e suporte

- Política de privacidade: https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html
- Página do projeto: https://perciocastelo.com.br/projetos/br/linkedin-network-search.html
- Suporte: contato@perciocastelo.com.br
- Código-fonte: https://github.com/sr00t3d/linkedin-network-search

## Declaração de dados (formulários das lojas)

- Coleta de dados: **nenhuma**. Sem telemetria, sem analytics, sem servidor.
- Dados pessoais tratados só localmente: nome/cargo/URL pública dos perfis
  visíveis na sessão do usuário e a organização (status, notas, tags,
  lembretes) que ele mesmo escreve.
- Venda ou compartilhamento de dados: nenhum.

## Novidades da versão 0.3.0 (texto para a loja)

Organização local: tags coloridas com filtro, lembrete de follow-up
com data na fila Ação hoje (vencidos primeiro), buscas salvas com
execução manual, ações em lote locais, importação do Connections.csv
oficial (nome, URL e data — o arquivo não traz e-mail/empresa/cargo)
e marcação de quem é novo ou mudou de headline desde a última
varredura da mesma busca. Tudo no seu navegador, sem ação na conta.

## Novidades da versão 0.2.0 (texto para a loja)

Relançamento profissional: pausas de segurança entre páginas e teto de
consultas por minuto, aviso honesto quando a varredura para no limite,
busca avançada com alternativas e exclusões (`devops, sre -junior`),
backup de status/notas, guia de primeiro uso, erros em linguagem simples
e nome/descrição em português, inglês e espanhol.

## Aviso

Extensão independente, sem afiliação com o LinkedIn ou a Microsoft.
LinkedIn é marca de seus respectivos donos.
