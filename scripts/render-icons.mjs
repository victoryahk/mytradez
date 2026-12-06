import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const canvas = 1024;
const safeSpan = Math.floor(canvas * 0.66) - 2;

const source = await readFile(path.join(root, 'assets/brand/icon.svg'), 'utf8');

function pathPoints(d) {
  const tokens = d.match(/[MLHVCSQTAZ]|-?\d+(?:\.\d+)?/gi) ?? [];
  const points = [];
  let index = 0;
  let command = '';
  let x = 0;
  let y = 0;
  const read = () => Number(tokens[index++]);
  while (index < tokens.length) {
    if (/[A-Za-z]/.test(tokens[index])) command = tokens[index++];
    if (command === 'M' || command === 'L') {
      x = read();
      y = read();
      points.push([x, y]);
      if (command === 'M') command = 'L';
    } else if (command === 'C') {
      points.push([read(), read()], [read(), read()]);
      x = read();
      y = read();
      points.push([x, y]);
    } else if (command === 'V') {
      y = read();
      points.push([x, y]);
    } else if (command === 'H') {
      x = read();
      points.push([x, y]);
    } else if (command === 'Z' || command === 'z') {
      command = '';
    } else {
      throw new Error(`Unsupported path command ${command}`);
    }
  }
  return points;
}

function markBounds(svg) {
  const shift = svg.match(/translate\((-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)\)/);
  const tx = shift ? Number(shift[1]) : 0;
  const ty = shift ? Number(shift[2]) : 0;
  const group = svg.match(/<g\b[^>]*>[\s\S]*?<\/g>/);
  if (!group) throw new Error('assets/brand/icon.svg is missing the mark');
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const element of group[0].matchAll(/<(?:path|polygon)\b[^>]*>/g)) {
    const tag = element[0];
    const pad = Number(tag.match(/stroke-width="([^"]+)"/)?.[1] ?? 0) / 2;
    const collected = [];
    const d = tag.match(/\bd="([^"]*)"/);
    if (d) collected.push(...pathPoints(d[1]));
    const pts = tag.match(/\bpoints="([^"]*)"/);
    if (pts) {
      for (const pair of pts[1].trim().split(/\s+/)) {
        const [x, y] = pair.split(',').map(Number);
        collected.push([x, y]);
      }
    }
    for (const [x, y] of collected) {
      const px = x + tx;
      const py = y + ty;
      minX = Math.min(minX, px - pad);
      minY = Math.min(minY, py - pad);
      maxX = Math.max(maxX, px + pad);
      maxY = Math.max(maxY, py + pad);
    }
  }
  return { minX, minY, maxX, maxY };
}

function withoutBackground(svg) {
  const next = svg.replace(/\s*<rect\b[^>]*\/>/, '');
  if (next === svg) throw new Error('assets/brand/icon.svg is missing the background');
  return next;
}

function fittedMark(svg) {
  const bounds = markBounds(svg);
  const scale = safeSpan / Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const tx = canvas / 2 - cx * scale;
  const ty = canvas / 2 - cy * scale;
  const limit = (canvas - canvas * 0.66) / 2;
  const corners = [
    [bounds.minX, bounds.minY],
    [bounds.maxX, bounds.minY],
    [bounds.minX, bounds.maxY],
    [bounds.maxX, bounds.maxY],
  ].map(([x, y]) => [tx + x * scale, ty + y * scale]);
  if (corners.some(([x, y]) => x < limit || y < limit || x > canvas - limit || y > canvas - limit)) {
    throw new Error('Adaptive mark leaves the central 66% safe zone');
  }
  return withoutBackground(svg).replace(
    'transform="translate(-32 21)"',
    `transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)}) translate(-32 21)"`,
  );
}

function raster(svg, size) {
  const sized = svg.includes('width=') ? svg : svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
  return sharp(Buffer.from(sized)).resize(size, size, { fit: 'fill' }).png().toBuffer();
}

const icon = await sharp(await raster(source, canvas)).flatten({ background: '#000000' }).removeAlpha().png().toBuffer();
const favicon = await sharp(await raster(source, 48)).flatten({ background: '#000000' }).removeAlpha().png().toBuffer();
const splash = await raster(withoutBackground(source), canvas);
const adaptive = await raster(fittedMark(source), canvas);

await writeFile(path.join(root, 'assets/icon.png'), icon);
await writeFile(path.join(root, 'assets/favicon.png'), favicon);
await writeFile(path.join(root, 'assets/splash-icon.png'), splash);
await writeFile(path.join(root, 'assets/adaptive-icon.png'), adaptive);
