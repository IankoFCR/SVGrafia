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
