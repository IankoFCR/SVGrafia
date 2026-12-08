# SVGrafia — Renderizador Cartográfico (JSON → SVG)

Renderizador vetorial **100% client-side** que transforma descrições estruturadas em **JSON** (como [`data/ashkaryn.json`](./data/ashkaryn.json)) em mapas cartográficos em **SVG** com geração procedural determinística baseada em `seed`, pronto para hospedagem estática no **GitHub Pages** sem etapas de build.

## Estrutura do Projeto

```text
SVGrafia/
├── index.html                  # Interface principal (visualizador + painel lateral retrátil)
├── css/
│   └── styles.css              # Tema escuro cartográfico e layout responsivo
├── data/
│   └── ashkaryn.json           # Dados padrão da cidade (Ashkaryn & Durnavar)
├── js/
│   ├── main.js                 # Inicialização, eventos da UI, upload e editor JSON
│   ├── renderer.js             # Motor principal de renderização e validação de schema
│   ├── prng.js                 # PRNG determinístico (Mulberry32)
│   ├── geometry.js             # Ray-casting, centróides, colisão AABB e offsets internos
│   ├── svg-builder.js          # Helpers DOM SVG e padrões/filtros (<defs>)
│   ├── pan-zoom.js             # Zoom/pan nativo via viewBox (mouse, roda e toque)
│   ├── exporter.js             # Exportação vetorial .svg e raster .png (2x / 4x)
│   └── layers/
│       ├── terrain.js          # #layer-base e #layer-relevo (oceano, floresta, campina, platôs)
│       ├── infrastructure.js   # #layer-vias e #layer-muralhas (estradas, escadas, pontes, portões)
│       ├── districts.js        # #layer-distritos (casas procedurais e árvores em áreas restritas)
│       ├── landmarks.js        # #layer-marcos (praça, fortaleza, torre arcana, entrada subterrânea)
│       └── overlay.js          # #layer-overlay (#layer-grid e #layer-rotulos)
└── README.md
```

## Executando Localmente

Como o navegador bloqueia requisições `fetch` em `file://` ao usar ES Modules, inicie um servidor HTTP estático na raiz do repositório:

```bash
python3 -m http.server 8000
```

Depois abra `http://localhost:8000/` no navegador.

## Resumo do Formato JSON

- `dimensoes`: `{ largura, altura }` (padrão `1200 x 1600`).
- `seed`: número ou texto para o PRNG Mulberry32 determinístico.
- `estilo_global`: paleta de terra, contorno, estrada, muralha e sombra.
- `relevo`: lista de polígonos com `tipo` (`oceano`, `campina`, `floresta`, `plato`) e `elevacao`. Platôs recebem sombra de escarpa proporcional à elevação.
- `vias`: listas `estrada_principal`, `estrada_secundaria`, `escadaria` e `ponte`.
- `distritos`: polígonos com regras em `construcoes`:
  - `densidade`: `alta` | `media` | `baixa`
  - `alinhamento`: `quarteiroes` | `contorno_borda` | `organico`
  - `tamanho_medio`, `cor_telhado`, `restricao_estrutural`
- `muralhas` e `portoes`: fortificações com torres de vértice e aberturas com torres gêmeas.
- `marcos`: `praca`, `fortaleza`, `torre_arcana` e `entrada_subterranea` (com `direcao_abertura`).

## Publicação no GitHub Pages

1. Envie os arquivos (`index.html`, `css/`, `js/`, `data/ashkaryn.json`, `README.md`) para a branch `main` do seu repositório.
2. Todos os caminhos internos já usam referências relativas (`./data/...`, `./js/...`), compatíveis com subdiretórios do GitHub Pages.
3. No GitHub, abra **Settings → Pages**.
4. Em **Build and deployment → Source**, selecione **Deploy from a branch**, escolha `main` e `/ (root)`, e clique em **Save**.
