# Privacy / Privacidade

## English

Health Wrapped is a static website. It has no backend, no analytics and no third-party scripts or fonts.

- **Your file stays on your device.** The `.zip` or `.xml` you choose is read by a Web Worker in your browser. It is never uploaded.
- **No network requests.** The page sets this Content Security Policy: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; worker-src 'self' blob:; connect-src 'none'`. `connect-src 'none'` blocks fetch, XMLHttpRequest, WebSocket and sendBeacon. Fonts are self-hosted.
- **No storage.** The app does not use cookies, localStorage, sessionStorage or IndexedDB. Reloading or closing the tab clears the data.
- **Optional name on the poster** is used only to draw the PNG in memory.
- **Ignored data:** clinical/medical records, detailed heart-rate samples and GPS routes are skipped by the parser.
- **Downloads** (PNG poster, JSON summary) are created locally with `blob:` URLs.
- **Links** to GitHub open only if you click them.

## Português

O Health Wrapped é um site estático. Não tem backend, analytics nem scripts ou fontes de terceiros.

- **Seu arquivo fica no seu aparelho.** O `.zip` ou `.xml` escolhido é lido por um Web Worker no seu navegador. Ele nunca é enviado.
- **Sem requisições de rede.** A página define a política de segurança acima. `connect-src 'none'` bloqueia fetch, XMLHttpRequest, WebSocket e sendBeacon. As fontes são hospedadas no próprio site.
- **Sem armazenamento.** O app não usa cookies, localStorage, sessionStorage nem IndexedDB. Recarregar ou fechar a aba apaga os dados.
- **O nome opcional no pôster** serve só para desenhar o PNG na memória.
- **Dados ignorados:** registros clínicos/médicos, batimentos detalhados e rotas de GPS são pulados pelo leitor.
- **Downloads** (pôster PNG, resumo JSON) são criados localmente com URLs `blob:`.
- **Links** para o GitHub só abrem se você clicar.
