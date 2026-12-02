import { renderToStaticMarkup } from 'react-dom/server';
import { saveFile } from '../../lib/files.js';
import { makeScale, makeTicks } from './stripScale.js';
import { STRIP_STATUSES, styleOf } from './stripStatus.js';
import StripSvg, { stripHeight } from './StripSvg.jsx';

const WIDTH = 1600;
const LABEL_WIDTH = 56;
const MARGIN = 24;
const TITLE_HEIGHT = 40;
const LEGEND_HEIGHT = 40;
const PIXEL_RATIO = 2;
const TICK_M = 1000;
const FONT = 'system-ui, Arial, sans-serif';

/** The whole package as one SVG text: title, strip with layer codes, and legend. */
export function buildExportSvg({ rows, bounds, title }) {
  const stripWidth = WIDTH - LABEL_WIDTH - 2 * MARGIN;
  const height = TITLE_HEIGHT + stripHeight(rows.length) + LEGEND_HEIGHT;
  const legendY = TITLE_HEIGHT + stripHeight(rows.length) + 24;
  const svg = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={WIDTH}
      height={height}
      viewBox={`0 0 ${WIDTH} ${height}`}
    >
      <rect width={WIDTH} height={height} fill="#ffffff" />
      <text x={MARGIN} y={26} fontSize="18" fontWeight="600" fontFamily={FONT} fill="#0f172a">
        {title}
      </text>
      <g transform={`translate(${MARGIN} ${TITLE_HEIGHT})`}>
        <StripSvg
          rows={rows}
          scale={makeScale(bounds, stripWidth)}
          width={stripWidth}
          ticks={makeTicks(bounds, TICK_M)}
          labelWidth={LABEL_WIDTH}
        />
      </g>
      {STRIP_STATUSES.map((status, i) => {
        const x = MARGIN + LABEL_WIDTH + i * 180;
        return (
          <g key={status}>
            <rect x={x} y={legendY - 11} width={14} height={14} fill={styleOf(status).fill} />
            <text x={x + 20} y={legendY} fontSize="13" fontFamily={FONT} fill="#334155">
              {styleOf(status).label}
            </text>
          </g>
        );
      })}
    </svg>
  );
  return { markup: renderToStaticMarkup(svg), width: WIDTH, height };
}

/** Loads SVG text as an image. */
function loadImage(markup) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The picture of the strip could not be drawn'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  });
}

/**
 * Draws SVG text on a canvas, at twice the size for sharp text, and returns it as PNG.
 * @returns {Promise<Blob>}
 */
export async function svgToPng({ markup, width, height }) {
  const image = await loadImage(markup);
  const canvas = document.createElement('canvas');
  canvas.width = width * PIXEL_RATIO;
  canvas.height = height * PIXEL_RATIO;
  const context = canvas.getContext('2d');
  context.scale(PIXEL_RATIO, PIXEL_RATIO);
  context.drawImage(image, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No PNG'))), 'image/png');
  });
}

/**
 * Saves the whole strip of a package as "PKG-1-strip-2026-12-02.png".
 * @param {{ rows: object[], bounds: { from: number, to: number }, packageCode: string, day: string }}
 *   strip rows top to bottom; day is the IST date for the name
 */
export async function exportStripPng({ rows, bounds, packageCode, day }) {
  const svg = buildExportSvg({ rows, bounds, title: `${packageCode} strip view, ${day}` });
  saveFile(await svgToPng(svg), `${packageCode}-strip-${day}.png`);
}
