# LinkedIn Networking Search

Ache as pessoas certas na sua rede do LinkedIn sem rolar a tela por uma hora.

Digite um nicho — `devops, sre -junior` — e a extensão varre suas conexões
(ou a busca de pessoas), pontua cada headline contra o nicho e entrega uma
lista organizada para trabalhar de verdade: status, notas, fila do dia e
exportação em CSV/JSON.

**Grátis, sem assinatura, sem senha, 100% local e código aberto.**
Nada sai do seu navegador. Sem conta, sem servidor, sem rastreamento.

[Instalar na Chrome Web Store](https://chromewebstore.google.com/detail/linkedin-networking-searc/blmbbckkbmapidbgapalcgkcmdiblbml) ·
[Página do projeto](https://perciocastelo.com.br/projetos/br/linkedin-network-search.html) ·
[Privacidade](https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html) ·
[English](README.md)

## Como funciona

1. Clique no ícone da extensão. O painel abre na página de conexões
   (**Rede**) ou na busca de pessoas (**Mercado**), em aba nova se precisar.
2. Digite o nicho. Vírgula separa alternativas (OU) e `-termo` exclui:
   `recrutador, talent acquisition -estagio`.
3. Clique em **Buscar Network**. Os resultados aparecem conforme a
   leitura avança, com contadores ao vivo; o botão **Parar** mantém
   o que já apareceu como resultado parcial. Ao concluir ou parar,
   a lista ordena por afinidade (0–100%).
4. Trabalhe a lista: avance o status de cada contato
   (Novo → Contatado → Follow-up → Qualificado), anote, copie links de
   perfil, exporte CSV/JSON ou faça backup de status e notas em arquivo.

## O que ela não faz

Limites honestos, de propósito:

- Nunca envia mensagem, convite de conexão nem nada em seu nome.
- Lê só o que a sua própria sessão logada no LinkedIn já pode ver:
  primeiro os perfis da própria página, rolando com calma. Só quando a
  página rende pouco ela tenta o mesmo endpoint interno que o próprio
  LinkedIn usa, como complemento opcional — se falhar, a varredura
  conclui com o que a página deu. Pausas entre páginas e teto de 20
  consultas por minuto o tempo todo. Uma vez por sessão do painel, ela
  também pergunta ao LinkedIn quem é você (o mesmo endereço `/in/me`
  que o navegador usa), para você não aparecer como lead de si mesmo;
  se isso não identificar você, ela faz mais uma consulta de identidade
  à sua própria sessão. As duas contam no mesmo teto, as respostas
  nunca saem do seu navegador e o seu endereço de perfil fica só na
  memória enquanto o painel está aberto.
- Uma varredura lê até 500 perfis (Rede) ou 12–14 páginas de
  resultado (Mercado) e avisa claramente quando o resultado é
  parcial — no teto ou quando a lista para de carregar antes de
  cobrir o total que a própria página mostra. Incompleto nunca se
  apresenta como completo.
- Uso responsável, imposto pela extensão: depois de varredura
  grande (300+ perfis) ou Mercado completo, ela espera 15 minutos
  antes da próxima; se o LinkedIn sinalizar limite ou mostrar
  verificação/captcha, para na hora e espera 24 horas. Varra de
  vez em quando, sem emendar varreduras, e use o Mercado com
  moderação. Isso reduz o risco para sua conta; não torna a
  leitura automatizada oficialmente permitida.
- Status e notas ficam no armazenamento local do navegador. Exporte o
  backup se for trocar de computador.
- Sem afiliação com o LinkedIn ou a Microsoft.

## Privacidade

Tudo roda local: pontuação, status e notas ficam no
`chrome.storage.local`. A extensão fala só com `linkedin.com`, pede duas
permissões (`scripting` para mostrar o painel, `storage` para guardar
suas notas) e não envia nada para servidor nenhum — não existe servidor.
Política completa:
<https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html>

## Desenvolvimento

Sem dependências. Node 24+ para testes e empacotamento.

```bash
npm run check     # checagem de sintaxe
npm test          # testes unitários (node --test)
npm run validate  # estrutura do manifest e dos locales
npm run build     # dist/*.zip para Chrome/Edge e Firefox
```

- `shared.js` — helpers puros (matcher, consulta, validação de backup,
  teto de consultas), compartilhados entre navegador e testes.
- `contentScript.js` / `contentScript.css` — o painel injetado no LinkedIn.
- `background.js` — abre/alterna o painel, sem sequestrar sua aba.
- `store/` — textos das fichas (PT/EN/ES) e checklists de submissão.

## Licença

Apache-2.0. Feito por [Percio Castelo](https://perciocastelo.com.br).

## Novidades da 0.3.0

Tags coloridas com filtro, lembrete de follow-up com data na fila
"Ação hoje", buscas salvas (execução manual), ações em lote locais,
importação do Connections.csv oficial (nome, URL e data de conexão;
o arquivo não traz e-mail/empresa/cargo) e marcação de novos/mudou
de headline desde a última varredura da mesma busca. Tudo local.
