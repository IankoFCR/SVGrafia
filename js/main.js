import { applyLayerVisibility, renderMap, validateMapData } from "./renderer.js";
import { createPanZoom } from "./pan-zoom.js";
import { exportPNG, exportSVG } from "./exporter.js";

const DEFAULT_MAP_PATH = "./greenwood.json";

const state = {
  defaultData: null,
  currentData: null,
  currentIsGeoJson: false,
  svg: null,
  dimensions: { minX: 0, minY: 0, width: 1200, height: 1600 },
  panZoom: null,
  crispEdges: false,
  layerVisibility: {
    "layer-relevo": true,
    "layer-vias": true,
    "layer-distritos": true,
    "layer-muralhas": true,
    "layer-marcos": true,
    "layer-grid": false,
    "layer-rotulos": false
  }
};

const els = {
  appShell: document.getElementById("app-shell"),
  sidebar: document.getElementById("sidebar"),
  btnToggleSidebar: document.getElementById("btn-toggle-sidebar"),
  mapTitle: document.getElementById("map-title"),
  statsBadge: document.getElementById("stats-badge"),
  mapContainer: document.getElementById("map-container"),
  zoomIndicator: document.getElementById("zoom-indicator"),
  coordsIndicator: document.getElementById("coords-indicator"),
  btnZoomIn: document.getElementById("btn-zoom-in"),
  btnZoomOut: document.getElementById("btn-zoom-out"),
  btnZoomReset: document.getElementById("btn-zoom-reset"),
  layerCheckboxes: document.querySelectorAll("[data-layer-toggle]"),
  toggleCrispEdges: document.getElementById("toggle-crisp-edges"),
  seedInput: document.getElementById("seed-input"),
  btnNewSeed: document.getElementById("btn-new-seed"),
  btnExportSvg: document.getElementById("btn-export-svg"),
  btnExportPng2x: document.getElementById("btn-export-png-2x"),
  btnExportPng4x: document.getElementById("btn-export-png-4x"),
  mapSelector: document.getElementById("map-selector"),
  jsonFileInput: document.getElementById("json-file-input"),
  jsonEditor: document.getElementById("json-editor"),
  btnApplyJson: document.getElementById("btn-apply-json"),
  btnResetDefault: document.getElementById("btn-reset-default"),
  statusFeedback: document.getElementById("status-feedback")
};

function setFeedback(message, type = "info") {
  if (!els.statusFeedback) return;
  els.statusFeedback.textContent = message;
  els.statusFeedback.dataset.type = type;
}

function syncLayerCheckboxesFromData(data, isGeoJson) {
  if (isGeoJson) {
    state.layerVisibility["layer-grid"] = false;
    state.layerVisibility["layer-rotulos"] = false;
  } else {
    state.layerVisibility["layer-grid"] = data.overlay?.exibir_grid !== false;
    state.layerVisibility["layer-rotulos"] = data.overlay?.exibir_rotulos !== false;
  }

  for (const checkbox of els.layerCheckboxes) {
    const layerId = checkbox.dataset.layerToggle;
    if (layerId in state.layerVisibility) {
      checkbox.checked = state.layerVisibility[layerId];
    }
  }
}

function mountMap(
  rawData,
  { syncEditor = true, syncOverlayFlags = false, seedOverride = undefined } = {}
) {
  const validation = validateMapData(rawData);
  if (!validation.valid) {
    setFeedback(validation.errors.join(" "), "error");
    return false;
  }

  if (syncOverlayFlags) {
    syncLayerCheckboxesFromData(validation.normalized, validation.isGeoJson);
  }

  if (state.panZoom) {
    state.panZoom.destroy();
    state.panZoom = null;
  }

  const rendered = renderMap(els.mapContainer, validation.normalized, {
    crispEdges: state.crispEdges,
    layerVisibility: state.layerVisibility,
    seedOverride
  });

  state.currentData = rendered.data;
  state.currentIsGeoJson = Boolean(rendered.isGeoJson);
  state.svg = rendered.svg;
  state.dimensions = rendered.viewBox || {
    minX: 0,
    minY: 0,
    width: rendered.width,
    height: rendered.height
  };

  const displayName =
    rendered.data.nome || rendered.data.name || "Mapa Cartográfico";

  if (els.mapTitle) {
    els.mapTitle.textContent = displayName;
  }
  if (els.seedInput) {
    els.seedInput.value = String(rendered.stats.seed);
  }
  if (els.statsBadge) {
    els.statsBadge.textContent =
      `${rendered.stats.buildingCount} construções · ` +
      `${rendered.stats.districtCount} distritos · ` +
      `${rendered.stats.landmarkCount} marcos`;
  }
  if (syncEditor && els.jsonEditor) {
    const compactLen = JSON.stringify(rendered.data).length;
    if (compactLen <= 150000) {
      els.jsonEditor.value = JSON.stringify(rendered.data, null, 2);
      els.jsonEditor.placeholder = "Cole ou edite o JSON do mapa aqui...";
    } else {
      els.jsonEditor.value = "";
      els.jsonEditor.placeholder =
        "GeoJSON grande carregado. Use 'Importar .json' ou cole um JSON personalizado aqui.";
    }
  }

  state.panZoom = createPanZoom(rendered.svg, {
    minX: state.dimensions.minX,
    minY: state.dimensions.minY,
    width: state.dimensions.width,
    height: state.dimensions.height,
    onTransformChange({ zoomPercent }) {
      if (els.zoomIndicator) {
        els.zoomIndicator.textContent = `${zoomPercent}%`;
      }
    },
    onPointerCoords(coords) {
      if (!els.coordsIndicator) return;
      els.coordsIndicator.textContent = coords
        ? `X: ${coords.x}, Y: ${coords.y}`
        : "X: —, Y: —";
    }
  });

  setFeedback(
    `Mapa "${displayName}" renderizado (seed ${rendered.stats.seed}).`,
    "success"
  );
  return true;
}

async function loadMapFromUrl(path, { saveAsDefault = false } = {}) {
  setFeedback("Carregando mapa...", "info");
  try {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao carregar ${path}`);
    }
    const data = await response.json();
    if (saveAsDefault) {
      state.defaultData = data;
    }
    mountMap(data, { syncEditor: true, syncOverlayFlags: true });
  } catch (err) {
    setFeedback(
      `Falha ao carregar dados iniciais: ${err.message}. Se estiver abrindo via file://, utilize um servidor local.`,
      "error"
    );
  }
}

function bindEvents() {
  // Collapsible sidebar
  els.btnToggleSidebar?.addEventListener("click", () => {
    const collapsed = els.appShell.classList.toggle("sidebar-collapsed");
    els.btnToggleSidebar.setAttribute("aria-expanded", String(!collapsed));
  });

  // Instant layer toggles (display: none without re-render)
  for (const checkbox of els.layerCheckboxes) {
    checkbox.addEventListener("change", () => {
      const layerId = checkbox.dataset.layerToggle;
      state.layerVisibility[layerId] = checkbox.checked;
      applyLayerVisibility(state.svg, state.layerVisibility);
    });
  }

  // Pixel-art crispEdges toggle
  els.toggleCrispEdges?.addEventListener("change", () => {
    state.crispEdges = els.toggleCrispEdges.checked;
    if (state.svg) {
      if (state.crispEdges) {
        state.svg.setAttribute("shape-rendering", "crispEdges");
      } else {
        state.svg.removeAttribute("shape-rendering");
      }
    }
  });

  // Seed input & regeneration
  els.seedInput?.addEventListener("change", () => {
    if (!state.currentData) return;
    const rawVal = els.seedInput.value.trim();
    const numeric = Number(rawVal);
    const nextSeed =
      Number.isFinite(numeric) && rawVal !== "" ? numeric : rawVal || 17254208;
    if (state.currentIsGeoJson) {
      mountMap(state.currentData, {
        syncEditor: false,
        seedOverride: nextSeed
      });
    } else {
      mountMap({ ...state.currentData, seed: nextSeed }, { syncEditor: true });
    }
  });

  els.btnNewSeed?.addEventListener("click", () => {
    if (!state.currentData) return;
    const randomSeed = Math.floor(10000000 + Math.random() * 89999999);
    if (state.currentIsGeoJson) {
      mountMap(state.currentData, {
        syncEditor: false,
        seedOverride: randomSeed
      });
    } else {
      mountMap({ ...state.currentData, seed: randomSeed }, { syncEditor: true });
    }
  });

  // Zoom controls
  els.btnZoomIn?.addEventListener("click", () => state.panZoom?.zoomIn());
  els.btnZoomOut?.addEventListener("click", () => state.panZoom?.zoomOut());
  els.btnZoomReset?.addEventListener("click", () => state.panZoom?.reset());

  // Export buttons
  els.btnExportSvg?.addEventListener("click", () => {
    if (!state.svg || !state.currentData) return;
    const mapName = state.currentData.nome || state.currentData.name || "mapa";
    exportSVG(state.svg, mapName, state.dimensions);
    setFeedback("Arquivo SVG exportado.", "success");
  });

  const handlePngExport = async (scale) => {
    if (!state.svg || !state.currentData) return;
    try {
      setFeedback(`Gerando PNG ${scale}x...`, "info");
      const mapName = state.currentData.nome || state.currentData.name || "mapa";
      await exportPNG(state.svg, mapName, scale, state.dimensions);
      setFeedback(`Imagem PNG ${scale}x exportada.`, "success");
    } catch (err) {
      setFeedback(err.message || "Erro ao exportar PNG.", "error");
    }
  };

  els.btnExportPng2x?.addEventListener("click", () => handlePngExport(2));
  els.btnExportPng4x?.addEventListener("click", () => handlePngExport(4));

  // Example map selector
  els.mapSelector?.addEventListener("change", () => {
    loadMapFromUrl(els.mapSelector.value);
  });

  // Apply edited JSON
  els.btnApplyJson?.addEventListener("click", () => {
    const rawText = els.jsonEditor?.value || "";
    try {
      const parsed = JSON.parse(rawText);
      mountMap(parsed, { syncEditor: false, syncOverlayFlags: true });
    } catch (err) {
      setFeedback(`JSON inválido: ${err.message}`, "error");
    }
  });

  // Upload .json file
  els.jsonFileInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      mountMap(parsed, { syncEditor: true, syncOverlayFlags: true });
    } catch (err) {
      setFeedback(`Erro ao ler arquivo "${file.name}": ${err.message}`, "error");
    } finally {
      e.target.value = "";
    }
  });

  // Restore default map
  els.btnResetDefault?.addEventListener("click", () => {
    if (els.mapSelector) {
      els.mapSelector.value = DEFAULT_MAP_PATH;
    }
    if (state.defaultData) {
      mountMap(state.defaultData, {
        syncEditor: true,
        syncOverlayFlags: true
      });
    } else {
      loadMapFromUrl(DEFAULT_MAP_PATH, { saveAsDefault: true });
    }
  });
}

function init() {
  bindEvents();
  loadMapFromUrl(DEFAULT_MAP_PATH, { saveAsDefault: true });
}

init();
