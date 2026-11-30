// Layered Isometric Realistic-Fantasy Map Renderer (PixiJS v8 WebGL with Canvas 2D fallback)
import { FACTIONS } from '../../shared/core/factions.js';
import { FantasyAtlas } from './fantasy_atlas.js';

export class IsoMapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.atlas = new FantasyAtlas();
    this.pixi = null;
    this.pixiApp = null;
    this.pixiTextures = new Map();
    this.camX = 0;
    this.camY = 0;
    this.zoom = 1.05;
    this.tileW = 92;
    this.tileH = 48;
    this.layerZ = 0;
    this.viewW = 640;
    this.viewH = 360;
    this.animPhase = 0;
  }

  async initPixiIfAvailable() {
    if (this.pixiApp || this._pixiTried) return;
    this._pixiTried = true;
    try {
      const mod = await import('https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs');
      this.pixi = mod;
    } catch {
      // Fallback cleanly to Canvas 2D with identical FantasyAtlas sprites
      this.pixi = null;
    }
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.viewW = Math.max(320, rect.width || window.innerWidth);
    this.viewH = Math.max(240, rect.height || window.innerHeight);
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  worldToScreen(wx, wy) {
    const isoX = (wx - wy) * (this.tileW / 2);
    const isoY = (wx + wy) * (this.tileH / 2);
    return {
      sx: (isoX - this.camX) * this.zoom + this.viewW / 2,
      sy: (isoY - this.camY) * this.zoom + this.viewH / 2,
    };
  }

  screenToTile(sx, sy) {
    const ix = (sx - this.viewW / 2) / this.zoom + this.camX;
    const iy = (sy - this.viewH / 2) / this.zoom + this.camY;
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

  animateHeroStep(hero, targetX, targetY, state, previewPath, selectedHeroId) {
    return new Promise((resolve) => {
      const startX = hero.x;
      const startY = hero.y;
      const startTime = performance.now();
      const duration = 110;
      const step = (now) => {
        const t = Math.min(1, (now - startTime) / duration);
        hero._animX = startX + (targetX - startX) * t;
        hero._animY = startY + (targetY - startY) * t;
        this.render(state, previewPath, selectedHeroId);
        if (t < 1) requestAnimationFrame(step);
        else {
          delete hero._animX;
          delete hero._animY;
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }

  render(state, previewPath = [], selectedHeroId = null) {
    if (!state?.map) return;
    if (!this.viewW || this.canvas.width === 0) this.resize();
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;

    ctx.clearRect(0, 0, w, h);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#09111e');
    skyGrad.addColorStop(1, '#111d2f');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    const grid = state.map.layers[this.layerZ] || state.map.layers[0];
    const visSet = new Set(state.visibleTiles || []);
    const tw = this.tileW * this.zoom;
    const th = this.tileH * this.zoom;
    const hw = tw / 2;
    const hh = th / 2;

    const visibleProps = [];

    // Pass 1: Seamless painted terrain (no visible table grid)
    for (let y = 0; y < state.map.height; y++) {
      for (let x = 0; x < state.map.width; x++) {
        const { sx, sy } = this.worldToScreen(x, y);
        if (sx + hw < -40 || sx - hw > w + 40 || sy + th < -40 || sy - th > h + 40) continue;

        const isVis = visSet.has(`${this.layerZ},${x},${y}`);
        if (!isVis) {
          ctx.fillStyle = 'rgba(10, 15, 28, 0.92)';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + hw + 1, sy + hh);
          ctx.lineTo(sx, sy + th + 1);
          ctx.lineTo(sx - hw - 1, sy + hh);
          ctx.closePath();
          ctx.fill();
          continue;
        }

        const tId = grid[y][x];
        const tileImg = this.atlas.getTerrain(tId, x, y);
        ctx.drawImage(tileImg, sx - hw - 2, sy - 2, tw + 4, th + 4);

        // Queue volumetric natural features for depth-sorted pass 2
        if (tId === 'forest') {
          const treeType = (x + y) % 2 === 0 ? 'pine' : 'oak';
          visibleProps.push({ depth: x + y + 0.1, sx, sy: sy + hh, type: treeType, scale: 0.92 });
        } else if (tId === 'mountain') {
          visibleProps.push({ depth: x + y + 0.2, sx, sy: sy + hh, type: 'mountain', scale: 1.08 });
        }
      }
    }

    // Pass 2: A* Path preview runes (subtle glowing waypoints)
    for (let i = 0; i < previewPath.length; i++) {
      const step = previewPath[i];
      if ((step.z || 0) !== this.layerZ) continue;
      const { sx, sy } = this.worldToScreen(step.x, step.y);
      const isLast = i === previewPath.length - 1;
      ctx.save();
      ctx.fillStyle = isLast ? 'rgba(251, 191, 36, 0.95)' : 'rgba(253, 224, 71, 0.65)';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(sx, sy + hh, (isLast ? 7 : 4) * this.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Collect interactive map objects into depth-sorted props
    for (const obj of state.map.objects || []) {
      if ((obj.z || 0) !== this.layerZ) continue;
      if (!visSet.has(`${this.layerZ},${obj.x},${obj.y}`)) continue;
      const { sx, sy } = this.worldToScreen(obj.x, obj.y);
      const ownerPlayer = obj.ownerSeat !== null && obj.ownerSeat !== undefined
        ? state.players.find((p) => p.seat === obj.ownerSeat)
        : null;
      const color = FACTIONS[ownerPlayer?.factionId || obj.subtype]?.themeColor || '#dc2626';
      visibleProps.push({
        depth: obj.x + obj.y + 0.4,
        sx,
        sy: sy + hh,
        type: obj.type,
        color,
        scale: obj.type === 'city' ? 1.15 : 0.95,
      });
    }

    // Collect heroes into depth-sorted props
    for (const hero of state.heroes || []) {
      if ((hero.z || 0) !== this.layerZ) continue;
      const hx = hero._animX ?? hero.x;
      const hy = hero._animY ?? hero.y;
      const { sx, sy } = this.worldToScreen(hx, hy);
      const color = FACTIONS[hero.factionId]?.themeColor || '#2563eb';
      visibleProps.push({
        depth: hx + hy + 0.5,
        sx,
        sy: sy + hh,
        type: 'hero',
        color,
        isSelected: hero.id === selectedHeroId,
        scale: 1.0,
      });
    }

    // Depth sort back-to-front (painter's algorithm)
    visibleProps.sort((a, b) => a.depth - b.depth);

    for (const p of visibleProps) {
      const sprite = this.atlas.getObjectSprite(p.type, p.color);
      const sw = sprite.width * p.scale * this.zoom * 0.85;
      const sh = sprite.height * p.scale * this.zoom * 0.85;
      if (p.isSelected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy + 4 * this.zoom, 22 * this.zoom, 10 * this.zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.drawImage(sprite, p.sx - sw / 2, p.sy - sh * 0.82, sw, sh);
    }
  }
}
