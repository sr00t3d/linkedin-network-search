# Checklists de submissão — LinkedIn Networking Search 0.2.0

Nada aqui foi submetido. Submissão é manual, com aprovação do Percio,
reaproveitando as contas já criadas para a Who Follows Me?.

Pacotes gerados por `npm run build` (pasta `dist/`, ignorada pelo git):

- Chrome/Edge: `dist/linkedin-network-search-v0.2.0.zip`
- Firefox: `dist/linkedin-network-search-firefox-v0.2.0.zip`
- Manifest Firefox gerado para inspeção: `dist/manifest-firefox.json`

Antes de qualquer submissão:

- [ ] `npm run check && npm test && npm run validate && npm run build`
- [ ] Teste ao vivo no LinkedIn real (Rede e Mercado) com o pacote novo
      carregado como extensão descompactada.
- [ ] Conferir capturas em `store/capturas/` (PT/EN prontas, dados
      fictícios; ES usa a captura EN ou captura ao vivo).

## Chrome Web Store (atualização da ficha existente)

Conta: a mesma da Who Follows Me?. Item existente:
`blmbbckkbmapidbgapalcgkcmdiblbml`
(https://chromewebstore.google.com/detail/linkedin-networking-searc/blmbbckkbmapidbgapalcgkcmdiblbml)

- [ ] Console do desenvolvedor > item LinkedIn Networking Search > Pacote:
      enviar `dist/linkedin-network-search-v0.2.0.zip`.
- [ ] Ficha da loja: colar nome/resumo/descrição de `store/ficha-pt.md`,
      `store/ficha-en.md` e `store/ficha-es.md` nos idiomas pt-BR, en, es.
- [ ] Capturas 1280×800: `store/capturas/captura-pt-1280x800.png` (pt-BR),
      `captura-en-1280x800.png` (en; reaproveitar no es ou capturar ao vivo).
- [ ] Categoria: Ferramentas (Tools). Idioma principal: português (Brasil).
- [ ] Privacidade: propósito único e justificativas de permissão dos
      arquivos de ficha; coleta de dados: nenhuma; política:
      https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html
- [ ] Site do desenvolvedor / página inicial:
      https://perciocastelo.com.br/projetos/br/linkedin-network-search.html
- [ ] E-mail de suporte: contato@perciocastelo.com.br
- [ ] Enviar para análise e aguardar. Ao aprovar: conferir ficha pública,
      avisar SEO e REDE SOCIAL (textos em `store/avisos-pos-publicacao.md`).

## Microsoft Edge Add-ons (ficha nova)

Conta: Partner Center já criada para a Who Follows Me?
(distribuidor Percio Castelo, conta pessoal).

- [ ] Partner Center > Microsoft Edge > Create new extension:
      enviar o mesmo `dist/linkedin-network-search-v0.2.0.zip`.
- [ ] Disponibilidade: pública, todos os mercados (como na Who Follows Me?).
- [ ] Listagens PT/EN/ES com os textos de `store/ficha-*.md` e as capturas.
- [ ] Privacidade: mesma URL e declaração de coleta nenhuma.
- [ ] Enviar à certificação. Ao publicar: conferir ficha e avisar
      SEO/REDE SOCIAL.

## Mozilla Add-ons / AMO (ficha nova)

Conta: Mozilla já criada no contato@ com 2FA (a da Who Follows Me?).

- [ ] addons.mozilla.org > Submit a New Add-on: enviar
      `dist/linkedin-network-search-firefox-v0.2.0.zip`
      (event page, gecko id `linkedin-network-search@perciocastelo.com.br`,
      coleta de dados declarada: nenhuma).
- [ ] Listagem PT/EN/ES com os textos de `store/ficha-*.md` e as capturas.
- [ ] Notas para o revisor: extensão 100% local, sem servidor; lê apenas
      a sessão do próprio usuário no LinkedIn; código aberto no GitHub.
      Build reproduzível com `npm run build` (sem minificação).
- [ ] Enviar à revisão. Ao aprovar: conferir ficha e avisar SEO/REDE SOCIAL.

## Depois de publicar (qualquer loja)

- [ ] Atualizar README/página do projeto com os links novos das lojas.
- [ ] Avisar os chats SEO e REDE SOCIAL com os textos prontos.
- [ ] Registrar versão, data e links no CHANGELOG e na memória.
