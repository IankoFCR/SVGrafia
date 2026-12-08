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
