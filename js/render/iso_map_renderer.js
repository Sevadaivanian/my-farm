// Canvas 2D Isometric Adventure Map Renderer with viewport culling & touch pan/zoom
import { FACTIONS } from '../../shared/core/factions.js';
import { TERRAIN } from '../../shared/engine/map_generator.js';

export class IsoMapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0;
    this.camY = 0;
    this.zoom = 1.0;
    this.tileW = 54;
    this.tileH = 28;
    this.layerZ = 0;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(300, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(300, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = rect.width;
    this.viewH = rect.height;
  }

  worldToScreen(wx, wy) {
    const isoX = (wx - wy) * (this.tileW / 2);
    const isoY = (wx + wy) * (this.tileH / 2);
    return {
      sx: (isoX - this.camX) * this.zoom + (this.viewW || 360) / 2,
      sy: (isoY - this.camY) * this.zoom + (this.viewH || 600) / 2,
    };
  }

  screenToTile(sx, sy) {
    const ix = (sx - (this.viewW || 360) / 2) / this.zoom + this.camX;
    const iy = (sy - (this.viewH || 600) / 2) / this.zoom + this.camY;
    const hw = this.tileW / 2;
    const hh = this.tileH / 2;
    const wx = Math.floor((ix / hw + iy / hh) / 2);
    const wy = Math.floor((iy / hh - ix / hw) / 2);
    return { x: wx, y: wy };
  }

  centerOn(wx, wy) {
    this.camX = (wx - wy) * (this.tileW / 2);
    this.camY = (wx + wy) * (this.tileH / 2);
  }

  render(state, previewPath = [], selectedHeroId = null) {
    if (!state?.map) return;
    if (!this.viewW) this.resize();
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    const grid = state.map.layers[this.layerZ] || state.map.layers[0];
    const visSet = new Set(state.visibleTiles || []);
    const hw = (this.tileW / 2) * this.zoom;
    const hh = (this.tileH / 2) * this.zoom;

    // Viewport culling: only render tiles overlapping the screen
    for (let y = 0; y < state.map.height; y++) {
      for (let x = 0; x < state.map.width; x++) {
        const { sx, sy } = this.worldToScreen(x, y);
        if (sx + hw < 0 || sx - hw > w || sy + hh * 2 < 0 || sy - hh > h) continue;

        const isVis = visSet.has(`${this.layerZ},${x},${y}`);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + hw, sy + hh);
        ctx.lineTo(sx, sy + hh * 2);
        ctx.lineTo(sx - hw, sy + hh);
        ctx.closePath();

        if (!isVis) {
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = 'rgba(30,41,59,0.5)';
          ctx.lineWidth = 0.5;
          ctx.stroke();
          continue;
        }

        const tId = grid[y][x];
        const t = TERRAIN[tId] || TERRAIN.plains;
        ctx.fillStyle = t.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 0.7;
        ctx.stroke();

        if (tId === 'mountain') {
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath();
          ctx.moveTo(sx, sy - hh * 0.6);
          ctx.lineTo(sx + hw * 0.5, sy + hh);
          ctx.lineTo(sx - hw * 0.5, sy + hh);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Draw visible objects
    for (const obj of state.map.objects || []) {
      if ((obj.z || 0) !== this.layerZ) continue;
      if (!visSet.has(`${this.layerZ},${obj.x},${obj.y}`)) continue;
      const { sx, sy } = this.worldToScreen(obj.x, obj.y);
      const cy = sy + hh;
      ctx.font = `${Math.max(12, Math.round(16 * this.zoom))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const icon =
        obj.type === 'city' ? '🏰' :
        obj.type === 'mine' ? '⛏️' :
        obj.type === 'resource' ? '💰' :
        obj.type === 'artifact' ? '🗡️' :
        obj.type === 'neutral' ? '⚔️' :
        obj.type === 'teleport' ? '🌀' :
        obj.type === 'portal_gate' ? '🕳️' : '✨';
      ctx.fillText(icon, sx, cy);

      if (obj.ownerSeat !== null && obj.ownerSeat !== undefined) {
        const ownerPlayer = state.players.find((p) => p.seat === obj.ownerSeat);
        ctx.fillStyle = FACTIONS[ownerPlayer?.factionId]?.themeColor || '#f59e0b';
        ctx.beginPath();
        ctx.arc(sx + hw * 0.45, cy - hh * 0.6, 4 * this.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw path preview
    for (const step of previewPath) {
      if ((step.z || 0) !== this.layerZ) continue;
      const { sx, sy } = this.worldToScreen(step.x, step.y);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.beginPath();
      ctx.arc(sx, sy + hh, 4 * this.zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw heroes
    for (const hero of state.heroes || []) {
      if ((hero.z || 0) !== this.layerZ) continue;
      const { sx, sy } = this.worldToScreen(hero.x, hero.y);
      const cy = sy + hh;
      const color = FACTIONS[hero.factionId]?.themeColor || '#3b82f6';
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx, cy, 10 * this.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hero.id === selectedHeroId ? '#fde047' : '#ffffff';
      ctx.lineWidth = hero.id === selectedHeroId ? 2.5 : 1.5;
      ctx.stroke();
      ctx.font = `${Math.max(11, Math.round(13 * this.zoom))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛡️', sx, cy);
    }
  }
}
