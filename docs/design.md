# Design

## Enquadramento

```
Pessoa: quem treina com Apple Watch/iPhone, no fim do ano, quase sempre no celular, e quer compartilhar o resultado.
Tarefa: "Quando termina o ano, quero ver e compartilhar meus treinos do ano para celebrar e comparar com o anterior."
Sucesso: da página inicial aos stories em até 3 ações (escolher arquivo ou "Ver demonstração"), e baixar o pôster em 1 toque.
Restrições: tudo no navegador, bilíngue, mobile-first, sem marca da Apple.
Fora de escopo: sono, coração, nutrição, comparação com outras pessoas.
Risco principal: a pessoa não saber como exportar o arquivo, ou desconfiar de enviar dados de saúde.
```

## Fluxo e estados

```mermaid
flowchart LR
  H[Início] -->|escolhe .zip/.xml| L[Lendo]
  H -->|Ver demonstração| S1[Stories 1..10]
  L -->|ok| S1
  L -->|falha| E[Erro]
  L -->|Cancelar| H
  E -->|outro arquivo| L
  E -->|Ver demonstração| S1
  S1 -->|próximo| S1
  S1 -->|card 10: Abrir relatório| R[Relatório anual]
  S1 -->|Ver relatório / Esc| H2[Início com dados carregados]
  R -->|Ver stories| S1
  R -->|trocar ano| R
  R -->|Limpar dados| H
```

| Tela | Ideal | Vazio | Carregando | Erro | Excesso |
|---|---|---|---|---|---|
| Início | Hero, área de arquivo, demonstração | É o próprio estado vazio: explica e oferece o primeiro passo | — | — | Arquivo de centenas de MB: segue para "Lendo" |
| Lendo | Barra, fase, % lido, registros e treinos, Cancelar | — | Barra de progresso desde o início | Vai para Erro | Arquivos grandes: progresso por bytes |
| Erro | — | — | — | Causa + "Escolher outro arquivo" + "Ver demonstração" | — |
| Stories | Um número grande por card, progresso no topo | Ano sem comparação vira card de marco | Pôster mostra "Gerando o pôster…" | — | Muitas modalidades: top 5 no pódio |
| Relatório | KPIs, mapa, meses, matriz, auditoria, lista | Filtro sem resultado: mensagem + "Limpar filtros" | — | Ano sem dados cai no ano mais recente disponível | 1000+ treinos: paginação de 25; tabelas viram cartões abaixo de 1024 px |

## Referências (benchmarking)

- Yearbib: cards 9:16 com número de peito (bib) e linhas de contorno. Aproveitado: metáfora de bib e contorno; não copiado: verde-limão e tipografia.
- Whoop / Oura / Peloton / Hevy: um número por tela, arquétipo explicado, comparação anual, fechamento. Aproveitado: estrutura narrativa.
- Health Atlas: relatório anual completo e leitura local em worker. Aproveitado: relatório e auditoria.
- Wellhub (Brasil): perfil pelo horário de treino. Aproveitado: "clubes" de horário.

## Sistema visual

Paleta própria, editorial e atlética:

| Token | Cor | Uso |
|---|---|---|
| Obsidian | `#111317` | fundo dos stories, texto principal |
| Warm Paper | `#F5F2EB` | fundo do site, bib |
| Signal Coral | `#E04A2F` | destaque, barras, botão primário (texto Obsidian sobre coral: 4,6:1) |
| Coral profundo | `#B93A22` | coral como texto sobre Paper (5,1:1) |
| Coral suave | `#FF7A5C` | destaque sobre Obsidian (7,3:1) |
| Deep Slate | `#24344D` | faixa de demonstração, foco |
| Amber Ocre | `#C98A1A` | avisos (borda), barras secundárias do pódio |

Contraste medido: Obsidian/Paper 16,6:1; texto secundário `#5C5A55`/Paper 6,2:1; `#A9A69F`/Obsidian 7,7:1; branco sobre coral profundo 5,7:1.

Tipografia (local, @fontsource): Space Grotesk 500/700 para títulos e números, Inter 400/600 para texto, JetBrains Mono 500 para rótulos. Números com `tabular-nums`.

Escalas fechadas: espaçamento 4, 8, 12, 16, 24, 32, 48, 64 px; tipografia 12, 14, 16, 18, 20, 24, 30, 36, 48 px (números de destaque dos stories usam tamanhos de cartaz: 56 a 112 px); raios 12, 20 e pílula.

## Acessibilidade (WCAG 2.2 AA)

- [x] Contraste de texto ≥ 4,5:1 (valores acima).
- [x] Foco visível: contorno de 3 px em Slate.
- [x] Alvos ≥ 44 px nos botões principais; botões de ícone 40–44 px.
- [x] Teclado nos stories: ← →, Espaço (pausar), Esc (fechar); botões "anterior/próximo" com rótulo acessível.
- [x] Deslizar tem alternativa por toque e teclado.
- [x] 320 px sem rolagem horizontal (E2E).
- [x] Mapa do ano: cada dia é focável e tem rótulo com data, treinos e minutos; o dia escolhido aparece em texto abaixo.
- [x] Progresso com `role="progressbar"`; erros com `role="alert"`; status com `role="status"`.
- [x] Campos com rótulo visível (ano, busca, modalidade, nome no pôster).
- [x] Idioma da página acompanha a escolha (`pt-BR`/`en`); um h1 por tela.
- [x] `prefers-reduced-motion` desliga animações, inclusive o avanço automático.

## Revisão heurística das telas implementadas

| Tela | Achado | Severidade | Situação |
|---|---|---|---|
| Stories, card 8 | "Explorador" cortado na borda direita | 3 | Corrigido: tamanho fluido |
| Stories, card 10 | Prévia do pôster cobria os controles | 3 | Corrigido: imagem contida na área da prévia |
| Stories, card 10 | Botões "Baixar PNG"/"Compartilhar" com texto escuro sobre fundo escuro | 3 | Corrigido |
| Stories, rodapé | "Pular para o relatório" cortado em 360 px | 2 | Corrigido: setas removidas do rodapé e texto "Ver relatório" |
| Stories, card 9 | "1 treinos" | 2 | Corrigido: singular |
| Stories, card 6 | "6" solto abaixo da matriz | 2 | Corrigido: elemento auxiliar removido |
| Relatório, 768 px | Tabela mês a mês cortada em duas colunas | 3 | Corrigido: cartões até 1023 px |
| Relatório | "166.436 kcal" quebrava linha | 1 | Corrigido |
| Início | "Como exportar" sem indicação de expansível | 1 | Corrigido: seta |
| Stories | Cards têm bastante espaço vazio abaixo do conteúdo em 360 px | 1 | Aberto, aceito: ritmo de cartaz |

## Provas

Prints em `docs/screenshots/` (demonstração com dados fictícios) e a suíte Playwright em `tests/e2e/`.
