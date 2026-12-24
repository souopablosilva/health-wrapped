# Health Wrapped

[English version](README.md)

Retrospectiva anual dos seus treinos do Apple Saúde: 10 stories verticais 9:16, um pôster 1080×1920 para compartilhar (PNG) e um relatório anual completo. Tudo roda no seu navegador. Seu arquivo exportado nunca é enviado para um servidor.

> **Requisito:** este app depende da **exportação manual dos dados do Apple Saúde** (o arquivo `.zip` ou o `exportar.xml` gerado no app Saúde do iPhone). Não há login, sincronização automática nem integração direta com Apple Saúde, Apple Watch ou Fitness+. Quer testar antes? Use **Ver demonstração** para navegar com dados fictícios.

![Página inicial com dados fictícios de demonstração](docs/screenshots/landing-1280.png)

## O que tem

- **Stories 9:16**: capa, números do ano, constância, modalidades, mês de pico, seu relógio, ano a ano, arquétipo, recordes da temporada e o personalizador do pôster.
- **Pôster 1080×1920 em PNG**: tema escuro ou claro, mostrar ou ocultar calorias e comparação anual, primeiro nome opcional (fica no seu aparelho). Baixe ou compartilhe pela folha de compartilhamento do celular, quando disponível.
- **Relatório anual**: indicadores, comparação com o ano anterior, mapa de 365 dias, mês a mês, dia da semana × hora, modalidades, passos, auditoria de transparência e duplicados, e lista de treinos com busca.
- **Bilíngue**: pt-BR e inglês, com troca de idioma; o idioma fica em `?lang=pt|en`.
- **Demonstração**: "Ver demonstração" usa um conjunto fictício de dois anos, marcado como demonstração.

## Como exportar do Apple Saúde

1. Abra o app **Saúde** no iPhone e toque na sua foto (canto superior direito).
2. Toque em **Exportar todos os dados de saúde** e confirme.
3. Salve o `.zip` (por exemplo, em Arquivos) e escolha esse arquivo no site. Também dá para escolher o `exportar.xml` que está dentro dele.

O arquivo pode ter centenas de MB. Ele é lido no seu aparelho e pode levar alguns segundos.

## Privacidade

- O ZIP é descompactado e lido em um Web Worker dentro do seu navegador.
- A política de segurança de conteúdo inclui `connect-src 'none'`, então a página não consegue fazer requisições de rede (fetch, XHR, WebSocket, beacon).
- Nada é salvo em cookies, localStorage ou IndexedDB. Fechar a aba apaga os dados.
- Registros médicos e clínicos (`export_cda.xml`, arquivos clínicos), batimentos detalhados e rotas de GPS são ignorados.

Veja [PRIVACY.md](PRIVACY.md).

## Como os números são calculados

- **Datas locais**: horários como `2026-03-01 23:30:00 -0300` mantêm o dia e a hora locais, então um treino tarde da noite fica no dia em que aconteceu.
- **Treinos duplicados**: o mesmo treino costuma ser salvo pelo Apple Watch e por um app de terceiros. Dois treinos que se sobrepõem em pelo menos 50% do mais curto contam como duplicados. Fica a fonte nativa da Apple (Apple Watch / Fitness+); em empate, fica o registro com mais dados (energia, distância, batimentos). Cada remoção é contada e aparece por par de fontes em "Como calculamos seus números".
- **Energia ativa, minutos de exercício e anéis**: vêm do `ActivitySummary` diário (os anéis oficiais do relógio) quando ele cobre pelo menos 14 dias; senão, da energia dos treinos.
- **Passos e distância**: as fontes (Watch, iPhone, outros apps) não são somadas. Usamos a fonte com mais dias cobertos (empate: Apple Watch, depois iPhone). Se fontes bem cobertas divergem em mais de 20%, o relatório mostra um aviso.
- **Fitness+**: as sessões aparecem como "Fitness+"; a Apple não exporta o nome das aulas nem dos instrutores.
- **Ano a ano**: aparece quando o ano anterior tem pelo menos 5 treinos ou 14 dias ativos.
- **Arquétipo**: um entre seis (Constante, Explorador, Resistência, Madrugador, Potência, Equilibrado), escolhido por regras fixas, com quatro atributos de 0 a 100: constância, volume, variedade e intensidade.

Detalhes: [docs/arquitetura.md](docs/arquitetura.md).

## Rodar localmente com Docker

Jeito recomendado para testar o app sem instalar Node.js no seu computador:

```bash
git clone https://github.com/souopablosilva/health-wrapped.git
cd health-wrapped
docker compose up --build
```

Abra `http://localhost:8080` no navegador. Clique em **Ver demonstração** (dados fictícios) ou escolha o `.zip` do Apple Saúde. Para parar, pressione `Ctrl+C` (ou rode `docker compose down`).

## Desenvolvimento

Precisa de Node.js 22 ou mais recente.

```bash
npm ci
npm run dev          # http://localhost:4321
npm run typecheck
npm test             # testes unitários (vitest)
npm run build        # site estático em dist/
npm run fixtures     # ZIP sintético de teste em tests/fixtures/generated/
npm run test:e2e     # gera, serve dist/ e roda o Playwright (precisa de: npx playwright install chromium)
```

O `scripts/make-fixture.ts` gera exportações sintéticas do Apple Saúde (pastas e arquivos com nomes localizados, treinos sobrepostos, fontes de passos divergentes). Não há dados reais de saúde neste repositório.

## Publicação

O site é estático (`dist/`) e **não é publicado por padrão**.

- **GitHub Pages**: gere com `BASE_PATH=/health-wrapped/ npm run build` e publique `dist/`. Há um workflow manual em `.github/workflows/pages.yml` (rode pela aba Actions depois de ativar o Pages com a fonte "GitHub Actions").
- **Vercel / Netlify / Cloudflare Pages**: comando de build `npm run build`, pasta de saída `dist`.
- Para enviar a CSP também como cabeçalho HTTP, copie a política da tag `<meta>` em `src/pages/index.astro`.

## Estrutura

```
src/types/health.ts        schema versionado (schemaVersion: 1)
src/parser/streaming-xml.ts leitor de XML em streaming (sem DOM, sem o XML inteiro na memória)
src/parser/dedup.ts        deduplicação, ActivitySummary, fontes de passos
src/parser/analytics.ts    agregação anual, sequências, arquétipos
src/parser/pipeline.ts     ZIP em streaming (fflate) -> leitura -> dedup -> análise
src/parser/worker.ts       entrada do Web Worker
src/data/demo.ts           dados fictícios da demonstração
src/state/url.ts           dono único do estado na URL
src/components/            interface Preact (início, stories, relatório)
src/lib/poster.ts          pôster em Canvas 2D e compartilhar/baixar
```

## Aviso

Projeto independente de código aberto, sem vínculo com a Apple Inc. Apple, Apple Watch e Fitness+ são marcas da Apple Inc.

## Licença

[MIT](LICENSE)
