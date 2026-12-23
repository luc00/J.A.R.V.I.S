/**
 * Pure icon-kind resolver and high-DPI 3D-styled canvas icon renderer
 * for orbiting nodes around the J.A.R.V.I.S anatomical 3D brain.
 */

import * as THREE from 'three';
import type { BrainSourceCategory, BrainSourceNode } from '../features/jarvis_abilities/secondbrain';

export type NodeIconKind =
  | 'project'
  | 'folder'
  | 'folder_raw'
  | 'folder_docs'
  | 'app'
  | 'app_cad'
  | 'app_mail'
  | 'app_sheet'
  | 'file'
  | 'file_md'
  | 'file_pdf'
  | 'file_csv'
  | 'file_code'
  | 'file_json';

export function resolveNodeIconKind(
  node: Pick<BrainSourceNode, 'name' | 'category' | 'pathOrRef' | 'readOnly'>
): NodeIconKind {
  const hay = `${node.name} ${node.pathOrRef}`.toLowerCase();

  if (node.category === 'project') {
    return 'project';
  }

  if (node.category === 'folder') {
    const lowerName = node.name.toLowerCase();
    if (/(?:^|[\s/\\_-])_raw(?:$|[\s/\\_-])/.test(hay)) {
      return 'folder_raw';
    }
    if (/preventiv|client|fattur|contratt|archivi/.test(lowerName)) {
      return 'folder_docs';
    }
    if (node.readOnly) {
      return 'folder_raw';
    }
    return 'folder';
  }

  if (node.category === 'app') {
    if (/cad|3d|stl|fusion|blender/.test(hay)) return 'app_cad';
    if (/mail|outlook|gmail|post/.test(hay)) return 'app_mail';
    if (/excel|sheet|calc|listin|crm/.test(hay)) return 'app_sheet';
    return 'app';
  }

  // category === 'file'
  if (/\.md\b|\.markdown\b|piano|appunti/.test(hay)) return 'file_md';
  if (/\.pdf\b/.test(hay)) return 'file_pdf';
  if (/\.csv\b|\.xlsx?\b|listin|tabell/.test(hay)) return 'file_csv';
  if (/\.json\b/.test(hay)) return 'file_json';
  if (/\.(ts|tsx|js|jsx|py|rs|swift|mjs|css|html)\b/.test(hay)) return 'file_code';
  return 'file';
}

export const CATEGORY_LABELS: Record<BrainSourceCategory, string> = {
  project: 'PROGETTO',
  folder: 'CARTELLA',
  app: 'APP',
  file: 'FILE',
};

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawFolderIcon(
  ctx: CanvasRenderingContext2D,
  primary: string,
  dark: string,
  light: string,
  variant: 'plain' | 'raw' | 'docs'
) {
  // Back tab plate
  const backGrad = ctx.createLinearGradient(0, 48, 0, 198);
  backGrad.addColorStop(0, dark);
  backGrad.addColorStop(1, primary);
  ctx.fillStyle = backGrad;
  ctx.beginPath();
  ctx.moveTo(34, 72);
  ctx.quadraticCurveTo(34, 52, 54, 52);
  ctx.lineTo(96, 52);
  ctx.quadraticCurveTo(108, 52, 114, 64);
  ctx.lineTo(122, 76);
  ctx.lineTo(202, 76);
  ctx.quadraticCurveTo(222, 76, 222, 96);
  ctx.lineTo(222, 188);
  ctx.quadraticCurveTo(222, 208, 202, 208);
  ctx.lineTo(54, 208);
  ctx.quadraticCurveTo(34, 208, 34, 188);
  ctx.closePath();
  ctx.fill();

  // Inner paper sheets peeking out
  drawRoundRect(ctx, 50, 82, 156, 46, 8);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (variant === 'docs') {
    ctx.strokeStyle = 'rgba(13, 148, 136, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(68, 96);
    ctx.lineTo(156, 96);
    ctx.moveTo(68, 108);
    ctx.lineTo(132, 108);
    ctx.stroke();
  }

  // Front glossy folder flap
  const frontGrad = ctx.createLinearGradient(0, 96, 0, 212);
  frontGrad.addColorStop(0, light);
  frontGrad.addColorStop(0.45, primary);
  frontGrad.addColorStop(1, dark);
  ctx.fillStyle = frontGrad;
  drawRoundRect(ctx, 30, 98, 196, 112, 22);
  ctx.fill();

  // Top glossy sheen highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(46, 104);
  ctx.lineTo(210, 104);
  ctx.stroke();

  // Subtle emblem on front flap
  if (variant === 'raw') {
    // Crisp lock glyph inside white circle badge
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.arc(128, 156, 31, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = dark;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 147, 11, Math.PI, 0, false);
    ctx.stroke();

    drawRoundRect(ctx, 113, 148, 30, 24, 6);
    ctx.fillStyle = dark;
    ctx.fill();

    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(128, 159, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'docs') {
    // Mini invoice / sheet lines badge
    drawRoundRect(ctx, 98, 128, 60, 56, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fill();
    ctx.strokeStyle = primary;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(112, 144);
    ctx.lineTo(144, 144);
    ctx.moveTo(112, 156);
    ctx.lineTo(144, 156);
    ctx.moveTo(112, 168);
    ctx.lineTo(132, 168);
    ctx.stroke();
  } else {
    // Subtle minimalist folder groove
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    drawRoundRect(ctx, 94, 148, 68, 8, 4);
    ctx.fill();
  }
}

function drawProjectIcon(ctx: CanvasRenderingContext2D) {
  // Briefcase / strategic hub handle
  ctx.strokeStyle = '#0369a1';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(96, 82);
  ctx.lineTo(96, 62);
  ctx.quadraticCurveTo(96, 52, 108, 52);
  ctx.lineTo(148, 52);
  ctx.quadraticCurveTo(160, 52, 160, 62);
  ctx.lineTo(160, 82);
  ctx.stroke();

  // Outer sculpted rounded tile
  const bodyGrad = ctx.createLinearGradient(0, 74, 0, 210);
  bodyGrad.addColorStop(0, '#38bdf8');
  bodyGrad.addColorStop(0.5, '#0284c7');
  bodyGrad.addColorStop(1, '#075985');
  drawRoundRect(ctx, 32, 74, 192, 134, 24);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Gloss top bevel
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(54, 80);
  ctx.lineTo(202, 80);
  ctx.stroke();

  // White inner mini KPI chart card
  drawRoundRect(ctx, 64, 102, 128, 78, 14);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();

  // Ascending bar chart inside project card
  const bars = [
    { x: 84, h: 24, color: '#7dd3fc' },
    { x: 108, h: 38, color: '#0ea5e9' },
    { x: 132, h: 30, color: '#38bdf8' },
    { x: 156, h: 48, color: '#0369a1' },
  ];
  for (const bar of bars) {
    drawRoundRect(ctx, bar.x, 164 - bar.h, 16, bar.h, 4);
    ctx.fillStyle = bar.color;
    ctx.fill();
  }
}

function drawAppIcon(ctx: CanvasRenderingContext2D, kind: 'app' | 'app_cad' | 'app_mail' | 'app_sheet') {
  const grad = ctx.createLinearGradient(0, 34, 0, 216);
  if (kind === 'app_sheet') {
    grad.addColorStop(0, '#34d399');
    grad.addColorStop(1, '#047857');
  } else {
    grad.addColorStop(0, '#60a5fa');
    grad.addColorStop(0.5, '#2563eb');
    grad.addColorStop(1, '#1e3a8a');
  }

  drawRoundRect(ctx, 36, 38, 184, 178, 42);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 3;
  drawRoundRect(ctx, 39, 41, 178, 172, 39);
  ctx.stroke();

  if (kind === 'app_cad') {
    // Crisp isometric 3D CAD cube emblem
    const cx = 128;
    const cy = 128;
    const r = 52;
    // Top face
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.87, cy - r * 0.5);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx - r * 0.87, cy - r * 0.5);
    ctx.closePath();
    ctx.fill();
    // Left face
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.87, cy - r * 0.5);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.87, cy + r * 0.5);
    ctx.closePath();
    ctx.fill();
    // Right face
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.87, cy - r * 0.5);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx + r * 0.87, cy + r * 0.5);
    ctx.closePath();
    ctx.fill();
    // Crisp edges
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.87, cy - r * 0.5);
    ctx.lineTo(cx + r * 0.87, cy + r * 0.5);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.87, cy + r * 0.5);
    ctx.lineTo(cx - r * 0.87, cy - r * 0.5);
    ctx.closePath();
    ctx.moveTo(cx - r * 0.87, cy - r * 0.5);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + r * 0.87, cy - r * 0.5);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();
  } else if (kind === 'app_mail') {
    drawRoundRect(ctx, 68, 88, 120, 80, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(74, 96);
    ctx.lineTo(128, 134);
    ctx.lineTo(182, 96);
    ctx.stroke();
  } else if (kind === 'app_sheet') {
    drawRoundRect(ctx, 72, 76, 112, 102, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(109, 76);
    ctx.lineTo(109, 178);
    ctx.moveTo(146, 76);
    ctx.lineTo(146, 178);
    ctx.moveTo(72, 110);
    ctx.lineTo(184, 110);
    ctx.moveTo(72, 144);
    ctx.lineTo(184, 144);
    ctx.stroke();
  } else {
    // Classic app window glyph
    drawRoundRect(ctx, 66, 74, 124, 106, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#bfdbfe';
    drawRoundRect(ctx, 66, 74, 124, 28, 14);
    ctx.fill();
    ctx.fillStyle = '#2563eb';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(84 + i * 15, 88, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#93c5fd';
    drawRoundRect(ctx, 82, 116, 42, 48, 6);
    ctx.fill();
    drawRoundRect(ctx, 134, 116, 40, 18, 5);
    ctx.fill();
    drawRoundRect(ctx, 134, 142, 40, 22, 5);
    ctx.fill();
  }
}

function drawFileIcon(
  ctx: CanvasRenderingContext2D,
  accent: string,
  badgeText: string
) {
  const x = 52;
  const y = 30;
  const w = 152;
  const h = 194;
  const fold = 42;

  // Document body with folded top-right corner
  ctx.beginPath();
  ctx.moveTo(x + 20, y);
  ctx.lineTo(x + w - fold, y);
  ctx.lineTo(x + w, y + fold);
  ctx.lineTo(x + w, y + h - 20);
  ctx.quadraticCurveTo(x + w, y + h, x + w - 20, y + h);
  ctx.lineTo(x + 20, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - 20);
  ctx.lineTo(x, y + 20);
  ctx.quadraticCurveTo(x, y, x + 20, y);
  ctx.closePath();

  const sheetGrad = ctx.createLinearGradient(0, y, 0, y + h);
  sheetGrad.addColorStop(0, '#ffffff');
  sheetGrad.addColorStop(1, '#f1f5f9');
  ctx.fillStyle = sheetGrad;
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Folded corner triangle
  ctx.beginPath();
  ctx.moveTo(x + w - fold, y);
  ctx.lineTo(x + w - fold, y + fold - 8);
  ctx.quadraticCurveTo(x + w - fold, y + fold, x + w - fold + 8, y + fold);
  ctx.lineTo(x + w, y + fold);
  ctx.closePath();
  ctx.fillStyle = accent;
  ctx.fill();

  // Subtle horizontal document lines
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 26, y + 66);
  ctx.lineTo(x + w - 58, y + 66);
  ctx.moveTo(x + 26, y + 92);
  ctx.lineTo(x + w - 28, y + 92);
  ctx.moveTo(x + 26, y + 116);
  ctx.lineTo(x + w - 40, y + 116);
  ctx.stroke();

  // Format label band at bottom
  drawRoundRect(ctx, x + 18, y + h - 58, w - 36, 40, 10);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, x + w / 2, y + h - 37);
}

export function createNodeIconTexture(
  kind: NodeIconKind,
  enabled: boolean,
  active: boolean
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Active soft luminous halo ring behind icon
    if (active) {
      const halo = ctx.createRadialGradient(128, 128, 60, 128, 128, 124);
      halo.addColorStop(0, 'rgba(14, 165, 233, 0.35)');
      halo.addColorStop(0.7, 'rgba(14, 165, 233, 0.14)');
      halo.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(128, 128, 124, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft floating drop shadow directly under icon
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;

    if (!enabled) {
      ctx.globalAlpha = 0.45;
      ctx.filter = 'grayscale(85%)';
    }

    switch (kind) {
      case 'project':
        drawProjectIcon(ctx);
        break;
      case 'folder':
        drawFolderIcon(ctx, '#0d9488', '#0f766e', '#2dd4bf', 'plain');
        break;
      case 'folder_raw':
        drawFolderIcon(ctx, '#d97706', '#b45309', '#fbbf24', 'raw');
        break;
      case 'folder_docs':
        drawFolderIcon(ctx, '#0d9488', '#115e59', '#5eead4', 'docs');
        break;
      case 'app':
      case 'app_cad':
      case 'app_mail':
      case 'app_sheet':
        drawAppIcon(ctx, kind);
        break;
      case 'file_md':
        drawFileIcon(ctx, '#059669', 'MD');
        break;
      case 'file_pdf':
        drawFileIcon(ctx, '#dc2626', 'PDF');
        break;
      case 'file_csv':
        drawFileIcon(ctx, '#0d9488', 'CSV');
        break;
      case 'file_json':
        drawFileIcon(ctx, '#d97706', 'JSON');
        break;
      case 'file_code':
        drawFileIcon(ctx, '#2563eb', 'CODE');
        break;
      case 'file':
        drawFileIcon(ctx, '#059669', 'FILE');
        break;
    }

    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
