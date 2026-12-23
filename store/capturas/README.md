# Capturas da loja — como foram feitas (honesto)

Arquivos:

- `captura-pt-1280x800.png` — painel em português após varredura concluída.
- `captura-en-1280x800.png` — painel em inglês, mesma varredura.
- Espanhol: o painel ainda é PT/EN, então não há captura ES de verdade.
  Usar a captura EN na ficha ES ou capturar ao vivo depois que a UI
  ganhar espanhol. Não fingir captura em espanhol.

Como foram geradas: `harness.html` roda o código real da extensão
(`shared.js`, `contentScript.js`, `contentScript.css`) em navegador
headless, com pessoas 100% fictícias ("Ana Exemplo" etc.) e respostas
simuladas da consulta de conexões. Nenhum contato real, nenhuma conta
real, nenhum dado do LinkedIn. A varredura da captura é de verdade
dentro da fixture: 8 perfis, 6 matches — o júnior foi excluído pelo
`-junior` e a designer não bateu com o nicho.

Regerar (na raiz do repo):

```bash
python3 -m http.server 8899 --bind 127.0.0.1 &
brave --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --window-size=1280,800 --virtual-time-budget=40000 \
  --screenshot=store/capturas/captura-pt-1280x800.png \
  "http://127.0.0.1:8899/store/capturas/harness.html?lang=pt"
brave --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --window-size=1280,800 --virtual-time-budget=40000 \
  --screenshot=store/capturas/captura-en-1280x800.png \
  "http://127.0.0.1:8899/store/capturas/harness.html?lang=en"
```

## Roteiro de captura ao vivo (opcional, com o Percio)

Se um dia quiser captura no LinkedIn real, sem expor ninguém:

1. Criar/usar uma conta de teste ou filtrar um nicho sem resultados
   pessoais sensíveis; nunca mostrar nome/foto de contato real.
2. Abrir a extensão, rodar uma varredura curta e pausar na lista.
3. Capturar a janela em 1280×800, conferir pixel a pixel se nenhum
   dado real aparece antes de subir para a loja.
4. Repetir em PT e EN pelo seletor de idioma do painel.
