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
