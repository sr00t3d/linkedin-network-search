# LinkedIn Networking Search

[EN](README.md)

![Licença](https://img.shields.io/github/license/sr00t3d/linkedin-network-search) ![Javascript](https://img.shields.io/badge/language-javascript-green.svg)

<img width="700" src="linkedin-network-search-cover.webp" />

LinkedIn Networking Search é uma extensão Chrome para prospecção e
networking no LinkedIn com base em palavra-chave na headline.

Ela varre sua rede ou o mercado, calcula afinidade dos perfis e entrega um
painel operacional para triagem, status e notas de follow-up.

Versão atual: `0.1.1`

## Links do projeto

- Página do projeto: https://perciocastelo.com.br/projetos/linkedin-network-search.html
- Post no blog: https://perciocastelo.com.br/blog/increase-your-linkedin-network-easy.html
- Site: https://perciocastelo.com.br/
- GitHub: https://github.com/sr00t3d/linkedin-network-search
- Apoio/Doação: https://perciocastelo.com.br/doar.html

## O que a extensão faz

A extensão ajuda você a encontrar perfis alinhados ao seu nicho por meio de
match semântico da headline e score de afinidade.

Funcionalidades principais:

- Dois contextos de operação:
  - **Rede**: fluxo em seguidores/conexões.
  - **Mercado**: fluxo em resultados de busca de pessoas.
- Score de afinidade (`0-100`) por palavra-chave.
- Lista compacta de leads com avatar, nome, headline, origem e ações.
- Workflow de relacionamento por contato:
  - `Novo`, `Contatado`, `Follow-up`, `Qualificado`.
  - Notas por contato com modal próprio.
- Operações de sessão:
  - Exportar CSV e JSON.
  - Copiar links visíveis.
  - Limpar notas visíveis.
  - Resetar status visíveis.
- Ordenação e filtros para triagem rápida.
- Barra de progresso e mini dashboard:
  - Matches, escaneados, taxa de match, tempo, novos e repetidos.
- Fila de ação (“Ação hoje”) para priorização de follow-up.
- UI bilíngue PT/EN com preferência persistida.

## URLs suportadas

Use a extensão em uma destas páginas:

- Modo Rede:
  - `https://www.linkedin.com/mynetwork/network-manager/people-follow/followers/`
- Modo Mercado:
  - `https://www.linkedin.com/search/results/people/?origin=FACETED_SEARCH&network=%5B%22S%22%2C%22O%22%5D`

Se você abrir em outra URL do LinkedIn, os botões de modo ajudam a navegar
para a rota correta.

## Installation (modo usuário)

Acesse em: https://chromewebstore.google.com/detail/blmbbckkbmapidbgapalcgkcmdiblbml

## Instalação (modo desenvolvedor)

Para instalar pela pasta do projeto:

1. Abra `chrome://extensions/`.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação**.
4. Selecione a pasta do projeto.
5. Abra o LinkedIn e execute a extensão.

## Fluxo de uso recomendado

Use este fluxo no dia a dia:

1. Abra o LinkedIn no modo **Rede** ou **Mercado**.
2. Abra o painel da extensão.
3. Digite seu nicho (por exemplo: `talent`, `recruiter`, `cybersecurity`).
4. Clique em **Buscar Network**.
5. Revise os leads ordenados por afinidade.
6. Atualize status e notas conforme a sua prospecção.
7. Exporte ou copie links quando necessário.

## Abordagem técnica

A coleta usa estratégia híbrida:

- Tenta Voyager/API quando disponível.
- Usa fallback por DOM quando houver bloqueio/instabilidade de endpoint.
- Normaliza URLs de perfil antes de abrir/copiar.
- Valida segurança de navegação (host e protocolo).

## Privacidade e dados

A extensão salva dados operacionais localmente em `chrome.storage.local`:

- Preferências de UI (por exemplo, idioma e último nicho).
- Metadados de contato (status e nota).

Não existe backend obrigatório para operação local da extensão.

## Limitações

Como o LinkedIn renderiza e pagina de forma dinâmica, o comportamento pode
variar por conta/layout. O fallback por DOM existe para manter a varredura
funcional quando a API não responde como esperado.

## Próximos passos

Roadmap recomendado após `0.1.1`:

1. Adicionar smoke tests automatizados para parsing de Rede e Mercado.
2. Melhorar diagnóstico de sessão para cargas parciais.
3. Adicionar opção de criptografia de notas locais.