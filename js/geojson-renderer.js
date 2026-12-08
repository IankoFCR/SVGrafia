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
