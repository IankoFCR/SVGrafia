/**
 * Ray-casting point-in-polygon test.
 * @param {[number, number]} point
 * @param {Array<[number, number]>} polygon
 * @returns {boolean}
 */
export function pointInPolygon(point, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  const [px, py] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersects =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Axis-aligned bounding box of a point list.
 * @param {Array<[number, number]>} points
 */
export function getBoundingBox(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY
  };
}

/**
 * Computes area-weighted centroid of a polygon, falling back to an interior
 * sampled point when the polygon is strongly concave.
 * @param {Array<[number, number]>} polygon
 * @returns {[number, number]}
 */
export function getPolygonCentroid(polygon) {
  if (!Array.isArray(polygon) || polygon.length === 0) return [0, 0];
  let signedArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < polygon.length; i += 1) {
    const [x0, y0] = polygon[i];
    const [x1, y1] = polygon[(i + 1) % polygon.length];
    const cross = x0 * y1 - x1 * y0;
    signedArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  signedArea *= 0.5;
  if (Math.abs(signedArea) > 1e-5) {
    const candidate = [cx / (6 * signedArea), cy / (6 * signedArea)];
    if (pointInPolygon(candidate, polygon)) {
      return candidate;
    }
  }

  const bbox = getBoundingBox(polygon);
  const steps = 8;
  for (let gy = 1; gy < steps; gy += 1) {
    for (let gx = 1; gx < steps; gx += 1) {
      const pt = [
        bbox.minX + (bbox.width * gx) / steps,
        bbox.minY + (bbox.height * gy) / steps
      ];
      if (pointInPolygon(pt, polygon)) {
        return pt;
      }
    }
  }

  return [bbox.minX + bbox.width / 2, bbox.minY + bbox.height / 2];
}

/**
 * Shortest distance from point to segment AB plus closest point and segment angle.
 * @param {[number, number]} point
 * @param {[number, number]} a
 * @param {[number, number]} b
 */
export function distancePointToSegment(point, a, b) {
  const [px, py] = point;
  const [ax, ay] = a;
  const [bx, by] = b;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const dist = Math.hypot(px - cx, py - cy);
  return {
    distance: dist,
    closest: [cx, cy],
    angle: Math.atan2(dy, dx)
  };
}

/**
 * Minimum distance from a point to a polyline (or closed polygon perimeter).
 * @param {[number, number]} point
 * @param {Array<[number, number]>} points
 * @param {boolean} closed
 */
export function distancePointToPolyline(point, points, closed = false) {
  let best = { distance: Infinity, closest: point, angle: 0 };
  if (!Array.isArray(points) || points.length < 2) return best;

  const limit = closed ? points.length : points.length - 1;
  for (let i = 0; i < limit; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const res = distancePointToSegment(point, a, b);
    if (res.distance < best.distance) {
      best = res;
    }
  }
  return best;
}

/**
 * Returns the orientation angle (radians) of the longest edge of a polygon.
 * @param {Array<[number, number]>} polygon
 * @returns {number}
 */
export function polygonPrimaryAngle(polygon) {
  if (!Array.isArray(polygon) || polygon.length < 2) return 0;
  let longest = 0;
  let bestAngle = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const [x0, y0] = polygon[i];
    const [x1, y1] = polygon[(i + 1) % polygon.length];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len > longest) {
      longest = len;
      bestAngle = Math.atan2(dy, dx);
    }
  }
  return bestAngle;
}

/**
 * Returns the 4 rotated corner points of a centered rectangle.
 * @param {number} cx
 * @param {number} cy
 * @param {number} w
 * @param {number} h
 * @param {number} angleRad
 * @returns {Array<[number, number]>}
 */
export function getRotatedRectCorners(cx, cy, w, h, angleRad) {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const hw = w / 2;
  const hh = h / 2;
  const local = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh]
  ];
  return local.map(([lx, ly]) => [
    cx + lx * cos - ly * sin,
    cy + lx * sin + ly * cos
  ]);
}

/**
 * Computes an AABB object `{ minX, minY, maxX, maxY }` from corner points.
 * @param {Array<[number, number]>} points
 */
export function getPointsAABB(points) {
  return getBoundingBox(points);
}

/**
 * Checks whether two AABBs overlap with optional safety padding.
 * @param {{minX:number, minY:number, maxX:number, maxY:number}} a
 * @param {{minX:number, minY:number, maxX:number, maxY:number}} b
 * @param {number} padding
 * @returns {boolean}
 */
export function aabbOverlap(a, b, padding = 0) {
  return (
    a.minX - padding < b.maxX &&
    a.maxX + padding > b.minX &&
    a.minY - padding < b.maxY &&
    a.maxY + padding > b.minY
  );
}

/**
 * Ensures the center and all 4 corners of a rotated rectangle lie inside a polygon.
 * @param {number} cx
 * @param {number} cy
 * @param {number} w
 * @param {number} h
 * @param {number} angleRad
 * @param {Array<[number, number]>} polygon
 * @returns {boolean}
 */
export function rectInsidePolygon(cx, cy, w, h, angleRad, polygon) {
  if (!pointInPolygon([cx, cy], polygon)) return false;
  const corners = getRotatedRectCorners(cx, cy, w, h, angleRad);
  return corners.every((corner) => pointInPolygon(corner, polygon));
}

/**
 * Samples positions along the interior edges of a polygon, inset inward by `inset`.
 * Useful for `alinhamento: "contorno_borda"`.
 * @param {Array<[number, number]>} polygon
 * @param {number} step
 * @param {number} inset
 * @returns {Array<{x: number, y: number, angle: number}>}
 */
export function sampleInteriorEdgePositions(polygon, step, inset) {
  const positions = [];
  if (!Array.isArray(polygon) || polygon.length < 3) return positions;

  for (let i = 0; i < polygon.length; i += 1) {
    const [x0, y0] = polygon[i];
    const [x1, y1] = polygon[(i + 1) % polygon.length];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < step) continue;

    const ux = dx / len;
    const uy = dy / len;
    const angle = Math.atan2(dy, dx);

    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const n1 = [-uy, ux];
    const n2 = [uy, -ux];
    const probeDist = Math.max(4, Math.min(inset, 12));
    const inward = pointInPolygon(
      [mx + n1[0] * probeDist, my + n1[1] * probeDist],
      polygon
    )
      ? n1
      : n2;

    const margin = Math.max(step * 0.5, inset * 0.6);
    for (let d = margin; d <= len - margin; d += step) {
      const px = x0 + ux * d + inward[0] * inset;
      const py = y0 + uy * d + inward[1] * inset;
      if (pointInPolygon([px, py], polygon)) {
        positions.push({ x: px, y: py, angle });
      }
    }
  }

  return positions;
}

/**
 * Subdivides a closed polygon using Chaikin's corner-cutting algorithm
 * to produce organic coastlines, forest edges, and natural plateau contours.
 * @param {Array<[number, number]>} points
 * @param {number} iterations
 * @returns {Array<[number, number]>}
 */
export function smoothClosedPolygon(points, iterations = 2) {
  if (!Array.isArray(points) || points.length < 3) return points || [];
  let current = points;
  for (let it = 0; it < iterations; it += 1) {
    const next = [];
    for (let i = 0; i < current.length; i += 1) {
      const [x0, y0] = current[i];
      const [x1, y1] = current[(i + 1) % current.length];
      next.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1]);
      next.push([0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
    }
    current = next;
  }
  return current;
}

/**
 * Subdivides an open polyline while preserving its start and end anchors.
 * @param {Array<[number, number]>} points
 * @param {number} iterations
 * @returns {Array<[number, number]>}
 */
export function smoothOpenPolyline(points, iterations = 2) {
  if (!Array.isArray(points) || points.length < 3) return points || [];
  let current = points;
  for (let it = 0; it < iterations; it += 1) {
    const next = [current[0]];
    for (let i = 0; i < current.length - 1; i += 1) {
      const [x0, y0] = current[i];
      const [x1, y1] = current[i + 1];
      next.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1]);
      next.push([0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}
