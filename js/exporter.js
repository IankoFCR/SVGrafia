/**
 * Sanitizes a map name for use as a downloadable filename.
 * @param {string} name
 * @returns {string}
 */
function sanitizeFilename(name) {
  const base = String(name || "mapa-cartografico")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "mapa-cartografico";
}

/**
 * Triggers a client-side file download from a Blob.
 * @param {Blob} blob
 * @param {string} filename
 */
function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Produces a standalone serialized SVG string with the original full viewBox restored.
 * @param {SVGSVGElement} svgElement
 * @param {{ width: number, height: number }} dimensions
 */
function serializeCleanSvg(svgElement, dimensions) {
  const clone = svgElement.cloneNode(true);
  const minX = Number(dimensions?.minX ?? 0);
  const minY = Number(dimensions?.minY ?? 0);
  const width = Number(dimensions?.width || 1200);
  const height = Number(dimensions?.height || 1600);

  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  clone.setAttribute("viewBox", `${minX} ${minY} ${width} ${height}`);
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.classList.remove("is-panning");
  clone.removeAttribute("style");

  const serializer = new XMLSerializer();
  return `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
}

/**
 * Downloads the current map as a clean vector `.svg` file.
 * @param {SVGSVGElement} svgElement
 * @param {string} mapName
 * @param {{ width: number, height: number }} dimensions
 */
export function exportSVG(svgElement, mapName, dimensions) {
  if (!svgElement) return;
  const svgSource = serializeCleanSvg(svgElement, dimensions);
  const blob = new Blob([svgSource], { type: "image/svg+xml;charset=utf-8" });
  triggerDownload(blob, `${sanitizeFilename(mapName)}.svg`);
}

/**
 * Rasterizes the current map SVG onto an offscreen canvas at `scale` (e.g. 2x or 4x)
 * and downloads the resulting high-resolution `.png`.
 * @param {SVGSVGElement} svgElement
 * @param {string} mapName
 * @param {number} scale
 * @param {{ width: number, height: number }} dimensions
 * @returns {Promise<void>}
 */
export function exportPNG(svgElement, mapName, scale, dimensions) {
  if (!svgElement) return Promise.resolve();

  const width = Number(dimensions?.width || 1200);
  const height = Number(dimensions?.height || 1600);
  const svgSource = serializeCleanSvg(svgElement, { width, height });
  const svgBlob = new Blob([svgSource], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        canvas.toBlob((pngBlob) => {
          URL.revokeObjectURL(url);
          if (!pngBlob) {
            reject(new Error("Falha ao rasterizar imagem PNG."));
            return;
          }
          triggerDownload(pngBlob, `${sanitizeFilename(mapName)}-${scale}x.png`);
          resolve();
        }, "image/png");
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível carregar o SVG para exportação PNG."));
    };
    img.src = url;
  });
}
