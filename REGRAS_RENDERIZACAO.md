# Regras de Renderização (JSON → SVG)

Este documento descreve **todas as regras** aplicadas pelo motor de renderização ([js/renderer.js](file:///home/ianko/Dev/SVGrafia/js/renderer.js), [js/geojson-renderer.js](file:///home/ianko/Dev/SVGrafia/js/geojson-renderer.js) e módulos em `js/layers/`) para transformar um arquivo JSON em um mapa vetorial SVG.

O sistema suporta **dois formatos de entrada** detectados automaticamente em `validateMapData(rawData)`:
1. **Formato GeoJSON / MFCG (`type: "FeatureCollection"`):** usado por padrão ([greenwood.json](file:///home/ianko/Dev/SVGrafia/greenwood.json)), estilizado conforme [greenwood.svg](file:///home/ianko/Dev/SVGrafia/greenwood.svg).
2. **Formato Nativo SVGrafia:** usado por [data/ashkaryn.json](file:///home/ianko/Dev/SVGrafia/data/ashkaryn.json), com geração procedural de construções e camadas cartográficas em `1200×1600`.

---

## 1. Detecção de Formato e Pipeline Comum (`js/renderer.js`)

- **`isGeoJsonMap(rawData)`:** retorna `true` se `rawData.type === "FeatureCollection"` e `Array.isArray(rawData.features)`.
- Quando GeoJSON é detectado, `renderMap()` delega integralmente para `renderGeoJsonMap()`.
- Caso contrário, executa o pipeline nativo após validar e normalizar os campos em `validateMapData(rawData)`.

### Ordem das Camadas SVG (comum aos dois motores)

1. `<defs>` — Padrões e filtros
2. `#layer-base` — Fundo sólido
3. `#layer-relevo` — Água, rios, florestas, campinas, campos e platôs
4. `#layer-vias` — Estradas, praças pavimentadas, pontes/píeres e escadarias
5. `#layer-distritos` — Edifícios (com sombra/extrusão 2.5D) e árvores
6. `#layer-muralhas` — Muralhas, torres de vértice e portões
7. `#layer-marcos` — Pontos de interesse / torreões (`prisms`)
8. `#layer-overlay` — Contém `#layer-grid` e `#layer-rotulos`

- **Visibilidade instantânea:** alternar camadas na UI aplica ou remove `display: none` no `<g>` correspondente sem re-renderizar o mapa.
- **Modo Pixel-Art:** aplica `shape-rendering="crispEdges"` no `<svg>`.

---

## 2. Regras do Motor GeoJSON / MFCG (`js/geojson-renderer.js`)

Baseado na estrutura de [greenwood.json](file:///home/ianko/Dev/SVGrafia/greenwood.json) e na estética de [greenwood.svg](file:///home/ianko/Dev/SVGrafia/greenwood.svg):

### Features Reconhecidas (indexadas por `feature.id`)

| `id` | Tipo GeoJSON | Regra de Renderização |
| :--- | :--- | :--- |
| `values` | `Feature` | Lê `roadWidth` (padrão `8`), `towerRadius` (`7.6`) e `wallThickness` (`7.6`). |
| `earth` | `Polygon` | Substituído na prática pelo `#layer-base` estendido em `#E5E5DA`. |
| `water` | `MultiPolygon` | Preenchimento `#59A3B2`, contorno `#333333` (`stroke-width: 0.9`), suporte a furos (`fill-rule="evenodd"`). |
| `rivers` | `GeometryCollection` | Aceita `LineString` (borda `#333333` `w + 1.8`, leito `#59A3B2` `w`) ou `Polygon`. |
| `greens` | `MultiPolygon` | Áreas verdes com preenchimento `#A6B58B` e contorno `#5D664E` (`0.7`). |
| `fields` | `MultiPolygon` | Campos alternando `#D6D6BE`, `#CBCBB1` e `#D1D1B8` com borda `#8C8C78` (`0.6`). |
| `squares` | `MultiPolygon` | Praças pavimentadas com preenchimento `#CCCCC1` e contorno `#333333` (`0.7`). |
| `roads` | `GeometryCollection` (`LineString`) | Borda `#333333` (`width + 1.8`) por baixo e leito `#CCCCC1` (`width`) por cima, agrupados por largura. |
| `planks` | `GeometryCollection` (`LineString`) | Píeres/passarelas de madeira: borda `#333333`, deck `#A58A68` e tracejado transversal. |
| `buildings` | `MultiPolygon` | Extrusão 2.5D vertical (`dy = +2.4`) em lote único `#666660` (`stroke: #333333`) + telhado por distrito. |
| `trees` | `MultiPoint` | Copas circulares `#777F66` (`r = 3.6..5.4` via PRNG), sombra deslocada e brilho `#919B7D`. |
| `districts` | `GeometryCollection` (`Polygon`) | Define o nome e a área de cada distrito; atribui uma das 4 paletas de telhado. |
| `walls` | `GeometryCollection` (`Polygon`) | Contorno `#333333` (`thickness + 2.2`), corpo `#666660` (`thickness`) e torres circulares nos vértices. |
| `prisms` | `MultiPolygon` | Estruturas/torreões altos com extrusão `dy = +4.5` (`#666660`) e topo `#8A8A80`. |

### Enquadramento Automático (`viewBox`) e Portões
- **Auto-framing (`computeAutoViewBox`):** calcula o `viewBox` (`minX`, `minY`, `width`, `height`) pela união dos polígonos de `districts` e `walls` com `12%` de margem (fallback para percentis 2%–98% de `buildings` ou `roads`), permitindo coordenadas negativas.
- **Paletas de telhados por distrito:**
  1. `{ fill: "#DE9F7D", stroke: "#665349" }`
  2. `{ fill: "#C2C27C", stroke: "#5D5D48" }`
  3. `{ fill: "#C5C55D", stroke: "#5D5D3F" }`
  4. `{ fill: "#C4C46D", stroke: "#5D5D44" }`
  Cada prédio recebe variação determinística de tom (`±12` por canal RGB via `seed`).
- **Portões automáticos:** interseções entre segmentos de `roads` e `walls` geram automaticamente passagens limpas e torres gêmeas quadradas em `#666660` / `#333333` (omitindo torres de vértice a menos de `14px`).
- **Grid e Rótulos:** ocultos por padrão no GeoJSON (podem ser ligados na UI).

---

## 3. Regras do Motor Nativo (`js/renderer.js` e `js/layers/*`)

### Validação e Padrões (`js/renderer.js`, `js/svg-builder.js`)
- **`dimensoes`:** padrão `{ largura: 1200, altura: 1600 }` (mínimo `100`).
- **`seed`:** padrão `17254208` (número ou texto, normalizado via FNV-1a para Mulberry32).
- **`estilo_global` padrão:** `cor_terra_base: "#efe9d8"`, `cor_contorno: "#231f1c"`, `cor_estrada: "#d9ccb4"`, `cor_muralha: "#4a443f"`, `cor_sombra: "#231f1c"`.
- **`<defs>`:**
  - `#pattern-agua` (`36×22`): ondulações sutis.
  - `#pattern-floresta` (`140×140`): 14 copas irregulares variadas para evitar repetição em grade.
  - `#pattern-penhasco` (`10×10`, `35°`): hachura diagonal de escarpa.
  - `#filter-sombra-dura`: `<feDropShadow dx="3" dy="4" stdDeviation="0" />`.

### Suavização Orgânica (`js/geometry.js`)
- **`smoothClosedPolygon(points, 2)`** (Chaikin): suaviza polígonos de terreno (`oceano`, `floresta`, `campina`, `plato`), a menos que `suavizar: false`.
- **`smoothOpenPolyline(points, 2)`**: suaviza rios (`tipo: "rio"`) e estradas (`estrada_principal`, `estrada_secundaria` com ≥ 3 pontos), preservando pontas e mantendo quinas vivas em muralhas, escadarias, pontes e construções.

### Terreno e Rios (`js/layers/terrain.js`)
- Ordenado por `elevacao` crescente (`-1` → `0` → `1` → `2` → `3`).
- **`tipo: "rio"`:** desenhado como polilinha suavizada com borda `cor_contorno` (`largura + 4`), leito `cor_superficie` (`#366d8c`) e corrente tracejada central (`#89b8d1`).
- **`tipo: "plato"`:** usa o polígono suavizado para gerar sombra de escarpa (`dx = -8 * Math.max(1, elev)`, `dy = 10 * Math.max(1, elev)` em `fill-opacity: 0.48`), hachura `#pattern-penhasco` (`fill-opacity: 0.58`), superfície com contorno `3px` e brilho interno sutil.

### Vias, Muralhas e Portões (`js/layers/infrastructure.js`)
- Ordem de desenho em `#layer-vias`: `estrada_secundaria` → `estrada_principal` → `ponte` → `escadaria`.
- `muralhas`: sombra deslocada (`+2, +3`), contorno (`espessura + 3.5`), corpo (`cor_muralha`), parapeito claro e torres nos vértices (omitidas a menos de `24px` de portões).
- `portoes`: se `angulo` não for informado, usa o ângulo do segmento de muralha mais próximo e insere abertura com torres gêmeas.

### Geração Procedural de Construções (`js/layers/districts.js`)

| `densidade` | Espaçamento mínimo (`minSpacing`) | Fator de tentativas (`organico`) |
| :--- | :---: | :---: |
| `alta` | `2.2px` | `1.35` |
| `media` | `8px` | `0.85` |
| `baixa` | `22px` | `0.50` |

- **Alinhamentos (`alinhamento`):**
  - `quarteiroes`: grade rotacionada por `eixo_angulo` (ou aresta principal) com corredores extras (`+10px` em `alta`, `+14px` nas demais).
  - `radial`: anéis concêntricos ao redor de `eixo_centro` (ou centróide do polígono) orientando fachadas tangencialmente.
  - `contorno_borda`: acompanha internamente as arestas do polígono (2 fileiras quando `densidade: "alta"`).
  - `organico`: distribuição livre via PRNG com rotação entre `-15°` e `+15°`.
- **Colisões e folgas:**
  - Centro e 4 cantos dentro do polígono (`rectInsidePolygon`).
  - Vias **e rios (`tipo: "rio"`)**: distância > `halfWidth + meiaDiagonal + 1.5`.
  - Muralhas: distância > `halfWidth + meiaDiagonal + 5`.
  - Marcos: distância > `raio + meiaDiagonal + 6`.
  - Praças internas (`prasas_internas` / `pracas_internas`): distância > `raio + meiaDiagonal + 3`.
- **Extras de distrito:**
  - `campos_cultivo`: polígonos agrícolas listrados desenhados antes das casas.
  - `restricao_estrutural`: reduz casas para cabanas menores e espalha até 65 tentativas de árvores individuais (`.arvore-distrito`).
  - **Lotes em "L" e 2.5D:** em distritos `alta` sem `restricao_estrutural`, ~24% das casas recebem uma ala anexa em "L"; todas recebem sombra `(+2.5, +2.5)`, variação de cor (`±15`) e cumeeira.

### Marcos (`js/layers/landmarks.js`) e Overlay (`js/layers/overlay.js`)
- `praca`: círculo pavimentado, anel tracejado, 4 eixos e fonte central.
- `fortaleza`: muralha externa (`raio * 1.85`), pátio, torreão central e 4 bastiões de canto.
- `torre_arcana`: base octogonal (`raio * 1.12`), 8 contrafortes radiais, anel dourado, estrela de 4 pontas e pináculo central.
- `entrada_subterranea`: arco rochoso com recuo escuro e degraus, rotacionado por `direcao_abertura` (`leste: 0°`, `sudeste: 45°`, `sul: 90°`, `sudoeste: 135°`, `oeste: 180°`, `noroeste: -135°`, `norte: -90°`, `nordeste: -45°`).
- `rosa_dos_ventos` e `escala`: opcionais para composição cartográfica.
- `#layer-grid` (`tamanho_grid`, mínimo `25px`) e `#layer-rotulos` (`paint-order="stroke"`, tratando corretamente `tipo: "rio"`).

---

## 4. Templates JSON de Referência para Geração por IA

### Template A — GeoJSON / MFCG (Recomendado para cidades densas como `greenwood.json`)

```json
{
  "type": "FeatureCollection",
  "features": [
    { "type": "Feature", "id": "values", "roadWidth": 8, "towerRadius": 7.6, "wallThickness": 7.6 },
    { "type": "Polygon", "id": "earth", "coordinates": [[[-1000, -1000], [1000, -1000], [1000, 1000], [-1000, 1000]]] },
    { "type": "MultiPolygon", "id": "water", "coordinates": [[[[-1000, 350], [1000, 350], [1000, 1000], [-1000, 1000]]]] },
    { "type": "GeometryCollection", "id": "rivers", "geometries": [] },
    { "type": "MultiPolygon", "id": "greens", "coordinates": [] },
    { "type": "MultiPolygon", "id": "fields", "coordinates": [] },
    { "type": "MultiPolygon", "id": "squares", "coordinates": [[[[-30, -30], [30, -30], [30, 30], [-30, 30]]]] },
    {
      "type": "GeometryCollection",
      "id": "roads",
      "geometries": [
        { "type": "LineString", "width": 8, "coordinates": [[-350, 0], [0, 0], [350, 0]] },
        { "type": "LineString", "width": 8, "coordinates": [[0, -350], [0, 0], [0, 350]] }
      ]
    },
    { "type": "GeometryCollection", "id": "planks", "geometries": [] },
    {
      "type": "MultiPolygon",
      "id": "buildings",
      "coordinates": [[[[20, 20], [50, 20], [50, 40], [20, 40]]]]
    },
    { "type": "MultiPolygon", "id": "prisms", "coordinates": [] },
    { "type": "MultiPoint", "id": "trees", "coordinates": [[-120, -120], [-105, -135]] },
    {
      "type": "GeometryCollection",
      "id": "districts",
      "geometries": [
        { "type": "Polygon", "name": "Bairro Central", "coordinates": [[[-200, -200], [200, -200], [200, 200], [-200, 200]]] }
      ]
    },
    {
      "type": "GeometryCollection",
      "id": "walls",
      "geometries": [
        { "type": "Polygon", "width": 7.6, "coordinates": [[[-260, -260], [260, -260], [260, 260], [-260, 260]]] }
      ]
    }
  ]
}
```

### Template B — Formato Nativo SVGrafia (Procedural por distritos)

```json
{
  "nome": "Nome do Mapa",
  "seed": 17254208,
  "dimensoes": { "largura": 1200, "altura": 1600 },
  "estilo_global": {
    "cor_terra_base": "#efe9d8",
    "cor_contorno": "#231f1c",
    "cor_estrada": "#d9ccb4",
    "cor_muralha": "#4a443f",
    "cor_sombra": "#231f1c"
  },
  "overlay": { "exibir_grid": false, "tamanho_grid": 100, "exibir_rotulos": false },
  "relevo": [
    { "id": "mar", "nome": "Mar", "tipo": "oceano", "elevacao": -1, "cor_superficie": "#366d8c", "poligono": [[0, 1250], [1200, 1300], [1200, 1600], [0, 1600]] },
    { "id": "rio", "nome": "Rio", "tipo": "rio", "elevacao": 0, "largura": 24, "cor_superficie": "#366d8c", "pontos": [[1050, 500], [720, 760], [450, 1280]] },
    { "id": "plato-1", "nome": "Platô", "tipo": "plato", "elevacao": 1, "cor_superficie": "#c7b79c", "poligono": [[750, 180], [1120, 180], [1120, 520], [750, 520]] }
  ],
  "vias": {
    "estrada_principal": [{ "id": "via-1", "largura": 14, "pontos": [[600, 1260], [600, 800], [600, 420]] }],
    "estrada_secundaria": [],
    "escadaria": [],
    "ponte": []
  },
  "distritos": [
    {
      "id": "centro",
      "nome": "Centro",
      "poligono": [[340, 620], [820, 620], [820, 1020], [340, 1020]],
      "construcoes": { "densidade": "alta", "alinhamento": "radial", "eixo_centro": [600, 800], "tamanho_medio": 18, "cor_telhado": "#df933b" }
    }
  ],
  "muralhas": [{ "id": "muralha", "espessura": 7, "fechada": true, "pontos": [[280, 560], [880, 560], [880, 1080], [280, 1080]] }],
  "portoes": [{ "id": "portao-sul", "pos": [600, 1080], "largura": 22 }],
  "marcos": [
    { "id": "praca", "nome": "Praça Central", "tipo": "praca", "pos": [600, 800], "raio": 36 }
  ]
}
```

---

## 5. Código Completo do Motor de Conversão (JSON → SVG)

Abaixo estão os códigos-fonte completos de todos os 10 módulos responsáveis pela leitura e conversão do JSON em SVG:

### `js/renderer.js`

```js
import { createPRNG } from "./prng.js";
import { isGeoJsonMap, renderGeoJsonMap } from "./geojson-renderer.js";
import { buildDefs, createSvgEl } from "./svg-builder.js";
import { renderBaseLayer, renderTerrainLayer } from "./layers/terrain.js";
import {
  renderMuralhasLayer,
  renderViasLayer
} from "./layers/infrastructure.js";
import { renderDistrictsLayer } from "./layers/districts.js";
import { renderLandmarksLayer } from "./layers/landmarks.js";
import { renderOverlayLayer } from "./layers/overlay.js";

const DEFAULT_STYLE = {
  cor_terra_base: "#efe9d8",
  cor_contorno: "#231f1c",
  cor_estrada: "#d9ccb4",
  cor_muralha: "#4a443f",
  cor_sombra: "#231f1c"
};

/**
 * Validates and normalizes parsed map JSON data.
 * @param {unknown} rawData
 * @returns {{ valid: boolean, errors: string[], normalized: object|null }}
 */
export function validateMapData(rawData) {
  const errors = [];
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    return {
      valid: false,
      errors: ["O JSON raiz deve ser um objeto válido."],
      normalized: null
    };
  }

  if (isGeoJsonMap(rawData)) {
    return { valid: true, errors: [], normalized: rawData, isGeoJson: true };
  }

  const largura = Number(rawData.dimensoes?.largura ?? 1200);
  const altura = Number(rawData.dimensoes?.altura ?? 1600);
  if (!Number.isFinite(largura) || largura < 100 || !Number.isFinite(altura) || altura < 100) {
    errors.push("`dimensoes.largura` e `dimensoes.altura` devem ser números maiores ou iguais a 100.");
  }

  if (rawData.relevo !== undefined && !Array.isArray(rawData.relevo)) {
    errors.push("`relevo` deve ser um array de camadas de terreno.");
  }
  if (rawData.distritos !== undefined && !Array.isArray(rawData.distritos)) {
    errors.push("`distritos` deve ser um array de distritos.");
  }
  if (rawData.muralhas !== undefined && !Array.isArray(rawData.muralhas)) {
    errors.push("`muralhas` deve ser um array de muralhas.");
  }
  if (rawData.portoes !== undefined && !Array.isArray(rawData.portoes)) {
    errors.push("`portoes` deve ser um array de portões.");
  }
  if (rawData.marcos !== undefined && !Array.isArray(rawData.marcos)) {
    errors.push("`marcos` deve ser um array de marcos.");
  }

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  const normalized = {
    nome: rawData.nome || "Mapa Cartográfico",
    descricao: rawData.descricao || "",
    seed: rawData.seed ?? 17254208,
    dimensoes: { largura, altura },
    estilo_global: { ...DEFAULT_STYLE, ...(rawData.estilo_global || {}) },
    overlay: {
      exibir_grid: rawData.overlay?.exibir_grid ?? true,
      tamanho_grid: Number(rawData.overlay?.tamanho_grid ?? 100),
      exibir_rotulos: rawData.overlay?.exibir_rotulos ?? true
    },
    relevo: Array.isArray(rawData.relevo) ? rawData.relevo : [],
    vias:
      rawData.vias && typeof rawData.vias === "object"
        ? rawData.vias
        : {
            estrada_principal: [],
            estrada_secundaria: [],
            escadaria: [],
            ponte: []
          },
    distritos: Array.isArray(rawData.distritos) ? rawData.distritos : [],
    muralhas: Array.isArray(rawData.muralhas) ? rawData.muralhas : [],
    portoes: Array.isArray(rawData.portoes) ? rawData.portoes : [],
    marcos: Array.isArray(rawData.marcos) ? rawData.marcos : []
  };

  return { valid: true, errors: [], normalized };
}

/**
 * Applies `display: none` or removes it on SVG layer `<g>` elements without re-rendering.
 * @param {SVGSVGElement} svg
 * @param {Record<string, boolean>} visibilityMap
 */
export function applyLayerVisibility(svg, visibilityMap = {}) {
  if (!svg) return;
  const layerIds = [
    "layer-relevo",
    "layer-vias",
    "layer-distritos",
    "layer-muralhas",
    "layer-marcos",
    "layer-grid",
    "layer-rotulos"
  ];
  for (const id of layerIds) {
    const el = svg.querySelector(`#${id}`);
    if (!el) continue;
    const isVisible = visibilityMap[id] !== false;
    el.style.display = isVisible ? "" : "none";
  }
}

/**
 * Renders the complete cartographic SVG inside `container` following the exact
 * bottom-to-top layer pipeline.
 * @param {HTMLElement} container
 * @param {object} rawData
 * @param {{ crispEdges?: boolean, layerVisibility?: Record<string, boolean> }} options
 */
export function renderMap(container, rawData, options = {}) {
  const validation = validateMapData(rawData);
  if (!validation.valid || !validation.normalized) {
    throw new Error(validation.errors.join(" "));
  }

  if (validation.isGeoJson) {
    return renderGeoJsonMap(container, validation.normalized, options);
  }

  const data = validation.normalized;
  const { largura, altura } = data.dimensoes;
  const estilo = data.estilo_global;
  const prng = createPRNG(data.seed);

  const svg = createSvgEl("svg", {
    id: "map-svg",
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: `0 0 ${largura} ${altura}`,
    width: largura,
    height: altura,
    role: "img",
    "aria-label": `Mapa cartográfico de ${data.nome}`
  });

  if (options.crispEdges) {
    svg.setAttribute("shape-rendering", "crispEdges");
  }

  // Exact bottom-to-top SVG rendering order
  svg.appendChild(buildDefs(estilo));
  svg.appendChild(renderBaseLayer(data.dimensoes, estilo));
  svg.appendChild(renderTerrainLayer(data.relevo, estilo));
  svg.appendChild(renderViasLayer(data.vias, estilo));

  const { layer: districtsLayer, buildingCount } = renderDistrictsLayer(
    data.distritos,
    {
      relevo: data.relevo,
      vias: data.vias,
      muralhas: data.muralhas,
      marcos: data.marcos,
      estilo
    },
    prng
  );
  svg.appendChild(districtsLayer);

  svg.appendChild(renderMuralhasLayer(data.muralhas, data.portoes, estilo));
  svg.appendChild(renderLandmarksLayer(data.marcos, estilo));
  svg.appendChild(renderOverlayLayer(data, estilo));

  const defaultVisibility = {
    "layer-relevo": true,
    "layer-vias": true,
    "layer-distritos": true,
    "layer-muralhas": true,
    "layer-marcos": true,
    "layer-grid": data.overlay.exibir_grid !== false,
    "layer-rotulos": data.overlay.exibir_rotulos !== false,
    ...(options.layerVisibility || {})
  };
  applyLayerVisibility(svg, defaultVisibility);

  container.replaceChildren(svg);

  return {
    svg,
    viewBox: { minX: 0, minY: 0, width: largura, height: altura },
    width: largura,
    height: altura,
    data,
    isGeoJson: false,
    stats: {
      buildingCount,
      districtCount: data.distritos.length,
      landmarkCount: data.marcos.length,
      seed: data.seed
    }
  };
}
```

### `js/geojson-renderer.js`

```js
import {
  getBoundingBox,
  getPolygonCentroid,
  pointInPolygon
} from "./geometry.js";
import { createPRNG } from "./prng.js";
import { adjustHexColor, createSvgEl, pointsToAttr } from "./svg-builder.js";

const DISTRICT_PALETTES = [
  { fill: "#DE9F7D", stroke: "#665349" },
  { fill: "#C2C27C", stroke: "#5D5D48" },
  { fill: "#C5C55D", stroke: "#5D5D3F" },
  { fill: "#C4C46D", stroke: "#5D5D44" }
];

const FIELD_COLORS = ["#D6D6BE", "#CBCBB1", "#D1D1B8"];

/**
 * Detects whether a parsed JSON object is a GeoJSON / MFCG FeatureCollection.
 * @param {unknown} rawData
 * @returns {boolean}
 */
export function isGeoJsonMap(rawData) {
  return Boolean(
    rawData &&
      typeof rawData === "object" &&
      rawData.type === "FeatureCollection" &&
      Array.isArray(rawData.features)
  );
}

/**
 * Converts polygon rings (`Array<Array<[number, number]>>`) into an SVG path `d` string.
 * Supports outer rings and inner hole rings (`fill-rule="evenodd"`).
 * @param {Array<Array<[number, number]>>} rings
 * @param {number} dx
 * @param {number} dy
 * @returns {string}
 */
function ringsToPathD(rings, dx = 0, dy = 0) {
  if (!Array.isArray(rings)) return "";
  let d = "";
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    for (let i = 0; i < ring.length; i += 1) {
      const x = (ring[i][0] + dx).toFixed(2);
      const y = (ring[i][1] + dy).toFixed(2);
      d += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
    }
    d += " Z ";
  }
  return d.trim();
}

/**
 * Builds an SVG path `d` string for extruded 2.5D side walls (`dy > 0`).
 * @param {Array<Array<[number, number]>>} rings
 * @param {number} dy
 * @returns {string}
 */
function buildExtrusionD(rings, dy) {
  if (!Array.isArray(rings)) return "";
  let d = "";
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    for (let i = 0; i < ring.length; i += 1) {
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[(i + 1) % ring.length];
      if (Math.abs(x1 - x0) < 0.05 && Math.abs(y1 - y0) < 0.05) continue;
      d += `M ${x0.toFixed(2)} ${y0.toFixed(2)} L ${x1.toFixed(2)} ${y1.toFixed(2)} L ${x1.toFixed(2)} ${(y1 + dy).toFixed(2)} L ${x0.toFixed(2)} ${(y0 + dy).toFixed(2)} Z `;
    }
  }
  return d.trim();
}

/**
 * Computes segment-segment intersection if two segments cross strictly.
 */
function segmentIntersection(a, b, c, d) {
  const [ax, ay] = a;
  const [bx, by] = b;
  const [cx, cy] = c;
  const [dx, dy] = d;

  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;

  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-6) return null;

  const t = ((cx - ax) * sY - (cy - ay) * sX) / denom;
  const u = ((cx - ax) * rY - (cy - ay) * rX) / denom;

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return {
      x: ax + t * rX,
      y: ay + t * rY,
      wallAngle: Math.atan2(sY, sX)
    };
  }
  return null;
}

/**
 * Computes auto-framing viewBox from districts + walls (with 2nd-98th percentile
 * buildings/roads fallback) plus ~12% padding.
 */
function computeAutoViewBox(byId) {
  const focusPoints = [];

  const districts = byId.districts?.geometries || [];
  for (const g of districts) {
    const ring = g?.coordinates?.[0];
    if (Array.isArray(ring)) {
      for (const pt of ring) focusPoints.push(pt);
    }
  }

  const walls = byId.walls?.geometries || [];
  for (const g of walls) {
    const ring = g?.coordinates?.[0];
    if (Array.isArray(ring)) {
      for (const pt of ring) focusPoints.push(pt);
    }
  }

  if (focusPoints.length >= 3) {
    const bbox = getBoundingBox(focusPoints);
    const padX = Math.max(40, bbox.width * 0.12);
    const padY = Math.max(40, bbox.height * 0.12);
    return {
      minX: Math.round(bbox.minX - padX),
      minY: Math.round(bbox.minY - padY),
      width: Math.round(bbox.width + padX * 2),
      height: Math.round(bbox.height + padY * 2)
    };
  }

  // Fallback: 2nd-98th percentile of building centroids or road coordinates
  const xs = [];
  const ys = [];
  const buildings = byId.buildings?.coordinates || [];
  for (const poly of buildings) {
    const ring = poly?.[0];
    if (!Array.isArray(ring) || ring.length === 0) continue;
    let sx = 0;
    let sy = 0;
    for (const [px, py] of ring) {
      sx += px;
      sy += py;
    }
    xs.push(sx / ring.length);
    ys.push(sy / ring.length);
  }

  if (xs.length === 0) {
    const roads = byId.roads?.geometries || [];
    for (const r of roads) {
      for (const [px, py] of r.coordinates || []) {
        xs.push(px);
        ys.push(py);
      }
    }
  }

  if (xs.length === 0) {
    return { minX: 0, minY: 0, width: 1200, height: 1600 };
  }

  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  const lo = Math.floor(xs.length * 0.02);
  const hi = Math.min(xs.length - 1, Math.ceil(xs.length * 0.98));
  const minX = xs[lo];
  const maxX = xs[hi];
  const minY = ys[lo];
  const maxY = ys[hi];
  const w = Math.max(200, maxX - minX);
  const h = Math.max(200, maxY - minY);
  const padX = w * 0.12;
  const padY = h * 0.12;

  return {
    minX: Math.round(minX - padX),
    minY: Math.round(minY - padY),
    width: Math.round(w + padX * 2),
    height: Math.round(h + padY * 2)
  };
}

/**
 * Renders a GeoJSON / MFCG FeatureCollection map styled after `greenwood.svg`.
 * @param {HTMLElement} container
 * @param {object} rawData
 * @param {{ crispEdges?: boolean, layerVisibility?: Record<string, boolean>, seedOverride?: number|string }} options
 */
export function renderGeoJsonMap(container, rawData, options = {}) {
  const byId = {};
  for (const feature of rawData.features) {
    if (feature?.id) {
      byId[feature.id] = feature;
    }
  }

  const values = byId.values || {};
  const defaultRoadW = Number(values.roadWidth ?? 8);
  const towerRadius = Number(values.towerRadius ?? 7.6);
  const wallThickness = Number(values.wallThickness ?? 7.6);
  const seed = options.seedOverride ?? rawData.seed ?? 17254208;
  const prng = createPRNG(seed);

  const viewBox = computeAutoViewBox(byId);
  const { minX, minY, width, height } = viewBox;
  const mapName = rawData.nome || rawData.name || "Greenwood";

  const svg = createSvgEl("svg", {
    id: "map-svg",
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: `${minX} ${minY} ${width} ${height}`,
    width,
    height,
    "fill-rule": "evenodd",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    role: "img",
    "aria-label": `Mapa cartográfico de ${mapName}`
  });

  if (options.crispEdges) {
    svg.setAttribute("shape-rendering", "crispEdges");
  }

  // 0. <defs>
  const defs = createSvgEl("defs");
  svg.appendChild(defs);

  // 1. #layer-base (#E5E5DA background covering full pan area)
  const baseLayer = createSvgEl("g", { id: "layer-base" });
  baseLayer.appendChild(
    createSvgEl("rect", {
      x: minX - width * 2,
      y: minY - height * 2,
      width: width * 5,
      height: height * 5,
      fill: "#E5E5DA"
    })
  );
  svg.appendChild(baseLayer);

  // 2. #layer-relevo (water, rivers, greens, fields)
  const relevoLayer = createSvgEl("g", { id: "layer-relevo" });

  // Water (MultiPolygon)
  if (Array.isArray(byId.water?.coordinates)) {
    for (const poly of byId.water.coordinates) {
      const d = ringsToPathD(poly);
      if (!d) continue;
      relevoLayer.appendChild(
        createSvgEl("path", {
          d,
          fill: "#59A3B2",
          stroke: "#333333",
          "stroke-width": 0.9
        })
      );
    }
  }

  // Rivers (GeometryCollection of LineStrings/Polygons)
  if (Array.isArray(byId.rivers?.geometries)) {
    for (const river of byId.rivers.geometries) {
      if (river.type === "LineString" && Array.isArray(river.coordinates)) {
        const w = Number(river.width ?? 16);
        const pts = pointsToAttr(river.coordinates);
        relevoLayer.appendChild(
          createSvgEl("polyline", {
            points: pts,
            fill: "none",
            stroke: "#333333",
            "stroke-width": w + 1.8
          })
        );
        relevoLayer.appendChild(
          createSvgEl("polyline", {
            points: pts,
            fill: "none",
            stroke: "#59A3B2",
            "stroke-width": w
          })
        );
      } else if (river.type === "Polygon" && Array.isArray(river.coordinates)) {
        const d = ringsToPathD(river.coordinates);
        if (d) {
          relevoLayer.appendChild(
            createSvgEl("path", {
              d,
              fill: "#59A3B2",
              stroke: "#333333",
              "stroke-width": 0.9
            })
          );
        }
      }
    }
  }

  // Greens (MultiPolygon)
  if (Array.isArray(byId.greens?.coordinates)) {
    for (const poly of byId.greens.coordinates) {
      const d = ringsToPathD(poly);
      if (!d) continue;
      relevoLayer.appendChild(
        createSvgEl("path", {
          d,
          fill: "#A6B58B",
          stroke: "#5D664E",
          "stroke-width": 0.7
        })
      );
    }
  }

  // Fields (MultiPolygon)
  if (Array.isArray(byId.fields?.coordinates)) {
    byId.fields.coordinates.forEach((poly, idx) => {
      const d = ringsToPathD(poly);
      if (!d) return;
      relevoLayer.appendChild(
        createSvgEl("path", {
          d,
          fill: FIELD_COLORS[idx % FIELD_COLORS.length],
          stroke: "#8C8C78",
          "stroke-width": 0.6
        })
      );
    });
  }

  svg.appendChild(relevoLayer);

  // 3. #layer-vias (roads, squares, planks)
  const viasLayer = createSvgEl("g", { id: "layer-vias" });

  // Squares (plazas)
  if (Array.isArray(byId.squares?.coordinates)) {
    for (const poly of byId.squares.coordinates) {
      const d = ringsToPathD(poly);
      if (!d) continue;
      viasLayer.appendChild(
        createSvgEl("path", {
          d,
          fill: "#CCCCC1",
          stroke: "#333333",
          "stroke-width": 0.7
        })
      );
    }
  }

  // Roads (dark casing underneath, #CCCCC1 fill on top)
  const roadGeoms = byId.roads?.geometries || [];
  let roadCasingD = "";
  const roadStrokes = new Map();

  for (const road of roadGeoms) {
    const coords = road?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const w = Number(road.width ?? defaultRoadW);
    const key = w.toFixed(2);
    if (!roadStrokes.has(key)) roadStrokes.set(key, []);
    let seg = "";
    for (let i = 0; i < coords.length; i += 1) {
      seg += `${i === 0 ? "M" : " L"} ${coords[i][0].toFixed(2)} ${coords[i][1].toFixed(2)}`;
    }
    roadStrokes.get(key).push(seg);
    roadCasingD += seg + " ";
  }

  if (roadCasingD) {
    // Group casings by width for exact border thickness
    for (const [wStr, paths] of roadStrokes.entries()) {
      const w = Number(wStr);
      viasLayer.appendChild(
        createSvgEl("path", {
          d: paths.join(" "),
          fill: "none",
          stroke: "#333333",
          "stroke-width": (w + 1.8).toFixed(2),
          "stroke-linecap": "round"
        })
      );
    }
    for (const [wStr, paths] of roadStrokes.entries()) {
      const w = Number(wStr);
      viasLayer.appendChild(
        createSvgEl("path", {
          d: paths.join(" "),
          fill: "none",
          stroke: "#CCCCC1",
          "stroke-width": w.toFixed(2),
          "stroke-linecap": "round"
        })
      );
    }
  }

  // Planks (wooden docks / piers)
  if (Array.isArray(byId.planks?.geometries)) {
    for (const plank of byId.planks.geometries) {
      const coords = plank?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const w = Number(plank.width ?? 4.8);
      const pts = pointsToAttr(coords);
      viasLayer.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: "#333333",
          "stroke-width": w + 1.4,
          "stroke-linecap": "butt"
        })
      );
      viasLayer.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: "#A58A68",
          "stroke-width": w,
          "stroke-linecap": "butt"
        })
      );
      viasLayer.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: "#333333",
          "stroke-width": Math.max(1.2, w * 0.75),
          "stroke-dasharray": "1.5 3.5",
          "stroke-opacity": 0.45,
          "stroke-linecap": "butt"
        })
      );
    }
  }

  svg.appendChild(viasLayer);

  // 4. #layer-distritos (buildings with 2.5D extrusion + district palettes + trees)
  const distritosLayer = createSvgEl("g", { id: "layer-distritos" });
  const districtGeoms = (byId.districts?.geometries || []).map((g, idx) => {
    const ring = g?.coordinates?.[0] || [];
    return {
      name: g?.name || `Distrito ${idx + 1}`,
      ring,
      bbox: ring.length >= 3 ? getBoundingBox(ring) : null,
      palette: DISTRICT_PALETTES[idx % DISTRICT_PALETTES.length]
    };
  });

  const buildings = byId.buildings?.coordinates || [];
  let extrusionD = "";
  const roofElements = [];

  for (const poly of buildings) {
    const outer = poly?.[0];
    if (!Array.isArray(outer) || outer.length < 3) continue;

    extrusionD += buildExtrusionD(poly, 2.4) + " ";

    const cx = outer.reduce((sum, pt) => sum + pt[0], 0) / outer.length;
    const cy = outer.reduce((sum, pt) => sum + pt[1], 0) / outer.length;

    let palette = DISTRICT_PALETTES[0];
    for (const dist of districtGeoms) {
      if (
        dist.bbox &&
        cx >= dist.bbox.minX &&
        cx <= dist.bbox.maxX &&
        cy >= dist.bbox.minY &&
        cy <= dist.bbox.maxY &&
        pointInPolygon([cx, cy], dist.ring)
      ) {
        palette = dist.palette;
        break;
      }
    }

    const roofFill = adjustHexColor(palette.fill, prng.int(-12, 12));
    const roofD = ringsToPathD(poly);
    if (roofD) {
      roofElements.push(
        createSvgEl("path", {
          d: roofD,
          fill: roofFill,
          stroke: palette.stroke,
          "stroke-width": 0.65
        })
      );
    }
  }

  if (extrusionD.trim()) {
    distritosLayer.appendChild(
      createSvgEl("path", {
        class: "buildings-extrusion",
        d: extrusionD.trim(),
        fill: "#666660",
        stroke: "#333333",
        "stroke-width": 0.55
      })
    );
  }
  for (const el of roofElements) {
    distritosLayer.appendChild(el);
  }

  // Trees (MultiPoint canopy clusters)
  const treePoints = byId.trees?.coordinates || [];
  if (treePoints.length > 0) {
    const treesGroup = createSvgEl("g", { class: "trees-layer" });
    for (const pt of treePoints) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const [tx, ty] = pt;
      const r = prng.range(3.6, 5.4);
      treesGroup.appendChild(
        createSvgEl("circle", {
          cx: (tx + 1.1).toFixed(1),
          cy: (ty + 1.3).toFixed(1),
          r: r.toFixed(1),
          fill: "#333333",
          "fill-opacity": 0.22
        })
      );
      treesGroup.appendChild(
        createSvgEl("circle", {
          cx: tx.toFixed(1),
          cy: ty.toFixed(1),
          r: r.toFixed(1),
          fill: "#777F66",
          stroke: "#4E5542",
          "stroke-width": 0.6
        })
      );
      treesGroup.appendChild(
        createSvgEl("circle", {
          cx: (tx - r * 0.28).toFixed(1),
          cy: (ty - r * 0.25).toFixed(1),
          r: (r * 0.4).toFixed(1),
          fill: "#919B7D",
          "fill-opacity": 0.65
        })
      );
    }
    distritosLayer.appendChild(treesGroup);
  }

  svg.appendChild(distritosLayer);

  // 5. #layer-muralhas (walls, vertex towers, road-wall gatehouses)
  const muralhasLayer = createSvgEl("g", { id: "layer-muralhas" });
  const wallGeoms = byId.walls?.geometries || [];
  const gates = [];

  // Detect road/wall crossings for gatehouses
  for (const wall of wallGeoms) {
    const ring = wall?.coordinates?.[0];
    if (!Array.isArray(ring) || ring.length < 3) continue;
    for (const road of roadGeoms) {
      const rPts = road?.coordinates;
      if (!Array.isArray(rPts) || rPts.length < 2) continue;
      for (let i = 0; i < rPts.length - 1; i += 1) {
        for (let j = 0; j < ring.length; j += 1) {
          const hit = segmentIntersection(
            rPts[i],
            rPts[i + 1],
            ring[j],
            ring[(j + 1) % ring.length]
          );
          if (hit) {
            const duplicate = gates.some(
              (g) => Math.hypot(g.x - hit.x, g.y - hit.y) < 16
            );
            if (!duplicate) gates.push(hit);
          }
        }
      }
    }
  }

  for (const wall of wallGeoms) {
    const ring = wall?.coordinates?.[0];
    if (!Array.isArray(ring) || ring.length < 3) continue;
    const thickness = Number(wall.width ?? wallThickness);
    const ptsAttr = pointsToAttr(ring);

    muralhasLayer.appendChild(
      createSvgEl("polygon", {
        points: ptsAttr,
        fill: "none",
        stroke: "#333333",
        "stroke-width": thickness + 2.2
      })
    );
    muralhasLayer.appendChild(
      createSvgEl("polygon", {
        points: ptsAttr,
        fill: "none",
        stroke: "#666660",
        "stroke-width": thickness
      })
    );

    const towerR = Math.max(3.5, towerRadius * 0.72);
    for (const [vx, vy] of ring) {
      const nearGate = gates.some((g) => Math.hypot(g.x - vx, g.y - vy) < 14);
      if (nearGate) continue;
      muralhasLayer.appendChild(
        createSvgEl("circle", {
          cx: vx.toFixed(2),
          cy: vy.toFixed(2),
          r: towerR.toFixed(2),
          fill: "#666660",
          stroke: "#333333",
          "stroke-width": 0.9
        })
      );
    }
  }

  // Twin-tower gatehouses
  for (const gate of gates) {
    const deg = (gate.wallAngle * 180) / Math.PI;
    const gGroup = createSvgEl("g", {
      transform: `translate(${gate.x.toFixed(2)}, ${gate.y.toFixed(2)}) rotate(${deg.toFixed(2)})`
    });
    gGroup.appendChild(
      createSvgEl("rect", {
        x: -7,
        y: -5,
        width: 14,
        height: 10,
        fill: "#CCCCC1"
      })
    );
    for (const sx of [-1, 1]) {
      gGroup.appendChild(
        createSvgEl("rect", {
          x: (sx * 8 - 3.6).toFixed(2),
          y: -4.2,
          width: 7.2,
          height: 8.4,
          fill: "#666660",
          stroke: "#333333",
          "stroke-width": 0.9
        })
      );
    }
    muralhasLayer.appendChild(gGroup);
  }

  svg.appendChild(muralhasLayer);

  // 6. #layer-marcos (prisms / tall keeps with stronger 2.5D extrusion)
  const marcosLayer = createSvgEl("g", { id: "layer-marcos" });
  const prisms = byId.prisms?.coordinates || [];
  let prismExtD = "";
  let prismTopD = "";

  for (const poly of prisms) {
    if (!Array.isArray(poly) || poly.length === 0) continue;
    prismExtD += buildExtrusionD(poly, 4.5) + " ";
    prismTopD += ringsToPathD(poly) + " ";
  }

  if (prismExtD.trim()) {
    marcosLayer.appendChild(
      createSvgEl("path", {
        d: prismExtD.trim(),
        fill: "#666660",
        stroke: "#333333",
        "stroke-width": 0.8
      })
    );
  }
  if (prismTopD.trim()) {
    marcosLayer.appendChild(
      createSvgEl("path", {
        d: prismTopD.trim(),
        fill: "#8A8A80",
        stroke: "#333333",
        "stroke-width": 0.9
      })
    );
  }
  svg.appendChild(marcosLayer);

  // 7. #layer-overlay (#layer-grid + #layer-rotulos)
  const overlayLayer = createSvgEl("g", { id: "layer-overlay" });
  const gridGroup = createSvgEl("g", { id: "layer-grid" });
  const gridStep = Math.max(100, Math.round(width / 10 / 50) * 50 || 200);
  const startX = Math.ceil(minX / gridStep) * gridStep;
  const startY = Math.ceil(minY / gridStep) * gridStep;

  for (let x = startX; x < minX + width; x += gridStep) {
    gridGroup.appendChild(
      createSvgEl("line", {
        x1: x,
        y1: minY,
        x2: x,
        y2: minY + height,
        stroke: "#333333",
        "stroke-width": 0.9,
        "stroke-opacity": 0.18,
        "stroke-dasharray": "6 8"
      })
    );
  }
  for (let y = startY; y < minY + height; y += gridStep) {
    gridGroup.appendChild(
      createSvgEl("line", {
        x1: minX,
        y1: y,
        x2: minX + width,
        y2: y,
        stroke: "#333333",
        "stroke-width": 0.9,
        "stroke-opacity": 0.18,
        "stroke-dasharray": "6 8"
      })
    );
  }
  overlayLayer.appendChild(gridGroup);

  const labelsGroup = createSvgEl("g", { id: "layer-rotulos" });
  const labelFontSize = Math.max(12, Math.round(width / 70));
  for (const dist of districtGeoms) {
    if (!dist.ring || dist.ring.length < 3 || !dist.name) continue;
    const [lx, ly] = getPolygonCentroid(dist.ring);
    labelsGroup.appendChild(
      createSvgEl(
        "text",
        {
          x: lx.toFixed(1),
          y: ly.toFixed(1),
          "text-anchor": "middle",
          "font-family": "Georgia, 'Times New Roman', serif",
          "font-size": labelFontSize,
          "font-weight": 700,
          "letter-spacing": "0.06em",
          fill: "#231f1c",
          stroke: "#E5E5DA",
          "stroke-width": Math.max(3, labelFontSize * 0.28).toFixed(1),
          "stroke-linejoin": "round",
          "paint-order": "stroke"
        },
        dist.name.toUpperCase()
      )
    );
  }
  overlayLayer.appendChild(labelsGroup);
  svg.appendChild(overlayLayer);

  // Apply visibility flags without re-rendering
  const defaultVis = {
    "layer-relevo": true,
    "layer-vias": true,
    "layer-distritos": true,
    "layer-muralhas": true,
    "layer-marcos": true,
    "layer-grid": false,
    "layer-rotulos": false,
    ...(options.layerVisibility || {})
  };

  for (const [id, visible] of Object.entries(defaultVis)) {
    const el = svg.querySelector(`#${id}`);
    if (el) el.style.display = visible === false ? "none" : "";
  }

  container.replaceChildren(svg);

  return {
    svg,
    viewBox,
    width,
    height,
    data: rawData,
    isGeoJson: true,
    stats: {
      buildingCount: buildings.length,
      districtCount: districtGeoms.length,
      landmarkCount: prisms.length,
      seed
    }
  };
}
```

### `js/prng.js`

```js
/**
 * Normalizes a numeric or string seed into an unsigned 32-bit integer.
 * @param {number|string} seed
 * @returns {number}
 */
export function normalizeSeed(seed) {
  if (typeof seed === "number" && Number.isFinite(seed)) {
    return (Math.floor(seed) >>> 0) || 1;
  }
  const str = String(seed ?? "17254208");
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

/**
 * Deterministic Mulberry32 PRNG returning floats in [0, 1).
 * @param {number|string} seed
 * @returns {() => number}
 */
export function mulberry32(seed) {
  let state = normalizeSeed(seed);
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Creates a deterministic PRNG helper object from a seed.
 * @param {number|string} seed
 */
export function createPRNG(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    chance(probability) {
      return next() < probability;
    },
    pick(items) {
      if (!items || items.length === 0) return undefined;
      return items[Math.floor(next() * items.length)];
    }
  };
}
```

### `js/geometry.js`

```js
/**
 * Ray-casting point-in-polygon test.
 * @param {[number, number]} point
 * @param {Array<[number, number]>} polygon
 * @returns {boolean}
 */
export function pointInPolygon(point, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  const [px, py] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersects =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Axis-aligned bounding box of a point list.
 * @param {Array<[number, number]>} points
 */
export function getBoundingBox(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY
  };
}

/**
 * Computes area-weighted centroid of a polygon, falling back to an interior
 * sampled point when the polygon is strongly concave.
 * @param {Array<[number, number]>} polygon
 * @returns {[number, number]}
 */
export function getPolygonCentroid(polygon) {
  if (!Array.isArray(polygon) || polygon.length === 0) return [0, 0];
  let signedArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < polygon.length; i += 1) {
    const [x0, y0] = polygon[i];
    const [x1, y1] = polygon[(i + 1) % polygon.length];
    const cross = x0 * y1 - x1 * y0;
    signedArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  signedArea *= 0.5;
  if (Math.abs(signedArea) > 1e-5) {
    const candidate = [cx / (6 * signedArea), cy / (6 * signedArea)];
    if (pointInPolygon(candidate, polygon)) {
      return candidate;
    }
  }

  const bbox = getBoundingBox(polygon);
  const steps = 8;
  for (let gy = 1; gy < steps; gy += 1) {
    for (let gx = 1; gx < steps; gx += 1) {
      const pt = [
        bbox.minX + (bbox.width * gx) / steps,
        bbox.minY + (bbox.height * gy) / steps
      ];
      if (pointInPolygon(pt, polygon)) {
        return pt;
      }
    }
  }

  return [bbox.minX + bbox.width / 2, bbox.minY + bbox.height / 2];
}

/**
 * Shortest distance from point to segment AB plus closest point and segment angle.
 * @param {[number, number]} point
 * @param {[number, number]} a
 * @param {[number, number]} b
 */
export function distancePointToSegment(point, a, b) {
  const [px, py] = point;
  const [ax, ay] = a;
  const [bx, by] = b;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const dist = Math.hypot(px - cx, py - cy);
  return {
    distance: dist,
    closest: [cx, cy],
    angle: Math.atan2(dy, dx)
  };
}

/**
 * Minimum distance from a point to a polyline (or closed polygon perimeter).
 * @param {[number, number]} point
 * @param {Array<[number, number]>} points
 * @param {boolean} closed
 */
export function distancePointToPolyline(point, points, closed = false) {
  let best = { distance: Infinity, closest: point, angle: 0 };
  if (!Array.isArray(points) || points.length < 2) return best;

  const limit = closed ? points.length : points.length - 1;
  for (let i = 0; i < limit; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const res = distancePointToSegment(point, a, b);
    if (res.distance < best.distance) {
      best = res;
    }
  }
  return best;
}

/**
 * Returns the orientation angle (radians) of the longest edge of a polygon.
 * @param {Array<[number, number]>} polygon
 * @returns {number}
 */
export function polygonPrimaryAngle(polygon) {
  if (!Array.isArray(polygon) || polygon.length < 2) return 0;
  let longest = 0;
  let bestAngle = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const [x0, y0] = polygon[i];
    const [x1, y1] = polygon[(i + 1) % polygon.length];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len > longest) {
      longest = len;
      bestAngle = Math.atan2(dy, dx);
    }
  }
  return bestAngle;
}

/**
 * Returns the 4 rotated corner points of a centered rectangle.
 * @param {number} cx
 * @param {number} cy
 * @param {number} w
 * @param {number} h
 * @param {number} angleRad
 * @returns {Array<[number, number]>}
 */
export function getRotatedRectCorners(cx, cy, w, h, angleRad) {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const hw = w / 2;
  const hh = h / 2;
  const local = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh]
  ];
  return local.map(([lx, ly]) => [
    cx + lx * cos - ly * sin,
    cy + lx * sin + ly * cos
  ]);
}

/**
 * Computes an AABB object `{ minX, minY, maxX, maxY }` from corner points.
 * @param {Array<[number, number]>} points
 */
export function getPointsAABB(points) {
  return getBoundingBox(points);
}

/**
 * Checks whether two AABBs overlap with optional safety padding.
 * @param {{minX:number, minY:number, maxX:number, maxY:number}} a
 * @param {{minX:number, minY:number, maxX:number, maxY:number}} b
 * @param {number} padding
 * @returns {boolean}
 */
export function aabbOverlap(a, b, padding = 0) {
  return (
    a.minX - padding < b.maxX &&
    a.maxX + padding > b.minX &&
    a.minY - padding < b.maxY &&
    a.maxY + padding > b.minY
  );
}

/**
 * Ensures the center and all 4 corners of a rotated rectangle lie inside a polygon.
 * @param {number} cx
 * @param {number} cy
 * @param {number} w
 * @param {number} h
 * @param {number} angleRad
 * @param {Array<[number, number]>} polygon
 * @returns {boolean}
 */
export function rectInsidePolygon(cx, cy, w, h, angleRad, polygon) {
  if (!pointInPolygon([cx, cy], polygon)) return false;
  const corners = getRotatedRectCorners(cx, cy, w, h, angleRad);
  return corners.every((corner) => pointInPolygon(corner, polygon));
}

/**
 * Samples positions along the interior edges of a polygon, inset inward by `inset`.
 * Useful for `alinhamento: "contorno_borda"`.
 * @param {Array<[number, number]>} polygon
 * @param {number} step
 * @param {number} inset
 * @returns {Array<{x: number, y: number, angle: number}>}
 */
export function sampleInteriorEdgePositions(polygon, step, inset) {
  const positions = [];
  if (!Array.isArray(polygon) || polygon.length < 3) return positions;

  for (let i = 0; i < polygon.length; i += 1) {
    const [x0, y0] = polygon[i];
    const [x1, y1] = polygon[(i + 1) % polygon.length];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < step) continue;

    const ux = dx / len;
    const uy = dy / len;
    const angle = Math.atan2(dy, dx);

    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const n1 = [-uy, ux];
    const n2 = [uy, -ux];
    const probeDist = Math.max(4, Math.min(inset, 12));
    const inward = pointInPolygon(
      [mx + n1[0] * probeDist, my + n1[1] * probeDist],
      polygon
    )
      ? n1
      : n2;

    const margin = Math.max(step * 0.5, inset * 0.6);
    for (let d = margin; d <= len - margin; d += step) {
      const px = x0 + ux * d + inward[0] * inset;
      const py = y0 + uy * d + inward[1] * inset;
      if (pointInPolygon([px, py], polygon)) {
        positions.push({ x: px, y: py, angle });
      }
    }
  }

  return positions;
}

/**
 * Subdivides a closed polygon using Chaikin's corner-cutting algorithm
 * to produce organic coastlines, forest edges, and natural plateau contours.
 * @param {Array<[number, number]>} points
 * @param {number} iterations
 * @returns {Array<[number, number]>}
 */
export function smoothClosedPolygon(points, iterations = 2) {
  if (!Array.isArray(points) || points.length < 3) return points || [];
  let current = points;
  for (let it = 0; it < iterations; it += 1) {
    const next = [];
    for (let i = 0; i < current.length; i += 1) {
      const [x0, y0] = current[i];
      const [x1, y1] = current[(i + 1) % current.length];
      next.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1]);
      next.push([0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
    }
    current = next;
  }
  return current;
}

/**
 * Subdivides an open polyline while preserving its start and end anchors.
 * @param {Array<[number, number]>} points
 * @param {number} iterations
 * @returns {Array<[number, number]>}
 */
export function smoothOpenPolyline(points, iterations = 2) {
  if (!Array.isArray(points) || points.length < 3) return points || [];
  let current = points;
  for (let it = 0; it < iterations; it += 1) {
    const next = [current[0]];
    for (let i = 0; i < current.length - 1; i += 1) {
      const [x0, y0] = current[i];
      const [x1, y1] = current[i + 1];
      next.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1]);
      next.push([0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}
```

### `js/svg-builder.js`

```js
export const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Creates an SVG DOM element with attributes and optional text content.
 * @param {string} tag
 * @param {Record<string, string|number>} attrs
 * @param {string|null} textContent
 * @returns {SVGElement}
 */
export function createSvgEl(tag, attrs = {}, textContent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) {
      el.setAttribute(key, String(value));
    }
  }
  if (textContent !== null && textContent !== undefined) {
    el.textContent = String(textContent);
  }
  return el;
}

/**
 * Formats an array of `[x, y]` points into an SVG `points` attribute string.
 * @param {Array<[number, number]>} points
 * @returns {string}
 */
export function pointsToAttr(points) {
  return points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

/**
 * Adjusts a `#rrggbb` hex color brightness by `delta` (-255..255).
 * @param {string} hex
 * @param {number} delta
 * @returns {string}
 */
export function adjustHexColor(hex, delta) {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? "").trim());
  if (!match) return hex || "#9c5a44";
  const num = parseInt(match[1], 16);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((num >> 16) & 0xff) + delta);
  const g = clamp(((num >> 8) & 0xff) + delta);
  const b = clamp((num & 0xff) + delta);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Builds SVG `<defs>` containing cartographic patterns and hard drop-shadow filter.
 * @param {Record<string, string>} estiloGlobal
 * @returns {SVGDefsElement}
 */
export function buildDefs(estiloGlobal) {
  const defs = createSvgEl("defs");
  const outline = estiloGlobal?.cor_contorno || "#231f1c";
  const shadow = estiloGlobal?.cor_sombra || "#231f1c";

  // Water ripple pattern
  const waterPattern = createSvgEl("pattern", {
    id: "pattern-agua",
    width: 36,
    height: 22,
    patternUnits: "userSpaceOnUse"
  });
  waterPattern.appendChild(
    createSvgEl("path", {
      d: "M 2 7 Q 9 3 16 7 T 30 7",
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": 1.1,
      "stroke-opacity": 0.25,
      "stroke-linecap": "round"
    })
  );
  waterPattern.appendChild(
    createSvgEl("path", {
      d: "M 10 17 Q 18 13 26 17",
      fill: "none",
      stroke: "#23404f",
      "stroke-width": 1,
      "stroke-opacity": 0.2,
      "stroke-linecap": "round"
    })
  );
  defs.appendChild(waterPattern);

  // Organic forest canopy pattern (140x140)
  const forestPattern = createSvgEl("pattern", {
    id: "pattern-floresta",
    width: 140,
    height: 140,
    patternUnits: "userSpaceOnUse"
  });
  const canopies = [
    { cx: 18, cy: 20, r: 13, fill: "#6f8756" },
    { cx: 48, cy: 16, r: 10, fill: "#7d9662" },
    { cx: 82, cy: 24, r: 14, fill: "#677f4f" },
    { cx: 118, cy: 18, r: 11, fill: "#78915e" },
    { cx: 32, cy: 52, r: 12, fill: "#768f5c" },
    { cx: 68, cy: 56, r: 15, fill: "#6b8352" },
    { cx: 106, cy: 54, r: 12, fill: "#7e9763" },
    { cx: 16, cy: 88, r: 11, fill: "#7c9561" },
    { cx: 50, cy: 92, r: 14, fill: "#698151" },
    { cx: 88, cy: 88, r: 12, fill: "#758e5b" },
    { cx: 124, cy: 92, r: 13, fill: "#6d8554" },
    { cx: 28, cy: 122, r: 13, fill: "#6b8352" },
    { cx: 66, cy: 124, r: 11, fill: "#7b9460" },
    { cx: 104, cy: 122, r: 14, fill: "#688050" }
  ];
  for (const c of canopies) {
    forestPattern.appendChild(
      createSvgEl("circle", {
        cx: c.cx + 2,
        cy: c.cy + 2.5,
        r: c.r,
        fill: shadow,
        "fill-opacity": 0.22
      })
    );
    forestPattern.appendChild(
      createSvgEl("circle", {
        cx: c.cx,
        cy: c.cy,
        r: c.r,
        fill: c.fill,
        stroke: outline,
        "stroke-width": 1.1,
        "stroke-opacity": 0.5
      })
    );
    forestPattern.appendChild(
      createSvgEl("circle", {
        cx: c.cx - c.r * 0.28,
        cy: c.cy - c.r * 0.28,
        r: c.r * 0.36,
        fill: "#a8bf8c",
        "fill-opacity": 0.42
      })
    );
  }
  defs.appendChild(forestPattern);

  // Cliff escarpment diagonal hatching pattern
  const cliffPattern = createSvgEl("pattern", {
    id: "pattern-penhasco",
    width: 10,
    height: 10,
    patternUnits: "userSpaceOnUse",
    patternTransform: "rotate(35)"
  });
  cliffPattern.appendChild(
    createSvgEl("line", {
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 10,
      stroke: outline,
      "stroke-width": 1.6,
      "stroke-opacity": 0.24
    })
  );
  defs.appendChild(cliffPattern);

  // Hard offset drop-shadow filter (no blur for crisp cartographic/pixel-art look)
  const hardShadow = createSvgEl("filter", {
    id: "filter-sombra-dura",
    x: "-25%",
    y: "-25%",
    width: "160%",
    height: "160%"
  });
  hardShadow.appendChild(
    createSvgEl("feDropShadow", {
      dx: 3,
      dy: 4,
      stdDeviation: 0,
      "flood-color": shadow,
      "flood-opacity": 0.4
    })
  );
  defs.appendChild(hardShadow);

  return defs;
}
```

### `js/layers/terrain.js`

```js
import { smoothClosedPolygon, smoothOpenPolyline } from "../geometry.js";
import { createSvgEl, pointsToAttr } from "../svg-builder.js";

/**
 * Renders the `#layer-base` background rectangle.
 * @param {{ largura: number, altura: number }} dimensoes
 * @param {Record<string, string>} estilo
 * @returns {SVGGElement}
 */
export function renderBaseLayer(dimensoes, estilo) {
  const layer = createSvgEl("g", { id: "layer-base" });
  layer.appendChild(
    createSvgEl("rect", {
      x: 0,
      y: 0,
      width: dimensoes.largura,
      height: dimensoes.altura,
      fill: estilo.cor_terra_base || "#efe9d8"
    })
  );
  return layer;
}

/**
 * Renders `#layer-relevo` sorted ascending by `elevacao` with organic Chaikin
 * contours, escarpment shadows for plateaus, and sinuous rivers/canals.
 * @param {Array<object>} relevo
 * @param {Record<string, string>} estilo
 * @returns {SVGGElement}
 */
export function renderTerrainLayer(relevo, estilo) {
  const layer = createSvgEl("g", { id: "layer-relevo" });
  if (!Array.isArray(relevo)) return layer;

  const outline = estilo.cor_contorno || "#231f1c";
  const shadowColor = estilo.cor_sombra || "#231f1c";
  const sorted = [...relevo].sort(
    (a, b) => Number(a?.elevacao ?? 0) - Number(b?.elevacao ?? 0)
  );

  for (const feature of sorted) {
    // Handle river / canal polylines before polygon check
    if (
      feature?.tipo === "rio" &&
      Array.isArray(feature.pontos) &&
      feature.pontos.length >= 2
    ) {
      const riverPts =
        feature.suavizar === false
          ? feature.pontos
          : smoothOpenPolyline(feature.pontos, 2);
      const ptsAttr = pointsToAttr(riverPts);
      const w = Number(feature.largura ?? 28);

      const group = createSvgEl("g", {
        class: "relevo-item relevo-rio",
        "data-id": feature.id || ""
      });
      group.appendChild(
        createSvgEl("polyline", {
          points: ptsAttr,
          fill: "none",
          stroke: outline,
          "stroke-width": w + 4,
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polyline", {
          points: ptsAttr,
          fill: "none",
          stroke: feature.cor_superficie || "#366d8c",
          "stroke-width": w,
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polyline", {
          points: ptsAttr,
          fill: "none",
          stroke: "#89b8d1",
          "stroke-width": Math.max(2, w * 0.18),
          "stroke-dasharray": "10 14",
          "stroke-opacity": 0.45,
          "stroke-linecap": "round"
        })
      );
      layer.appendChild(group);
      continue;
    }

    if (!Array.isArray(feature?.poligono) || feature.poligono.length < 3) {
      continue;
    }

    const poly =
      feature.suavizar === false
        ? feature.poligono
        : smoothClosedPolygon(feature.poligono, 2);

    const group = createSvgEl("g", {
      class: `relevo-item relevo-${feature.tipo || "campina"}`,
      "data-id": feature.id || ""
    });
    const ptsAttr = pointsToAttr(poly);
    const elev = Number(feature.elevacao ?? 0);

    if (feature.tipo === "plato") {
      const dx = -8 * Math.max(1, elev);
      const dy = 10 * Math.max(1, elev);
      const shadowPoints = poly.map(([x, y]) => [x + dx, y + dy]);

      // Escarpment shadow shifted south-west to convey height
      group.appendChild(
        createSvgEl("polygon", {
          points: pointsToAttr(shadowPoints),
          fill: shadowColor,
          "fill-opacity": 0.48
        })
      );

      // Cliff hatching along the escarpment
      group.appendChild(
        createSvgEl("polygon", {
          points: pointsToAttr(shadowPoints),
          fill: "url(#pattern-penhasco)",
          "fill-opacity": 0.58
        })
      );

      // Main plateau surface
      group.appendChild(
        createSvgEl("polygon", {
          points: ptsAttr,
          fill: feature.cor_superficie || "#d8ccb5",
          stroke: outline,
          "stroke-width": 3,
          "stroke-linejoin": "round"
        })
      );

      // Inner crisp rim highlight for stepped depth
      group.appendChild(
        createSvgEl("polygon", {
          points: ptsAttr,
          fill: "none",
          stroke: "#ffffff",
          "stroke-width": 1.2,
          "stroke-opacity": 0.25,
          "stroke-linejoin": "round"
        })
      );
    } else if (feature.tipo === "oceano") {
      group.appendChild(
        createSvgEl("polygon", {
          points: ptsAttr,
          fill: feature.cor_superficie || "#7fa0b2",
          stroke: outline,
          "stroke-width": 2.2,
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polygon", {
          points: ptsAttr,
          fill: "url(#pattern-agua)"
        })
      );
    } else if (feature.tipo === "floresta") {
      group.appendChild(
        createSvgEl("polygon", {
          points: ptsAttr,
          fill: feature.cor_superficie || "#97ae7d",
          stroke: outline,
          "stroke-width": 1.5,
          "stroke-opacity": 0.42,
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polygon", {
          points: ptsAttr,
          fill: "url(#pattern-floresta)"
        })
      );
    } else {
      group.appendChild(
        createSvgEl("polygon", {
          points: ptsAttr,
          fill: feature.cor_superficie || "#e4ddc6",
          stroke: outline,
          "stroke-width": 1,
          "stroke-opacity": 0.2,
          "stroke-linejoin": "round"
        })
      );
    }

    layer.appendChild(group);
  }

  return layer;
}
```

### `js/layers/infrastructure.js`

```js
import { distancePointToPolyline, smoothOpenPolyline } from "../geometry.js";
import { createSvgEl, pointsToAttr } from "../svg-builder.js";

/**
 * Renders `#layer-vias`: primary roads, secondary roads, stairways, and bridges.
 * @param {object} vias
 * @param {Record<string, string>} estilo
 * @returns {SVGGElement}
 */
export function renderViasLayer(vias, estilo) {
  const layer = createSvgEl("g", { id: "layer-vias" });
  if (!vias || typeof vias !== "object") return layer;

  const outline = estilo.cor_contorno || "#231f1c";
  const roadColor = estilo.cor_estrada || "#d9ccb4";
  const wallColor = estilo.cor_muralha || "#4a443f";

  const drawRoadList = (list, defaultWidth, kindClass) => {
    if (!Array.isArray(list)) return;
    for (const via of list) {
      if (!Array.isArray(via?.pontos) || via.pontos.length < 2) continue;
      const w = Number(via.largura ?? defaultWidth);
      const roadPoints =
        via.suavizar !== false && via.pontos.length >= 3
          ? smoothOpenPolyline(via.pontos, 2)
          : via.pontos;
      const pts = pointsToAttr(roadPoints);
      const group = createSvgEl("g", {
        class: `via-item ${kindClass}`,
        "data-id": via.id || ""
      });

      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: outline,
          "stroke-width": w + 4,
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: roadColor,
          "stroke-width": w,
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        })
      );
      layer.appendChild(group);
    }
  };

  // Secondary roads underneath primary roads
  drawRoadList(vias.estrada_secundaria, 8, "via-secundaria");
  drawRoadList(vias.estrada_principal, 13, "via-principal");

  // Bridges / piers
  if (Array.isArray(vias.ponte)) {
    for (const ponte of vias.ponte) {
      if (!Array.isArray(ponte?.pontos) || ponte.pontos.length < 2) continue;
      const w = Number(ponte.largura ?? 14);
      const pts = pointsToAttr(ponte.pontos);
      const group = createSvgEl("g", {
        class: "via-item via-ponte",
        "data-id": ponte.id || ""
      });

      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: outline,
          "stroke-width": w + 5,
          "stroke-linecap": "butt",
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: wallColor,
          "stroke-width": w + 2,
          "stroke-linecap": "butt",
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: "#b59d7e",
          "stroke-width": w - 3,
          "stroke-linecap": "butt",
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: outline,
          "stroke-width": w - 3,
          "stroke-dasharray": "2 6",
          "stroke-opacity": 0.4,
          "stroke-linecap": "butt"
        })
      );

      layer.appendChild(group);
    }
  }

  // Stairways connecting plateau elevations
  if (Array.isArray(vias.escadaria)) {
    for (const escada of vias.escadaria) {
      if (!Array.isArray(escada?.pontos) || escada.pontos.length < 2) continue;
      const w = Number(escada.largura ?? 13);
      const pts = pointsToAttr(escada.pontos);
      const group = createSvgEl("g", {
        class: "via-item via-escadaria",
        "data-id": escada.id || ""
      });

      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: outline,
          "stroke-width": w + 4,
          "stroke-linecap": "butt",
          "stroke-linejoin": "round"
        })
      );
      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: "#c9bea9",
          "stroke-width": w,
          "stroke-linecap": "butt",
          "stroke-linejoin": "round"
        })
      );
      // Transversal steps
      group.appendChild(
        createSvgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: outline,
          "stroke-width": Math.max(4, w - 2),
          "stroke-dasharray": "3 5",
          "stroke-opacity": 0.7,
          "stroke-linecap": "butt"
        })
      );

      layer.appendChild(group);
    }
  }

  return layer;
}

/**
 * Renders `#layer-muralhas`: fortified walls, vertex towers, and twin-tower gates.
 * @param {Array<object>} muralhas
 * @param {Array<object>} portoes
 * @param {Record<string, string>} estilo
 * @returns {SVGGElement}
 */
export function renderMuralhasLayer(muralhas, portoes, estilo) {
  const layer = createSvgEl("g", { id: "layer-muralhas" });
  const outline = estilo.cor_contorno || "#231f1c";
  const wallColor = estilo.cor_muralha || "#4a443f";
  const roadColor = estilo.cor_estrada || "#d9ccb4";
  const shadowColor = estilo.cor_sombra || "#231f1c";

  const safeMuralhas = Array.isArray(muralhas) ? muralhas : [];
  const safePortoes = Array.isArray(portoes) ? portoes : [];

  for (const muralha of safeMuralhas) {
    if (!Array.isArray(muralha?.pontos) || muralha.pontos.length < 2) continue;
    const closed = muralha.fechada !== false && muralha.pontos.length >= 3;
    const thickness = Number(muralha.espessura ?? 7);
    const tag = closed ? "polygon" : "polyline";
    const ptsAttr = pointsToAttr(muralha.pontos);

    const group = createSvgEl("g", {
      class: "muralha-item",
      "data-id": muralha.id || ""
    });

    // Subtle wall drop shadow
    const shadowPts = muralha.pontos.map(([x, y]) => [x + 2, y + 3]);
    group.appendChild(
      createSvgEl(tag, {
        points: pointsToAttr(shadowPts),
        fill: "none",
        stroke: shadowColor,
        "stroke-width": thickness + 3,
        "stroke-opacity": 0.35,
        "stroke-linejoin": "round",
        "stroke-linecap": "round"
      })
    );

    // Dark outer casing
    group.appendChild(
      createSvgEl(tag, {
        points: ptsAttr,
        fill: "none",
        stroke: outline,
        "stroke-width": thickness + 3.5,
        "stroke-linejoin": "round",
        "stroke-linecap": "round"
      })
    );

    // Main masonry wall fill
    group.appendChild(
      createSvgEl(tag, {
        points: ptsAttr,
        fill: "none",
        stroke: wallColor,
        "stroke-width": thickness,
        "stroke-linejoin": "round",
        "stroke-linecap": "round"
      })
    );

    // Inner stone parapet highlight
    group.appendChild(
      createSvgEl(tag, {
        points: ptsAttr,
        fill: "none",
        stroke: "#857c74",
        "stroke-width": Math.max(1.2, thickness * 0.28),
        "stroke-linejoin": "round",
        "stroke-linecap": "round"
      })
    );

    // Bastion towers on vertices (skipping vertices right next to gates)
    for (const [vx, vy] of muralha.pontos) {
      const nearGate = safePortoes.some(
        (g) =>
          Array.isArray(g?.pos) &&
          Math.hypot(g.pos[0] - vx, g.pos[1] - vy) < 24
      );
      if (nearGate) continue;

      const towerR = thickness * 0.85 + 1.5;
      group.appendChild(
        createSvgEl("circle", {
          cx: vx + 1.8,
          cy: vy + 2.2,
          r: towerR,
          fill: shadowColor,
          "fill-opacity": 0.4
        })
      );
      group.appendChild(
        createSvgEl("circle", {
          cx: vx,
          cy: vy,
          r: towerR,
          fill: wallColor,
          stroke: outline,
          "stroke-width": 2
        })
      );
      group.appendChild(
        createSvgEl("circle", {
          cx: vx,
          cy: vy,
          r: towerR * 0.42,
          fill: "#7c736b"
        })
      );
    }

    layer.appendChild(group);
  }

  // Render gates with flanking towers and road passage
  for (const portao of safePortoes) {
    if (!Array.isArray(portao?.pos) || portao.pos.length < 2) continue;
    const [gx, gy] = portao.pos;
    const gateWidth = Number(portao.largura ?? 24);

    let angleRad = Number.isFinite(portao.angulo)
      ? (portao.angulo * Math.PI) / 180
      : 0;

    if (!Number.isFinite(portao.angulo) && safeMuralhas.length > 0) {
      let bestDist = Infinity;
      for (const muralha of safeMuralhas) {
        if (!Array.isArray(muralha?.pontos) || muralha.pontos.length < 2) {
          continue;
        }
        const closed = muralha.fechada !== false && muralha.pontos.length >= 3;
        const hit = distancePointToPolyline([gx, gy], muralha.pontos, closed);
        if (hit.distance < bestDist) {
          bestDist = hit.distance;
          angleRad = hit.angle;
        }
      }
    }

    const angleDeg = (angleRad * 180) / Math.PI;
    const halfGap = gateWidth / 2;
    const towerR = 6.5;

    const gateGroup = createSvgEl("g", {
      class: "portao-item",
      "data-id": portao.id || "",
      transform: `translate(${gx.toFixed(1)}, ${gy.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`
    });

    // Clear road passage cutting across the wall
    gateGroup.appendChild(
      createSvgEl("rect", {
        x: -halfGap,
        y: -8,
        width: gateWidth,
        height: 16,
        fill: roadColor
      })
    );

    // Threshold lintel line
    gateGroup.appendChild(
      createSvgEl("line", {
        x1: -halfGap,
        y1: 0,
        x2: halfGap,
        y2: 0,
        stroke: outline,
        "stroke-width": 1.6,
        "stroke-dasharray": "3 3",
        "stroke-opacity": 0.65
      })
    );

    // Flanking twin gate towers
    for (const side of [-1, 1]) {
      const tx = side * (halfGap + 2);
      gateGroup.appendChild(
        createSvgEl("circle", {
          cx: tx + 1.5,
          cy: 2,
          r: towerR,
          fill: shadowColor,
          "fill-opacity": 0.4
        })
      );
      gateGroup.appendChild(
        createSvgEl("circle", {
          cx: tx,
          cy: 0,
          r: towerR,
          fill: wallColor,
          stroke: outline,
          "stroke-width": 2
        })
      );
      gateGroup.appendChild(
        createSvgEl("circle", {
          cx: tx,
          cy: 0,
          r: 2.6,
          fill: "#91877e"
        })
      );
    }

    layer.appendChild(gateGroup);
  }

  return layer;
}
```

### `js/layers/districts.js`

```js
import {
  aabbOverlap,
  distancePointToPolyline,
  getBoundingBox,
  getPointsAABB,
  getPolygonCentroid,
  getRotatedRectCorners,
  pointInPolygon,
  polygonPrimaryAngle,
  rectInsidePolygon,
  sampleInteriorEdgePositions,
  smoothOpenPolyline
} from "../geometry.js";
import { adjustHexColor, createSvgEl, pointsToAttr } from "../svg-builder.js";

const DENSITY_CONFIG = {
  alta: { minSpacing: 2.2, attemptsFactor: 1.35 },
  media: { minSpacing: 8, attemptsFactor: 0.85 },
  baixa: { minSpacing: 22, attemptsFactor: 0.5 }
};

/**
 * Collects all obstacle polylines (roads, stairs, bridges, rivers/canals, walls)
 * and landmark/internal-plaza circles so procedural buildings never overlap them.
 */
function buildObstacles(context) {
  const viaLines = [];
  const vias = context?.vias || {};
  for (const key of [
    "estrada_principal",
    "estrada_secundaria",
    "escadaria",
    "ponte"
  ]) {
    const list = vias[key];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (Array.isArray(item?.pontos) && item.pontos.length >= 2) {
        const pts =
          (key === "estrada_principal" || key === "estrada_secundaria") &&
          item.suavizar !== false &&
          item.pontos.length >= 3
            ? smoothOpenPolyline(item.pontos, 2)
            : item.pontos;
        viaLines.push({
          pontos: pts,
          halfWidth: Number(item.largura ?? 10) / 2,
          closed: false
        });
      }
    }
  }

  // Include rivers/canals from relevo as road-like water barriers
  if (Array.isArray(context?.relevo)) {
    for (const item of context.relevo) {
      if (
        item?.tipo === "rio" &&
        Array.isArray(item.pontos) &&
        item.pontos.length >= 2
      ) {
        const pts =
          item.suavizar === false
            ? item.pontos
            : smoothOpenPolyline(item.pontos, 2);
        viaLines.push({
          pontos: pts,
          halfWidth: Number(item.largura ?? 26) / 2,
          closed: false
        });
      }
    }
  }

  const wallLines = [];
  if (Array.isArray(context?.muralhas)) {
    for (const wall of context.muralhas) {
      if (Array.isArray(wall?.pontos) && wall.pontos.length >= 2) {
        wallLines.push({
          pontos: wall.pontos,
          halfWidth: Number(wall.espessura ?? 8) / 2,
          closed: wall.fechada !== false && wall.pontos.length >= 3
        });
      }
    }
  }

  const landmarks = [];
  if (Array.isArray(context?.marcos)) {
    for (const marco of context.marcos) {
      if (Array.isArray(marco?.pos) && marco.pos.length >= 2) {
        landmarks.push({
          x: marco.pos[0],
          y: marco.pos[1],
          radius: Number(marco.raio ?? 26)
        });
      }
    }
  }

  return { viaLines, wallLines, landmarks };
}

/**
 * Checks if a candidate building fits inside the district polygon and clears
 * all roads, rivers, walls, landmarks, internal plazas, and placed buildings.
 */
function canPlaceBuilding(
  cx,
  cy,
  w,
  h,
  angleRad,
  polygon,
  placedAABBs,
  minSpacing,
  obstacles,
  extraCircles = []
) {
  if (!rectInsidePolygon(cx, cy, w, h, angleRad, polygon)) {
    return null;
  }

  const halfDiag = Math.hypot(w, h) * 0.5;

  for (const via of obstacles.viaLines) {
    const hit = distancePointToPolyline([cx, cy], via.pontos, via.closed);
    if (hit.distance < via.halfWidth + halfDiag + 1.5) {
      return null;
    }
  }

  for (const wall of obstacles.wallLines) {
    const hit = distancePointToPolyline([cx, cy], wall.pontos, wall.closed);
    if (hit.distance < wall.halfWidth + halfDiag + 5) {
      return null;
    }
  }

  for (const lm of obstacles.landmarks) {
    if (Math.hypot(cx - lm.x, cy - lm.y) < lm.radius + halfDiag + 6) {
      return null;
    }
  }

  for (const circle of extraCircles) {
    if (Math.hypot(cx - circle.x, cy - circle.y) < circle.radius + halfDiag + 3) {
      return null;
    }
  }

  const corners = getRotatedRectCorners(cx, cy, w, h, angleRad);
  const candidateAABB = getPointsAABB(corners);

  for (const existing of placedAABBs) {
    if (aabbOverlap(candidateAABB, existing, minSpacing)) {
      return null;
    }
  }

  return candidateAABB;
}

/**
 * Creates a 2.5D cartographic building SVG group with hard drop shadow,
 * tinted roof rectangle (with occasional L-wing extension in dense urban zones),
 * dark outline, and subtle roof ridge line.
 */
function createBuildingElement(
  building,
  baseRoofColor,
  outline,
  shadowColor,
  prng,
  allowLShape
) {
  const { cx, cy, w, h, angleRad } = building;
  const deg = (angleRad * 180) / Math.PI;
  const shadeDelta = prng.int(-15, 15);
  const roofFill = adjustHexColor(baseRoofColor, shadeDelta);

  const g = createSvgEl("g", {
    class: "casa-item",
    transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${deg.toFixed(1)})`
  });

  const hasWing = allowLShape && w >= 14 && h >= 10 && prng.chance(0.24);
  const wingW = w * 0.45;
  const wingH = h * 0.45;
  const wingX = prng.chance(0.5) ? -w / 2 : w / 2 - wingW;
  const wingY = h / 2 - 1;

  // 2.5D south-east roof shadow
  g.appendChild(
    createSvgEl("rect", {
      x: (-w / 2 + 2.5).toFixed(1),
      y: (-h / 2 + 2.5).toFixed(1),
      width: w.toFixed(1),
      height: h.toFixed(1),
      rx: 1,
      fill: shadowColor,
      "fill-opacity": 0.38
    })
  );

  if (hasWing) {
    g.appendChild(
      createSvgEl("rect", {
        x: (wingX + 2.5).toFixed(1),
        y: (wingY + 2.5).toFixed(1),
        width: wingW.toFixed(1),
        height: wingH.toFixed(1),
        rx: 1,
        fill: shadowColor,
        "fill-opacity": 0.35
      })
    );
  }

  // Main roof
  g.appendChild(
    createSvgEl("rect", {
      x: (-w / 2).toFixed(1),
      y: (-h / 2).toFixed(1),
      width: w.toFixed(1),
      height: h.toFixed(1),
      rx: 1,
      fill: roofFill,
      stroke: outline,
      "stroke-width": 1.4
    })
  );

  if (hasWing) {
    g.appendChild(
      createSvgEl("rect", {
        x: wingX.toFixed(1),
        y: wingY.toFixed(1),
        width: wingW.toFixed(1),
        height: wingH.toFixed(1),
        rx: 1,
        fill: roofFill,
        stroke: outline,
        "stroke-width": 1.3
      })
    );
  }

  // Subtle roof ridge along longer axis
  if (w >= h) {
    g.appendChild(
      createSvgEl("line", {
        x1: (-w / 2 + 2.5).toFixed(1),
        y1: 0,
        x2: (w / 2 - 2.5).toFixed(1),
        y2: 0,
        stroke: outline,
        "stroke-width": 0.9,
        "stroke-opacity": 0.35
      })
    );
  } else {
    g.appendChild(
      createSvgEl("line", {
        x1: 0,
        y1: (-h / 2 + 2.5).toFixed(1),
        x2: 0,
        y2: (h / 2 - 2.5).toFixed(1),
        stroke: outline,
        "stroke-width": 0.9,
        "stroke-opacity": 0.35
      })
    );
  }

  return g;
}

/**
 * Renders stylized individual trees/orchard accents for nature-restricted districts.
 */
function createTreeElement(x, y, radius, outline, shadowColor, prng) {
  const g = createSvgEl("g", { class: "arvore-distrito" });
  const greens = ["#5d7a47", "#6c8a53", "#4e6b3a"];
  const canopy = prng.pick(greens);

  g.appendChild(
    createSvgEl("circle", {
      cx: (x + 2).toFixed(1),
      cy: (y + 2.2).toFixed(1),
      r: radius.toFixed(1),
      fill: shadowColor,
      "fill-opacity": 0.28
    })
  );
  g.appendChild(
    createSvgEl("circle", {
      cx: x.toFixed(1),
      cy: y.toFixed(1),
      r: radius.toFixed(1),
      fill: canopy,
      stroke: outline,
      "stroke-width": 1.2,
      "stroke-opacity": 0.75
    })
  );
  g.appendChild(
    createSvgEl("circle", {
      cx: (x - radius * 0.28).toFixed(1),
      cy: (y - radius * 0.28).toFixed(1),
      r: (radius * 0.35).toFixed(1),
      fill: "#9ab57c",
      "fill-opacity": 0.55
    })
  );
  return g;
}

/**
 * Renders striped agricultural plots (`campos_cultivo`) inside rural districts.
 */
function renderCultivationFields(fields, outline) {
  const group = createSvgEl("g", { class: "campos-cultivo" });
  if (!Array.isArray(fields)) return group;

  for (const field of fields) {
    if (!Array.isArray(field?.poligono) || field.poligono.length < 3) continue;
    const pts = field.poligono;
    group.appendChild(
      createSvgEl("polygon", {
        points: pointsToAttr(pts),
        fill: field.cor || "#c5b97d",
        stroke: outline,
        "stroke-width": 1.1,
        "stroke-opacity": 0.55
      })
    );
    const bbox = getBoundingBox(pts);
    for (let y = bbox.minY + 6; y < bbox.maxY - 4; y += 7) {
      const x1 = bbox.minX + 4;
      const x2 = bbox.maxX - 4;
      if (pointInPolygon([(x1 + x2) / 2, y], pts)) {
        group.appendChild(
          createSvgEl("line", {
            x1: x1.toFixed(1),
            y1: y.toFixed(1),
            x2: x2.toFixed(1),
            y2: y.toFixed(1),
            stroke: outline,
            "stroke-width": 0.8,
            "stroke-opacity": 0.25,
            "stroke-dasharray": "6 3"
          })
        );
      }
    }
  }
  return group;
}

/**
 * Generates dense urban blocks along a rotated grid leaving narrow alley gaps.
 */
function generateQuarteiroes(distrito, cfg, obstacles, extraCircles, prng) {
  const polygon = distrito.poligono;
  const baseSize = Number(distrito.construcoes?.tamanho_medio ?? 20);
  const restricted = Boolean(distrito.construcoes?.restricao_estrutural);
  const bbox = getBoundingBox(polygon);
  const centerX = bbox.minX + bbox.width / 2;
  const centerY = bbox.minY + bbox.height / 2;

  const axisAngle = Number.isFinite(distrito.construcoes?.eixo_angulo)
    ? (distrito.construcoes.eixo_angulo * Math.PI) / 180
    : polygonPrimaryAngle(polygon);

  const cos = Math.cos(axisAngle);
  const sin = Math.sin(axisAngle);
  const span = Math.hypot(bbox.width, bbox.height) * 0.72;

  const cellW = (restricted ? baseSize * 0.72 : baseSize * 1.05) + cfg.minSpacing;
  const cellH = (restricted ? baseSize * 0.68 : baseSize * 0.8) + cfg.minSpacing;
  const alleyGap = distrito.construcoes?.densidade === "alta" ? 10 : 14;

  const placed = [];
  const placedAABBs = [];

  let rowIdx = 0;
  for (let ly = -span; ly <= span; ly += cellH) {
    const rowAlleyOffset = Math.floor(rowIdx / 3) * alleyGap;
    let colIdx = 0;
    for (let lx = -span; lx <= span; lx += cellW) {
      const colAlleyOffset = Math.floor(colIdx / 4) * alleyGap;
      const gx = lx + colAlleyOffset;
      const gy = ly + rowAlleyOffset;

      const cx = centerX + gx * cos - gy * sin + prng.range(-1.2, 1.2);
      const cy = centerY + gx * sin + gy * cos + prng.range(-1.2, 1.2);

      const w = restricted
        ? baseSize * prng.range(0.62, 0.78)
        : baseSize * prng.range(0.84, 1.24);
      const h = restricted
        ? baseSize * prng.range(0.58, 0.74)
        : baseSize * prng.range(0.58, 0.88);
      const angle = axisAngle + prng.range(-0.05, 0.05);

      if (prng.chance(0.94)) {
        const aabb = canPlaceBuilding(
          cx,
          cy,
          w,
          h,
          angle,
          polygon,
          placedAABBs,
          cfg.minSpacing,
          obstacles,
          extraCircles
        );
        if (aabb) {
          placed.push({ cx, cy, w, h, angleRad: angle });
          placedAABBs.push(aabb);
        }
      }
      colIdx += 1;
    }
    rowIdx += 1;
  }

  return { placed, placedAABBs };
}

/**
 * Generates buildings in concentric rings around a radial center (`eixo_centro`).
 */
function generateRadial(distrito, cfg, obstacles, extraCircles, prng) {
  const polygon = distrito.poligono;
  const baseSize = Number(distrito.construcoes?.tamanho_medio ?? 18);
  const center = Array.isArray(distrito.construcoes?.eixo_centro)
    ? distrito.construcoes.eixo_centro
    : getPolygonCentroid(polygon);

  const bbox = getBoundingBox(polygon);
  const maxRadius = Math.max(
    Math.hypot(bbox.minX - center[0], bbox.minY - center[1]),
    Math.hypot(bbox.maxX - center[0], bbox.minY - center[1]),
    Math.hypot(bbox.minX - center[0], bbox.maxY - center[1]),
    Math.hypot(bbox.maxX - center[0], bbox.maxY - center[1])
  );

  const ringStep = baseSize * 0.92 + cfg.minSpacing;
  const arcStep = baseSize * 1.15 + cfg.minSpacing;

  const placed = [];
  const placedAABBs = [];

  for (let r = ringStep; r <= maxRadius; r += ringStep) {
    const circumference = 2 * Math.PI * r;
    const count = Math.max(6, Math.floor(circumference / arcStep));
    const phase = prng.range(0, Math.PI * 2);

    for (let i = 0; i < count; i += 1) {
      const theta = phase + (i / count) * Math.PI * 2;
      const cx = center[0] + Math.cos(theta) * r;
      const cy = center[1] + Math.sin(theta) * r;

      const w = baseSize * prng.range(0.85, 1.22);
      const h = baseSize * prng.range(0.58, 0.84);
      const angle = theta + Math.PI / 2 + prng.range(-0.04, 0.04);

      const aabb = canPlaceBuilding(
        cx,
        cy,
        w,
        h,
        angle,
        polygon,
        placedAABBs,
        cfg.minSpacing,
        obstacles,
        extraCircles
      );
      if (aabb) {
        placed.push({ cx, cy, w, h, angleRad: angle });
        placedAABBs.push(aabb);
      }
    }
  }

  return { placed, placedAABBs };
}

/**
 * Generates buildings hugging the interior perimeter of the district polygon.
 */
function generateContornoBorda(distrito, cfg, obstacles, extraCircles, prng) {
  const polygon = distrito.poligono;
  const baseSize = Number(distrito.construcoes?.tamanho_medio ?? 18);
  const step = baseSize * 1.15 + cfg.minSpacing;
  const rows = distrito.construcoes?.densidade === "alta" ? 2 : 1;

  const placed = [];
  const placedAABBs = [];

  for (let r = 0; r < rows; r += 1) {
    const inset =
      r === 0 ? baseSize * 0.55 + 6 : baseSize * 1.45 + cfg.minSpacing + 10;
    const candidates = sampleInteriorEdgePositions(polygon, step, inset);

    for (const cand of candidates) {
      const w = baseSize * prng.range(0.88, 1.2);
      const h = baseSize * prng.range(0.62, 0.85);
      const angle = cand.angle + prng.range(-0.05, 0.05);

      const aabb = canPlaceBuilding(
        cand.x,
        cand.y,
        w,
        h,
        angle,
        polygon,
        placedAABBs,
        cfg.minSpacing,
        obstacles,
        extraCircles
      );
      if (aabb) {
        placed.push({ cx: cand.x, cy: cand.y, w, h, angleRad: angle });
        placedAABBs.push(aabb);
      }
    }
  }

  return { placed, placedAABBs };
}

/**
 * Generates scattered buildings with organic rotations (-15deg..+15deg) via PRNG.
 */
function generateOrganico(distrito, cfg, obstacles, extraCircles, prng) {
  const polygon = distrito.poligono;
  const baseSize = Number(distrito.construcoes?.tamanho_medio ?? 18);
  const restricted = Boolean(distrito.construcoes?.restricao_estrutural);
  const bbox = getBoundingBox(polygon);
  const areaEstimate = bbox.width * bbox.height;
  const cellArea = Math.pow(baseSize + cfg.minSpacing, 2);
  const attempts = Math.min(
    750,
    Math.max(45, Math.round((areaEstimate / cellArea) * 2.6 * cfg.attemptsFactor))
  );

  const placed = [];
  const placedAABBs = [];

  for (let i = 0; i < attempts; i += 1) {
    const cx = prng.range(bbox.minX, bbox.maxX);
    const cy = prng.range(bbox.minY, bbox.maxY);

    const w = restricted
      ? baseSize * prng.range(0.6, 0.76)
      : baseSize * prng.range(0.8, 1.22);
    const h = restricted
      ? baseSize * prng.range(0.56, 0.72)
      : baseSize * prng.range(0.6, 0.88);
    const angle = prng.range(-Math.PI / 12, Math.PI / 12);

    const aabb = canPlaceBuilding(
      cx,
      cy,
      w,
      h,
      angle,
      polygon,
      placedAABBs,
      cfg.minSpacing,
      obstacles,
      extraCircles
    );
    if (aabb) {
      placed.push({ cx, cy, w, h, angleRad: angle });
      placedAABBs.push(aabb);
    }
  }

  return { placed, placedAABBs };
}

/**
 * Renders `#layer-distritos` with procedural houses, optional internal plazas/fields,
 * and orchard trees.
 * @param {Array<object>} distritos
 * @param {object} context
 * @param {object} prng
 * @returns {{ layer: SVGGElement, buildingCount: number }}
 */
export function renderDistrictsLayer(distritos, context, prng) {
  const layer = createSvgEl("g", { id: "layer-distritos" });
  if (!Array.isArray(distritos)) {
    return { layer, buildingCount: 0 };
  }

  const outline = context?.estilo?.cor_contorno || "#231f1c";
  const roadColor = context?.estilo?.cor_estrada || "#d9ccb4";
  const shadowColor = context?.estilo?.cor_sombra || "#231f1c";
  const obstacles = buildObstacles(context);
  let buildingCount = 0;

  for (const distrito of distritos) {
    if (!Array.isArray(distrito?.poligono) || distrito.poligono.length < 3) {
      continue;
    }

    const rules = distrito.construcoes || {};
    const densityKey = DENSITY_CONFIG[rules.densidade] ? rules.densidade : "media";
    const cfg = DENSITY_CONFIG[densityKey];
    const alignment = rules.alinhamento || "organico";
    const roofColor = rules.cor_telhado || "#b86b49";
    const restricted = Boolean(rules.restricao_estrutural);
    const allowLShape = !restricted && densityKey === "alta";

    const districtGroup = createSvgEl("g", {
      class: "distrito-item",
      "data-id": distrito.id || ""
    });

    // Optional agricultural plots (`campos_cultivo`)
    if (Array.isArray(distrito.campos_cultivo)) {
      districtGroup.appendChild(
        renderCultivationFields(distrito.campos_cultivo, outline)
      );
    }

    // Optional internal district plazas (`prasas_internas` / `pracas_internas`)
    const internalPlazas =
      distrito.prasas_internas || distrito.pracas_internas || [];
    const extraCircles = [];
    if (Array.isArray(internalPlazas)) {
      for (const plaza of internalPlazas) {
        if (!Array.isArray(plaza?.pos) || plaza.pos.length < 2) continue;
        const r = Number(plaza.raio ?? 16);
        extraCircles.push({ x: plaza.pos[0], y: plaza.pos[1], radius: r });
        districtGroup.appendChild(
          createSvgEl("circle", {
            cx: plaza.pos[0],
            cy: plaza.pos[1],
            r,
            fill: roadColor,
            stroke: outline,
            "stroke-width": 1.5
          })
        );
      }
    }

    let result;
    if (alignment === "quarteiroes") {
      result = generateQuarteiroes(
        distrito,
        cfg,
        obstacles,
        extraCircles,
        prng
      );
    } else if (alignment === "radial") {
      result = generateRadial(distrito, cfg, obstacles, extraCircles, prng);
    } else if (alignment === "contorno_borda") {
      result = generateContornoBorda(
        distrito,
        cfg,
        obstacles,
        extraCircles,
        prng
      );
    } else {
      result = generateOrganico(distrito, cfg, obstacles, extraCircles, prng);
    }

    for (const building of result.placed) {
      districtGroup.appendChild(
        createBuildingElement(
          building,
          roofColor,
          outline,
          shadowColor,
          prng,
          allowLShape
        )
      );
    }
    buildingCount += result.placed.length;

    // Interleave stylized trees/orchards when structural restriction is active
    if (restricted) {
      const bbox = getBoundingBox(distrito.poligono);
      const treeAttempts = 65;
      for (let t = 0; t < treeAttempts; t += 1) {
        const tx = prng.range(bbox.minX + 10, bbox.maxX - 10);
        const ty = prng.range(bbox.minY + 10, bbox.maxY - 10);
        const r = prng.range(5.5, 9.5);
        if (!pointInPolygon([tx, ty], distrito.poligono)) continue;

        const clearsBuildings = result.placedAABBs.every(
          (b) =>
            tx + r + 3 < b.minX ||
            tx - r - 3 > b.maxX ||
            ty + r + 3 < b.minY ||
            ty - r - 3 > b.maxY
        );
        if (!clearsBuildings) continue;

        const clearsRoads = obstacles.viaLines.every(
          (via) =>
            distancePointToPolyline([tx, ty], via.pontos, false).distance >
            via.halfWidth + r + 3
        );
        if (!clearsRoads) continue;

        districtGroup.appendChild(
          createTreeElement(tx, ty, r, outline, shadowColor, prng)
        );
      }
    }

    layer.appendChild(districtGroup);
  }

  return { layer, buildingCount };
}
```

### `js/layers/landmarks.js`

```js
import { createSvgEl, pointsToAttr } from "../svg-builder.js";

const DIRECTION_ANGLES = {
  leste: 0,
  sudeste: 45,
  sul: 90,
  sudoeste: 135,
  oeste: 180,
  noroeste: -135,
  norte: -90,
  nordeste: -45
};

/**
 * Renders `#layer-marcos` for plazas, bastioned fortresses, ornate arcane towers,
 * subterranean entrances, compass roses, and scale bars.
 * @param {Array<object>} marcos
 * @param {Record<string, string>} estilo
 * @returns {SVGGElement}
 */
export function renderLandmarksLayer(marcos, estilo) {
  const layer = createSvgEl("g", { id: "layer-marcos" });
  if (!Array.isArray(marcos)) return layer;

  const outline = estilo.cor_contorno || "#231f1c";
  const wallColor = estilo.cor_muralha || "#4a443f";
  const roadColor = estilo.cor_estrada || "#d9ccb4";
  const shadowColor = estilo.cor_sombra || "#231f1c";

  for (const marco of marcos) {
    if (!Array.isArray(marco?.pos) || marco.pos.length < 2) continue;
    const [x, y] = marco.pos;
    const raio = Number(marco.raio ?? 24);

    const group = createSvgEl("g", {
      class: `marco-item marco-${marco.tipo || "praca"}`,
      "data-id": marco.id || "",
      transform: `translate(${x.toFixed(1)}, ${y.toFixed(1)})`
    });

    if (marco.tipo === "praca") {
      // Paved circular plaza with central fountain/dome
      group.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: raio,
          fill: roadColor,
          stroke: outline,
          "stroke-width": 2.2
        })
      );
      group.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: raio * 0.76,
          fill: "none",
          stroke: outline,
          "stroke-width": 1,
          "stroke-dasharray": "4 4",
          "stroke-opacity": 0.45
        })
      );
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
        group.appendChild(
          createSvgEl("line", {
            x1: (dx * raio * 0.36).toFixed(1),
            y1: (dy * raio * 0.36).toFixed(1),
            x2: (dx * raio * 0.88).toFixed(1),
            y2: (dy * raio * 0.88).toFixed(1),
            stroke: outline,
            "stroke-width": 1,
            "stroke-opacity": 0.35
          })
        );
      }
      group.appendChild(
        createSvgEl("circle", {
          cx: 1.5,
          cy: 2,
          r: raio * 0.3,
          fill: shadowColor,
          "fill-opacity": 0.3
        })
      );
      group.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: raio * 0.3,
          fill: "#7fa0b2",
          stroke: outline,
          "stroke-width": 1.6
        })
      );
      group.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: raio * 0.12,
          fill: "#e7dfd1",
          stroke: outline,
          "stroke-width": 1
        })
      );
    } else if (marco.tipo === "fortaleza") {
      const size = raio * 1.85;
      const half = size / 2;
      const turretR = raio * 0.34;
      const keepSize = size * 0.44;

      // Hard shadow
      group.appendChild(
        createSvgEl("rect", {
          x: (-half + 5).toFixed(1),
          y: (-half + 5).toFixed(1),
          width: size.toFixed(1),
          height: size.toFixed(1),
          fill: shadowColor,
          "fill-opacity": 0.44
        })
      );
      // Outer curtain wall
      group.appendChild(
        createSvgEl("rect", {
          x: (-half).toFixed(1),
          y: (-half).toFixed(1),
          width: size.toFixed(1),
          height: size.toFixed(1),
          fill: "#7d746b",
          stroke: outline,
          "stroke-width": 2.6
        })
      );
      // Inner courtyard
      const court = size * 0.72;
      group.appendChild(
        createSvgEl("rect", {
          x: (-court / 2).toFixed(1),
          y: (-court / 2).toFixed(1),
          width: court.toFixed(1),
          height: court.toFixed(1),
          fill: roadColor,
          stroke: outline,
          "stroke-width": 1.4
        })
      );
      // Central citadel keep
      group.appendChild(
        createSvgEl("rect", {
          x: (-keepSize / 2 + 2.5).toFixed(1),
          y: (-keepSize / 2 + 2.5).toFixed(1),
          width: keepSize.toFixed(1),
          height: keepSize.toFixed(1),
          fill: shadowColor,
          "fill-opacity": 0.35
        })
      );
      group.appendChild(
        createSvgEl("rect", {
          x: (-keepSize / 2).toFixed(1),
          y: (-keepSize / 2).toFixed(1),
          width: keepSize.toFixed(1),
          height: keepSize.toFixed(1),
          fill: "#5b534b",
          stroke: outline,
          "stroke-width": 2
        })
      );
      // Four protruding corner bastion towers
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          group.appendChild(
            createSvgEl("circle", {
              cx: (sx * half + 2).toFixed(1),
              cy: (sy * half + 2.5).toFixed(1),
              r: turretR.toFixed(1),
              fill: shadowColor,
              "fill-opacity": 0.35
            })
          );
          group.appendChild(
            createSvgEl("circle", {
              cx: (sx * half).toFixed(1),
              cy: (sy * half).toFixed(1),
              r: turretR.toFixed(1),
              fill: wallColor,
              stroke: outline,
              "stroke-width": 2
            })
          );
          group.appendChild(
            createSvgEl("circle", {
              cx: (sx * half).toFixed(1),
              cy: (sy * half).toFixed(1),
              r: (turretR * 0.42).toFixed(1),
              fill: "#91877e"
            })
          );
        }
      }
    } else if (marco.tipo === "torre_arcana") {
      // Stepped octagonal base + 8 gothic/arcane buttresses + central spire
      const outerR = raio * 1.12;
      const octPoints = [];
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        octPoints.push([Math.cos(a) * outerR, Math.sin(a) * outerR]);
      }
      const shadowOct = octPoints.map(([px, py]) => [px + 4, py + 4.5]);

      group.appendChild(
        createSvgEl("polygon", {
          points: pointsToAttr(shadowOct),
          fill: shadowColor,
          "fill-opacity": 0.44
        })
      );
      group.appendChild(
        createSvgEl("polygon", {
          points: pointsToAttr(octPoints),
          fill: "#4a5269",
          stroke: outline,
          "stroke-width": 2.4
        })
      );
      // 8 radial buttresses
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4;
        group.appendChild(
          createSvgEl("line", {
            x1: (Math.cos(a) * outerR * 0.56).toFixed(1),
            y1: (Math.sin(a) * outerR * 0.56).toFixed(1),
            x2: (Math.cos(a) * outerR * 0.98).toFixed(1),
            y2: (Math.sin(a) * outerR * 0.98).toFixed(1),
            stroke: outline,
            "stroke-width": 2
          })
        );
      }
      // Inner tower tier
      group.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: outerR * 0.62,
          fill: "#343b52",
          stroke: "#c9a25e",
          "stroke-width": 1.8
        })
      );
      // 4-point arcane star spire
      const sr = outerR * 0.44;
      const ir = outerR * 0.16;
      const starPts = [
        [0, -sr],
        [ir, -ir],
        [sr, 0],
        [ir, ir],
        [0, sr],
        [-ir, ir],
        [-sr, 0],
        [-ir, -ir]
      ];
      group.appendChild(
        createSvgEl("polygon", {
          points: pointsToAttr(starPts),
          fill: "#8ed2e6",
          stroke: outline,
          "stroke-width": 1
        })
      );
      group.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: outerR * 0.12,
          fill: "#f5e6b3",
          stroke: outline,
          "stroke-width": 0.9
        })
      );
    } else if (marco.tipo === "entrada_subterranea") {
      const dirKey = String(marco.direcao_abertura || "sul").toLowerCase();
      const angleDeg = DIRECTION_ANGLES[dirKey] ?? 90;
      const archGroup = createSvgEl("g", {
        transform: `rotate(${angleDeg})`
      });

      const r = raio;
      archGroup.appendChild(
        createSvgEl("path", {
          d: `M ${-r * 0.65} ${-r * 0.9} Q ${-r * 1.15} 0 ${-r * 0.65} ${r * 0.9} L ${r * 0.55} ${r * 0.72} L ${r * 0.55} ${-r * 0.72} Z`,
          fill: "#877c6f",
          stroke: outline,
          "stroke-width": 2,
          "stroke-linejoin": "round"
        })
      );
      archGroup.appendChild(
        createSvgEl("path", {
          d: `M 0 ${-r * 0.48} L ${r * 0.85} ${-r * 0.56} L ${r * 0.85} ${r * 0.56} L 0 ${r * 0.48} Q ${-r * 0.48} 0 0 ${-r * 0.48} Z`,
          fill: "#1a1715",
          stroke: outline,
          "stroke-width": 1.6
        })
      );
      for (const stepX of [r * 0.25, r * 0.52, r * 0.76]) {
        archGroup.appendChild(
          createSvgEl("line", {
            x1: stepX.toFixed(1),
            y1: (-r * 0.42).toFixed(1),
            x2: stepX.toFixed(1),
            y2: (r * 0.42).toFixed(1),
            stroke: "#6f665c",
            "stroke-width": 1.4
          })
        );
      }
      group.appendChild(archGroup);
    } else if (marco.tipo === "rosa_dos_ventos") {
      const r = raio;
      group.appendChild(
        createSvgEl("circle", {
          cx: 0,
          cy: 0,
          r: r * 0.86,
          fill: roadColor,
          "fill-opacity": 0.75,
          stroke: outline,
          "stroke-width": 1.6
        })
      );
      const starPts = [
        [0, -r],
        [r * 0.22, -r * 0.22],
        [r, 0],
        [r * 0.22, r * 0.22],
        [0, r],
        [-r * 0.22, r * 0.22],
        [-r, 0],
        [-r * 0.22, -r * 0.22]
      ];
      group.appendChild(
        createSvgEl("polygon", {
          points: pointsToAttr(starPts),
          fill: "#c9a25e",
          stroke: outline,
          "stroke-width": 1.4
        })
      );
      group.appendChild(
        createSvgEl(
          "text",
          {
            x: 0,
            y: -r - 6,
            "text-anchor": "middle",
            "font-family": "Georgia, serif",
            "font-size": 13,
            "font-weight": 700,
            fill: outline
          },
          "N"
        )
      );
    } else if (marco.tipo === "escala") {
      const totalW = Number(marco.largura ?? raio * 4);
      const segW = totalW / 4;
      const barH = 8;
      for (let i = 0; i < 4; i += 1) {
        group.appendChild(
          createSvgEl("rect", {
            x: (-totalW / 2 + i * segW).toFixed(1),
            y: (-barH / 2).toFixed(1),
            width: segW.toFixed(1),
            height: barH,
            fill: i % 2 === 0 ? outline : roadColor,
            stroke: outline,
            "stroke-width": 1.2
          })
        );
      }
    }

    layer.appendChild(group);
  }

  return layer;
}
```

### `js/layers/overlay.js`

```js
import { getPolygonCentroid } from "../geometry.js";
import { createSvgEl } from "../svg-builder.js";

/**
 * Renders `#layer-overlay` containing `#layer-grid` and `#layer-rotulos`
 * so each sub-layer can be toggled independently in the UI without re-rendering.
 * @param {object} mapData
 * @param {Record<string, string>} estilo
 * @returns {SVGGElement}
 */
export function renderOverlayLayer(mapData, estilo) {
  const layer = createSvgEl("g", { id: "layer-overlay" });
  const width = Number(mapData?.dimensoes?.largura ?? 1200);
  const height = Number(mapData?.dimensoes?.altura ?? 1600);
  const gridStep = Math.max(25, Number(mapData?.overlay?.tamanho_grid ?? 100));
  const haloColor = estilo.cor_terra_base || "#efe9d8";
  const inkColor = estilo.cor_contorno || "#231f1c";

  // 1. Cartographic grid sub-layer
  const gridGroup = createSvgEl("g", { id: "layer-grid" });

  let colIndex = 0;
  for (let x = gridStep; x < width; x += gridStep) {
    gridGroup.appendChild(
      createSvgEl("line", {
        x1: x,
        y1: 0,
        x2: x,
        y2: height,
        stroke: inkColor,
        "stroke-width": 0.9,
        "stroke-opacity": 0.22,
        "stroke-dasharray": "4 6"
      })
    );
    const labelChar = String.fromCharCode(65 + (colIndex % 26));
    gridGroup.appendChild(
      createSvgEl(
        "text",
        {
          x: x - gridStep / 2,
          y: 18,
          "text-anchor": "middle",
          "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
          "font-size": 11,
          "font-weight": 600,
          fill: inkColor,
          "fill-opacity": 0.55
        },
        labelChar
      )
    );
    colIndex += 1;
  }

  let rowIndex = 1;
  for (let y = gridStep; y < height; y += gridStep) {
    gridGroup.appendChild(
      createSvgEl("line", {
        x1: 0,
        y1: y,
        x2: width,
        y2: y,
        stroke: inkColor,
        "stroke-width": 0.9,
        "stroke-opacity": 0.22,
        "stroke-dasharray": "4 6"
      })
    );
    gridGroup.appendChild(
      createSvgEl(
        "text",
        {
          x: 12,
          y: y - gridStep / 2 + 4,
          "text-anchor": "start",
          "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
          "font-size": 11,
          "font-weight": 600,
          fill: inkColor,
          "fill-opacity": 0.55
        },
        rowIndex
      )
    );
    rowIndex += 1;
  }

  layer.appendChild(gridGroup);

  // 2. Map labels sub-layer with readable halo stroke
  const labelsGroup = createSvgEl("g", { id: "layer-rotulos" });

  const addLabel = (text, pos, options = {}) => {
    if (!text || !Array.isArray(pos) || pos.length < 2) return;
    labelsGroup.appendChild(
      createSvgEl(
        "text",
        {
          x: pos[0].toFixed(1),
          y: pos[1].toFixed(1),
          "text-anchor": options.anchor || "middle",
          "font-family":
            options.fontFamily || "Georgia, 'Times New Roman', serif",
          "font-size": options.fontSize || 14,
          "font-weight": options.fontWeight || 700,
          "font-style": options.italic ? "italic" : "normal",
          "letter-spacing": options.letterSpacing || "0.04em",
          fill: options.fill || inkColor,
          stroke: options.halo || haloColor,
          "stroke-width": options.haloWidth || 4.5,
          "stroke-linejoin": "round",
          "paint-order": "stroke"
        },
        text
      )
    );
  };

  // Terrain labels (skip plain background meadow unless desired, emphasize ocean/forests/plateaus)
  if (Array.isArray(mapData?.relevo)) {
    for (const item of mapData.relevo) {
      if (!item?.nome) continue;
      if (item.tipo === "campina" && !item.rotulo_pos) continue;

      let pos = Array.isArray(item.rotulo_pos) ? item.rotulo_pos : null;
      if (!pos && item.tipo === "rio" && Array.isArray(item.pontos) && item.pontos.length > 0) {
        pos = item.pontos[Math.floor(item.pontos.length / 2)];
      } else if (!pos && Array.isArray(item.poligono)) {
        pos = getPolygonCentroid(item.poligono);
      }
      if (!pos) continue;

      if (item.tipo === "oceano") {
        addLabel(item.nome.toUpperCase(), pos, {
          fontSize: 20,
          italic: true,
          letterSpacing: "0.18em",
          fill: "#1b3644",
          halo: "#c9dbe3",
          haloWidth: 4
        });
      } else if (item.tipo === "plato") {
        addLabel(item.nome, pos, {
          fontSize: 12,
          fontWeight: 600,
          fill: "#3a3228",
          haloWidth: 3.5
        });
      } else if (item.tipo === "floresta") {
        addLabel(item.nome, pos, {
          fontSize: 13,
          italic: true,
          fill: "#27381b",
          halo: "#dce6cf",
          haloWidth: 4
        });
      } else if (item.tipo === "campina") {
        addLabel(item.nome, pos, {
          fontSize: 13,
          italic: true,
          fill: "#595043",
          haloWidth: 3.5
        });
      }
    }
  }

  // District labels
  if (Array.isArray(mapData?.distritos)) {
    for (const dist of mapData.distritos) {
      if (!dist?.nome) continue;
      const pos = Array.isArray(dist.rotulo_pos)
        ? dist.rotulo_pos
        : getPolygonCentroid(dist.poligono);
      addLabel(dist.nome.toUpperCase(), pos, {
        fontSize: 14,
        fontWeight: 700,
        letterSpacing: "0.08em",
        fill: "#231f1c",
        haloWidth: 5
      });
    }
  }

  // Landmark labels (slightly offset below the icon)
  if (Array.isArray(mapData?.marcos)) {
    for (const marco of mapData.marcos) {
      if (!marco?.nome || !Array.isArray(marco?.pos)) continue;
      const offsetY = Number(marco.raio ?? 24) + 16;
      addLabel(marco.nome, [marco.pos[0], marco.pos[1] + offsetY], {
        fontSize: 12.5,
        fontWeight: 700,
        fontFamily: "system-ui, -apple-system, sans-serif",
        letterSpacing: "0.02em",
        fill: "#1f1a17",
        haloWidth: 4
      });
    }
  }

  layer.appendChild(labelsGroup);
  return layer;
}
```
