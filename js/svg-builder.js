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
