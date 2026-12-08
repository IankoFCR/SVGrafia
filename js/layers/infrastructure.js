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
