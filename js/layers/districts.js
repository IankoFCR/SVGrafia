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
