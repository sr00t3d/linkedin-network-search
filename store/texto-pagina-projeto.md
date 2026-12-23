# Texto para a página de projeto do site (passar ao FIXSITE)

Substitui o texto genérico atual de
`/projetos/br/linkedin-network-search.html` e
`/projetos/en/linkedin-network-search.html`. Não editar o site a partir
daqui; este arquivo é a entrega para o chat dono do site.

---

## PT — LinkedIn Networking Search

Extensão de navegador que acha as pessoas certas na sua rede do LinkedIn
sem você rolar a tela por uma hora.

Você digita um nicho — `devops, sre -junior` — e ela varre suas conexões
(ou a busca de pessoas), pontua cada cargo contra o nicho e entrega uma
lista organizada para trabalhar: status por contato, notas, fila do dia
e exportação em CSV/JSON, com backup de status e notas em arquivo.

Grátis, sem assinatura, sem senha, 100% local e código aberto. Nada sai do
seu navegador: sem conta, sem servidor, sem rastreamento. Ela nunca envia
mensagens nem convites em seu nome; lê só o que a sua sessão logada já
pode ver — primeiro os perfis da própria página; a consulta interna do
LinkedIn só complementa quando a página rende pouco e, se falhar, a
varredura conclui com a leitura da página. Pausas entre páginas e teto
de consultas por minuto para proteger sua conta. Uma vez por sessão do
painel, ela pergunta ao LinkedIn quem é você (o endereço `/in/me` do
navegador), para você não aparecer como lead de si mesmo; se isso não
identificar você, ela faz mais uma consulta de identidade à sua
própria sessão, contando no mesmo teto e sem nada sair do navegador.
Cada varredura lê até 500 perfis e, depois de uma varredura grande
ou Mercado completo, a extensão espera 15 minutos antes da próxima;
se o LinkedIn sinalizar limite ou verificação, para na hora e
espera 24 horas — uso ocasional, sem emendar varreduras.

- Instalar: https://chromewebstore.google.com/detail/linkedin-networking-searc/blmbbckkbmapidbgapalcgkcmdiblbml
- Código-fonte: https://github.com/sr00t3d/linkedin-network-search
- Privacidade: https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html

Capturas sugeridas: `store/capturas/captura-pt-1280x800.png` do repo
(dados fictícios, nenhum contato real).

---

## EN — LinkedIn Networking Search

Browser extension that finds the right people in your LinkedIn network
without an hour of scrolling.

Type a niche — `devops, sre -junior` — and it scans your connections (or
people search), scores every headline against the niche, and gives you an
organized list to work: status per contact, notes, a today queue, and
CSV/JSON export, with status and notes backup to a file.

Free, no subscription, no password, 100% local, and open source. Nothing leaves
your browser: no account, no server, no tracking. It never sends messages
or connection requests on your behalf; it reads only what your signed-in
session can already see, with pauses between pages and a per-minute
request cap to protect your account. Once per panel session it asks
LinkedIn who you are (your browser's `/in/me` address), so you never
show up as your own lead; if that does not identify you, it makes one
more identity request to your own session, counting in the same cap,
with nothing leaving your browser. Each scan reads up to 500 profiles
and, after a large scan or a full Market scan, the extension waits
15 minutes before the next one; if LinkedIn signals a limit or
verification, it stops at once and waits 24 hours — occasional use,
without chaining scans.

- Install: https://chromewebstore.google.com/detail/linkedin-networking-searc/blmbbckkbmapidbgapalcgkcmdiblbml
- Source code: https://github.com/sr00t3d/linkedin-network-search
- Privacy: https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html

Suggested screenshot: `store/capturas/captura-en-1280x800.png` from the
repo (fictitious data, no real contacts).
