/**
 * Native SVG `viewBox`-based pan & zoom controller supporting mouse wheel zoom,
 * pointer drag pan, touch pinch-to-zoom, and coordinate tracking.
 * @param {SVGSVGElement} svg
 * @param {{
 *   width: number,
 *   height: number,
 *   onTransformChange?: (info: { zoomPercent: number, viewBox: object }) => void,
 *   onPointerCoords?: (coords: { x: number, y: number } | null) => void
 * }} config
 */
export function createPanZoom(svg, config) {
  const minX = Number(config.minX ?? 0);
  const minY = Number(config.minY ?? 0);
  const baseWidth = Number(config.width || 1200);
  const baseHeight = Number(config.height || 1600);
  const minZoom = 0.4;
  const maxZoom = 10;

  let vb = { x: minX, y: minY, w: baseWidth, h: baseHeight };
  const activePointers = new Map();
  let lastPinchDist = null;
  let dragStart = null;

  function getZoomFactor() {
    return baseWidth / vb.w;
  }

  function clampViewBox(next) {
    const minW = baseWidth / maxZoom;
    const maxW = baseWidth / minZoom;
    const w = Math.max(minW, Math.min(maxW, next.w));
    const h = (w / baseWidth) * baseHeight;

    const padX = w * 0.45;
    const padY = h * 0.45;
    const x = Math.max(minX - padX, Math.min(minX + baseWidth - w + padX, next.x));
    const y = Math.max(minY - padY, Math.min(minY + baseHeight - h + padY, next.y));

    return { x, y, w, h };
  }

  function applyViewBox() {
    vb = clampViewBox(vb);
    svg.setAttribute(
      "viewBox",
      `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`
    );
    config.onTransformChange?.({
      zoomPercent: Math.round(getZoomFactor() * 100),
      viewBox: { ...vb }
    });
  }

  function clientToSvg(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };

    // Account for preserveAspectRatio="xMidYMid meet"
    const scale = Math.min(rect.width / vb.w, rect.height / vb.h);
    const renderedW = vb.w * scale;
    const renderedH = vb.h * scale;
    const offsetX = rect.left + (rect.width - renderedW) / 2;
    const offsetY = rect.top + (rect.height - renderedH) / 2;

    return {
      x: vb.x + (clientX - offsetX) / scale,
      y: vb.y + (clientY - offsetY) / scale
    };
  }

  function zoomAt(factor, clientX, clientY) {
    const targetZoom = Math.max(
      minZoom,
      Math.min(maxZoom, getZoomFactor() * factor)
    );
    const nextW = baseWidth / targetZoom;
    const nextH = (nextW / baseWidth) * baseHeight;

    const anchor =
      clientX !== undefined && clientY !== undefined
        ? clientToSvg(clientX, clientY)
        : { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 };

    const relX = (anchor.x - vb.x) / vb.w;
    const relY = (anchor.y - vb.y) / vb.h;

    vb = {
      x: anchor.x - relX * nextW,
      y: anchor.y - relY * nextH,
      w: nextW,
      h: nextH
    };
    applyViewBox();
  }

  function onWheel(e) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    zoomAt(factor, e.clientX, e.clientY);
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    svg.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      dragStart = {
        clientX: e.clientX,
        clientY: e.clientY,
        vbX: vb.x,
        vbY: vb.y
      };
      svg.classList.add("is-panning");
    } else if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      dragStart = null;
    }
  }

  function onPointerMove(e) {
    const svgPt = clientToSvg(e.clientX, e.clientY);
    if (
      svgPt.x >= minX &&
      svgPt.x <= minX + baseWidth &&
      svgPt.y >= minY &&
      svgPt.y <= minY + baseHeight
    ) {
      config.onPointerCoords?.({
        x: Math.round(svgPt.x),
        y: Math.round(svgPt.y)
      });
    } else {
      config.onPointerCoords?.(null);
    }

    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (lastPinchDist && dist > 0) {
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        zoomAt(dist / lastPinchDist, midX, midY);
      }
      lastPinchDist = dist;
      return;
    }

    if (dragStart && activePointers.size === 1) {
      const rect = svg.getBoundingClientRect();
      const scale = Math.min(rect.width / vb.w, rect.height / vb.h);
      if (scale <= 0) return;
      const dx = (e.clientX - dragStart.clientX) / scale;
      const dy = (e.clientY - dragStart.clientY) / scale;
      vb = {
        ...vb,
        x: dragStart.vbX - dx,
        y: dragStart.vbY - dy
      };
      applyViewBox();
    }
  }

  function onPointerUp(e) {
    activePointers.delete(e.pointerId);
    if (svg.hasPointerCapture(e.pointerId)) {
      svg.releasePointerCapture(e.pointerId);
    }
    if (activePointers.size < 2) {
      lastPinchDist = null;
    }
    if (activePointers.size === 0) {
      dragStart = null;
      svg.classList.remove("is-panning");
    }
  }

  function onPointerLeave() {
    if (activePointers.size === 0) {
      config.onPointerCoords?.(null);
    }
  }

  svg.addEventListener("wheel", onWheel, { passive: false });
  svg.addEventListener("pointerdown", onPointerDown);
  svg.addEventListener("pointermove", onPointerMove);
  svg.addEventListener("pointerup", onPointerUp);
  svg.addEventListener("pointercancel", onPointerUp);
  svg.addEventListener("pointerleave", onPointerLeave);

  applyViewBox();

  return {
    zoomIn() {
      zoomAt(1.25);
    },
    zoomOut() {
      zoomAt(1 / 1.25);
    },
    reset() {
      vb = { x: minX, y: minY, w: baseWidth, h: baseHeight };
      applyViewBox();
    },
    fit() {
      vb = { x: minX, y: minY, w: baseWidth, h: baseHeight };
      applyViewBox();
    },
    getZoomPercent() {
      return Math.round(getZoomFactor() * 100);
    },
    destroy() {
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("pointerdown", onPointerDown);
      svg.removeEventListener("pointermove", onPointerMove);
      svg.removeEventListener("pointerup", onPointerUp);
      svg.removeEventListener("pointercancel", onPointerUp);
      svg.removeEventListener("pointerleave", onPointerLeave);
    }
  };
}
