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
