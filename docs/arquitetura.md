# Arquitetura

## Contexto

```
Problema: quem usa Apple Watch/iPhone quer uma retrospectiva anual dos treinos, bonita e compartilhável,
          sem entregar dados de saúde a um servidor e sem pagar por retrospectivas fechadas.
Usuários: pessoas com iPhone que exportam o app Saúde; carga = 1 arquivo por visita, processado no aparelho.
Dados: exportação do Apple Saúde (.zip com export.xml / exportar.xml / exportation.xml, XML de dezenas a ~900 MB descompactado).
Restrições: site estático, código aberto (MIT), bilíngue pt-BR/en, mobile-first, privacidade verificável.
Fora de escopo: contas, sincronização, servidor, dados clínicos, sono, nomes de aulas do Fitness+.
Suposição: navegadores com Web Worker, Streams e Canvas (Safari iOS 15+, Chrome, Firefox atuais).
```

## Atributos de qualidade

| Atributo | Meta verificável | Como medir |
|---|---|---|
| Privacidade | 0 requisições fora da origem; CSP com `connect-src 'none'`; nenhum armazenamento persistente | E2E Playwright registra todas as requisições e falha se alguma não for localhost/data/blob |
| Memória | Não manter o XML inteiro nem o DOM; só treinos, resumos diários e passos agregados por fonte/dia | Scanner guarda apenas a cauda não processada do bloco atual; tipos ignorados são pulados pelo atributo `type` |
| Desempenho | ZIP sintético com dezenas de milhares de registros lido em poucos segundos no desktop | E2E envia o ZIP sintético e espera o fim da leitura (limite de 60 s) |
| Compatibilidade | Funciona com ZIP em streaming no Safari; aceita `.xml` direto | fflate `Unzip` + `ReadableStream` do `File`; sem APIs de Node |
| Mobile-first | Sem rolagem horizontal em 320, 360, 768 e 1280 px | E2E compara `scrollWidth` e `clientWidth` |
| Manutenibilidade | Parser puro, testável sem navegador; strings bilíngues com paridade garantida | vitest + `tsc --noEmit` |
| Contrato | Saída do worker versionada (`schemaVersion: 1`) | Teste valida o dataset demo contra a versão |

## Onde roda

Site estático (HTML/CSS/JS) em qualquer hospedagem de arquivos. Sem servidor, sem banco. Custo zero de operação além da hospedagem estática. Publicação fica desativada até aprovação (ver README).

## C4

### Contexto

```mermaid
flowchart LR
  U[Pessoa com iPhone] -->|exporta .zip| H[App Apple Saúde]
  U -->|escolhe o arquivo local| W[Health Wrapped no navegador]
  U -->|baixa PNG / JSON| U
```

### Contêineres

```mermaid
flowchart LR
  B[Navegador: página estática Astro + Preact] -->|postMessage File| WK[Web Worker]
  WK -->|WrappedData schemaVersion 1| B
  B -->|Canvas 2D| P[PNG 1080x1920]
  F[(Arquivo local .zip/.xml)] --> WK
```

### Componentes (dependências em uma direção)

```mermaid
flowchart TB
  UI[components/* + state/url.ts] --> I18N[i18n/*]
  UI --> POSTER[lib/poster.ts]
  UI --> DEMO[data/demo.ts]
  UI -->|Worker| WK[parser/worker.ts]
  DEMO --> DEDUP
  WK --> PIPE[parser/pipeline.ts]
  PIPE --> XML[parser/streaming-xml.ts]
  PIPE --> DEDUP[parser/dedup.ts]
  PIPE --> AN[parser/analytics.ts]
  AN --> DEDUP
  XML --> T[types/health.ts]
  DEDUP --> T
  AN --> T
```

O parser não importa UI, i18n nem DOM.

## ADRs

### ADR-001: Site estático com Astro + Preact + Tailwind v4
Contexto: uma página com estados (início, leitura, erro, stories, relatório), sem servidor.
Opções: HTML/JS manual; Astro com ilha Preact; SPA React.
Decisão: Astro estático com uma ilha Preact (`client:only`) e Tailwind v4 via Vite. Build tipado, pouco JS, sem roteador.
Consequências: simples de hospedar. Revisar se surgirem várias rotas ou conteúdo editorial.

### ADR-002: Leitura em Web Worker com fflate em streaming
Contexto: o XML pode ter centenas de MB; ler tudo travaria a interface e estouraria memória no celular.
Decisão: `File.stream()` alimenta `fflate.Unzip` em blocos; cada bloco descompactado vai direto ao scanner, que mantém só a cauda incompleta. Progresso (fase, %, registros, treinos) volta por mensagem.
Consequências: memória proporcional aos dados úteis, não ao arquivo. Arquivos guardados sem compressão também são aceitos (`UnzipPassThrough`).

### ADR-003: Scanner XML próprio em vez de DOMParser
Decisão: scanner de tags/atributos que entende limites de bloco, aspas e entidades, e só interpreta `Workout`, `ActivitySummary`, `StepCount` e `DistanceWalkingRunning`. Escolhe o XML pelo nome e confirma pelo cabeçalho `<HealthData`; ignora `export_cda.xml` e arquivos clínicos.
Consequências: não valida XML malformado por completo; um arquivo truncado entrega os dados lidos até ali.

### ADR-004: Exportação PNG com Canvas 2D
Decisão: desenhar o pôster 1080×1920 em Canvas 2D depois de `document.fonts.ready`, usando as fontes locais. Compartilhar via Web Share API com arquivos; se não houver suporte, baixar o PNG.
Consequências: sem dependência de html-to-image; o layout do pôster é código de desenho, separado do CSS.

### ADR-005: Fontes locais com @fontsource
Decisão: Space Grotesk (títulos), Inter (texto) e JetBrains Mono (rótulos e números), subconjunto latino, servidas pelo próprio site. Necessário para `font-src 'self'` e para privacidade.

### ADR-006: Estado de navegação na URL com um dono só
Decisão: `src/state/url.ts` é o único módulo que lê e escreve `?lang&view&year&demo`. Os componentes recebem estado e chamam `navigate`. Sem ouvintes globais de clique.
Consequências: voltar/avançar do navegador funciona; links são compartilháveis (demo).

### ADR-007: Schema interno versionado
Decisão: `WrappedData`, `AnnualSummary` e `AuditReport` carregam `schemaVersion: 1`. O JSON exportado usa o mesmo formato. Mudança incompatível exige subir a versão.

## Regras estruturais

- Dependências em uma direção (ver componentes).
- Contrato versionado entre worker e interface.
- URL como fonte única do estado de navegação.
- CSS em camadas (`tokens, base, layout, components`), mobile-first com `min-width`.
- Estados de erro por tipo de falha (arquivo errado, vazio, corrompido, sem XML do Saúde, sem treinos, worker indisponível).
- Nenhum nome de pessoa ou dado real no código; demo gerado por semente fixa.

## Testes que protegem a arquitetura

- Unitários: scanner em todos os tamanhos de bloco, deduplicação, análise, pipeline ZIP, paridade i18n.
- E2E: jornada completa sobre `dist/`, zero requisições externas, zero erros de console/CSP, sem rolagem horizontal em 320/360/768/1280, PNG 1080×1920, ida e volta de ano pelo histórico.
