import * as THREE from 'three';
import type { BiomeId } from './types';

export interface BiomeTextureSet {
  stoneColor: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  medallion: THREE.CanvasTexture;
}

export interface ArenaTextures {
  biomes: Record<BiomeId, BiomeTextureSet>;
  stoneBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

interface BiomePaletteSpec {
  seed: number;
  grout: string;
  slabs: string[];
  speckLight: string;
  speckDark: string;
  accentVein?: string;
  wallGrout: string;
  wallBlocks: string[];
  medOuter: string;
  medInner: string;
}

const BIOME_PALETTES: Record<BiomeId, BiomePaletteSpec> = {
  courtyard: {
    seed: 4219,
    grout: '#79818c',
    slabs: ['#cfc4ae', '#c7bba3', '#d6ccb8', '#bfb39c', '#cbc0aa'],
    speckLight: 'rgba(255,250,235,0.2)',
    speckDark: 'rgba(110,98,82,0.18)',
    wallGrout: '#66707d',
    wallBlocks: ['#b4aa97', '#a89e8b', '#beb4a1', '#9e9584'],
    medOuter: 'rgba(202, 165, 92, 0.72)',
    medInner: 'rgba(56, 152, 236, 0.45)',
  },
  ruins: {
    seed: 7331,
    grout: '#3b5949',
    slabs: ['#9db4a5', '#90a999', '#a6bcad', '#859f8f', '#97b0a0'],
    speckLight: 'rgba(220, 252, 231, 0.22)',
    speckDark: 'rgba(42, 74, 58, 0.24)',
    accentVein: 'rgba(52, 211, 153, 0.22)',
    wallGrout: '#375044',
    wallBlocks: ['#829a8c', '#748d7f', '#8fa799', '#6b8476'],
    medOuter: 'rgba(110, 231, 183, 0.65)',
    medInner: 'rgba(16, 185, 129, 0.48)',
  },
  sanctuary_shop: {
    seed: 5197,
    grout: '#6e5c49',
    slabs: ['#d4c2a3', '#cab695', '#dccbb0', '#c0ab89', '#d0bd9e'],
    speckLight: 'rgba(254, 243, 199, 0.28)',
    speckDark: 'rgba(120, 90, 56, 0.2)',
    accentVein: 'rgba(245, 158, 11, 0.2)',
    wallGrout: '#63513e',
    wallBlocks: ['#b8a082', '#ac9475', '#c3ac8e', '#9f8769'],
    medOuter: 'rgba(245, 158, 11, 0.78)',
    medInner: 'rgba(251, 191, 36, 0.52)',
  },
  caldera: {
    seed: 9103,
    grout: '#c2410c', // Glowing volcanic magma seams between obsidian slabs!
    slabs: ['#4e4554', '#463d4c', '#574d5e', '#3f3745', '#514757'],
    speckLight: 'rgba(251, 146, 60, 0.16)',
    speckDark: 'rgba(24, 18, 30, 0.34)',
    accentVein: 'rgba(249, 115, 22, 0.28)',
    wallGrout: '#3a242c',
    wallBlocks: ['#584d5e', '#4c4252', '#625669', '#453c4a'],
    medOuter: 'rgba(249, 115, 22, 0.82)',
    medInner: 'rgba(250, 204, 21, 0.56)',
  },
};

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawRoundedSlab(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(sx + r, sy);
  ctx.lineTo(sx + w - r, sy);
  ctx.quadraticCurveTo(sx + w, sy, sx + w, sy + r);
  ctx.lineTo(sx + w, sy + h - r);
  ctx.quadraticCurveTo(sx + w, sy + h, sx + w - r, sy + h);
  ctx.lineTo(sx + r, sy + h);
  ctx.quadraticCurveTo(sx, sy + h, sx, sy + h - r);
  ctx.lineTo(sx, sy + r);
  ctx.quadraticCurveTo(sx, sy, sx + r, sy);
  ctx.closePath();
}

function createBiomeTextureSet(
  spec: BiomePaletteSpec,
  maxAnisotropy: number,
): BiomeTextureSet {
  const rand = mulberry32(spec.seed);

  // 1. Seamless 512x512 Stone Floor Tile
  const [stoneCanvas, sctx] = makeCanvas(512, 512);
  sctx.fillStyle = spec.grout;
  sctx.fillRect(0, 0, 512, 512);

  const cols = 4;
  const rows = 4;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 1 ? cellW * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      const x = col * cellW + offset;
      const y = row * cellH;
      const pad = 5;
      const w = cellW - pad * 2;
      const h = cellH - pad * 2;
      const sx = x + pad;
      const sy = y + pad;
      const baseColor = spec.slabs[Math.floor(rand() * spec.slabs.length)];

      drawRoundedSlab(sctx, sx, sy, w, h, 10);
      sctx.fillStyle = baseColor;
      sctx.fill();

      const grad = sctx.createLinearGradient(sx, sy, sx + w, sy + h);
      grad.addColorStop(0, 'rgba(255, 252, 240, 0.22)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(1, 'rgba(30, 26, 22, 0.28)');
      sctx.fillStyle = grad;
      sctx.fill();

      sctx.strokeStyle = 'rgba(40, 36, 32, 0.45)';
      sctx.lineWidth = 2.5;
      sctx.stroke();

      for (let k = 0; k < 5; k++) {
        const px = sx + 12 + rand() * (w - 24);
        const py = sy + 12 + rand() * (h - 24);
        const rad = 2 + rand() * 5;
        sctx.fillStyle = rand() > 0.5 ? spec.speckLight : spec.speckDark;
        sctx.beginPath();
        sctx.arc(px, py, rad, 0, Math.PI * 2);
        sctx.fill();
      }

      if (spec.accentVein && rand() > 0.62) {
        sctx.strokeStyle = spec.accentVein;
        sctx.lineWidth = 2;
        sctx.beginPath();
        sctx.moveTo(sx + 10, sy + 14 + rand() * (h - 28));
        sctx.lineTo(sx + w * 0.55, sy + h * 0.45 + (rand() - 0.5) * 20);
        sctx.lineTo(sx + w - 12, sy + 14 + rand() * (h - 28));
        sctx.stroke();
      }
    }
  }

  const stoneColor = new THREE.CanvasTexture(stoneCanvas);
  stoneColor.colorSpace = THREE.SRGBColorSpace;
  stoneColor.wrapS = THREE.RepeatWrapping;
  stoneColor.wrapT = THREE.RepeatWrapping;
  stoneColor.repeat.set(6, 4.5);
  stoneColor.anisotropy = maxAnisotropy;

  // 2. Wall Masonry Texture (512x256)
  const [wallCanvas, wctx] = makeCanvas(512, 256);
  wctx.fillStyle = spec.wallGrout;
  wctx.fillRect(0, 0, 512, 256);
  const wRows = 3;
  const wCols = 4;
  const bw = 512 / wCols;
  const bh = 256 / wRows;
  for (let r = 0; r < wRows; r++) {
    const shift = r % 2 === 1 ? bw * 0.5 : 0;
    for (let c = -1; c <= wCols; c++) {
      const bx = c * bw + shift + 4;
      const by = r * bh + 4;
      wctx.fillStyle = spec.wallBlocks[(r * 3 + c + 8) % spec.wallBlocks.length];
      wctx.fillRect(bx, by, bw - 8, bh - 8);
      wctx.fillStyle = 'rgba(255,255,255,0.18)';
      wctx.fillRect(bx, by, bw - 8, 8);
      wctx.fillStyle = 'rgba(20,16,14,0.22)';
      wctx.fillRect(bx, by + bh - 16, bw - 8, 8);
    }
  }
  const wallColor = new THREE.CanvasTexture(wallCanvas);
  wallColor.colorSpace = THREE.SRGBColorSpace;
  wallColor.wrapS = THREE.RepeatWrapping;
  wallColor.wrapT = THREE.RepeatWrapping;
  wallColor.repeat.set(4, 1);
  wallColor.anisotropy = maxAnisotropy;

  // 3. Center Arena Inlaid Medallion Decal (512x512)
  const [medCanvas, mctx] = makeCanvas(512, 512);
  mctx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  mctx.strokeStyle = spec.medOuter;
  mctx.lineWidth = 10;
  mctx.beginPath();
  mctx.arc(cx, cy, 224, 0, Math.PI * 2);
  mctx.stroke();

  mctx.strokeStyle = spec.medInner;
  mctx.lineWidth = 4;
  mctx.beginPath();
  mctx.arc(cx, cy, 202, 0, Math.PI * 2);
  mctx.stroke();

  mctx.save();
  mctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    mctx.rotate(Math.PI / 4);
    mctx.strokeStyle = i % 2 === 0 ? spec.medOuter : spec.medInner;
    mctx.lineWidth = i % 2 === 0 ? 5 : 3;
    mctx.beginPath();
    mctx.moveTo(0, -196);
    mctx.lineTo(0, -138);
    mctx.stroke();
  }
  mctx.restore();

  mctx.strokeStyle = spec.medOuter;
  mctx.lineWidth = 5;
  mctx.beginPath();
  mctx.arc(cx, cy, 132, 0, Math.PI * 2);
  mctx.stroke();

  const medallion = new THREE.CanvasTexture(medCanvas);
  medallion.colorSpace = THREE.SRGBColorSpace;
  medallion.anisotropy = maxAnisotropy;

  return { stoneColor, wallColor, medallion };
}

export function createArenaTextures(maxAnisotropy: number): ArenaTextures {
  // Shared Bump Map (4x4 stone slabs)
  const [bumpCanvas, bctx] = makeCanvas(512, 512);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 0, 512, 512);
  const cols = 4;
  const rows = 4;
  const cellW = 512 / cols;
  const cellH = 512 / rows;
  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 1 ? cellW * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      const sx = col * cellW + offset + 5;
      const sy = row * cellH + 5;
      drawRoundedSlab(bctx, sx, sy, cellW - 10, cellH - 10, 10);
      bctx.fillStyle = '#d4d4d4';
      bctx.fill();
      bctx.strokeStyle = '#686868';
      bctx.lineWidth = 4;
      bctx.stroke();
    }
  }
  const stoneBump = new THREE.CanvasTexture(bumpCanvas);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.repeat.set(6, 4.5);
  stoneBump.anisotropy = maxAnisotropy;

  // Shared Soft Contact Shadow Disc (128x128)
  const [shCanvas, shctx] = makeCanvas(128, 128);
  const shGrad = shctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(15, 22, 34, 0.58)');
  shGrad.addColorStop(0.55, 'rgba(15, 22, 34, 0.25)');
  shGrad.addColorStop(1, 'rgba(15, 22, 34, 0)');
  shctx.fillStyle = shGrad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  const biomes: Record<BiomeId, BiomeTextureSet> = {
    courtyard: createBiomeTextureSet(BIOME_PALETTES.courtyard, maxAnisotropy),
    ruins: createBiomeTextureSet(BIOME_PALETTES.ruins, maxAnisotropy),
    sanctuary_shop: createBiomeTextureSet(BIOME_PALETTES.sanctuary_shop, maxAnisotropy),
    caldera: createBiomeTextureSet(BIOME_PALETTES.caldera, maxAnisotropy),
  };

  return {
    biomes,
    stoneBump,
    contactShadow,
  };
}
