// 7-Layer Classic 2D Painted Fantasy Strategy Map Renderer (Zero diamonds, zero grid checkerboard)
// Layers: 1. Terrain Base | 2. Ground Details | 3. Rivers & Roads | 4. Forests & Mountains | 5. Map Objects | 6. Heroes | 7. Effects & Fog
import { FACTIONS } from '../../shared/core/factions.js';
import { FantasyAtlas } from './fantasy_atlas.js';

const SPRITE_PATHS = {
  terrain: 'assets/sprites/terrain_meadow.jpg',
  city: 'assets/sprites/castle.png',
  hero: 'assets/sprites/hero.png',
  trees: 'assets/sprites/trees.png',
  mountain: 'assets/sprites/mountains.png',
  mine: 'assets/sprites/mine.png',
  resource: 'assets/sprites/chest.png',
  shrine: 'assets/sprites/shrine.png',
  artifact: 'assets/sprites/shrine.png',
  neutral: 'assets/sprites/mine.png',
};

function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export class IsoMapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.atlas = new FantasyAtlas();
    this.images = {};
    this.terrainPattern = null;
    this.onAssetLoaded = null;
    this.camX = 0;
    this.camY = 0;
    this.zoom = 1.0;
    this.tileW = 86;
    this.tileH = 44;
    this.layerZ = 0;
    this.viewW = 640;
    this.viewH = 360;
    this.preloadAssets();
  }

  preloadAssets() {
    for (const [key, src] of Object.entries(SPRITE_PATHS)) {
      const img = new Image();
      img.onload = () => {
        this.images[key] = img;
        if (key === 'terrain') {
          this.terrainPattern = this.ctx.createPattern(img, 'repeat');
        }
        if (this.onAssetLoaded) this.onAssetLoaded();
      };
      img.src = src;
    }
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.viewW = Math.max(320, rect.width || window.innerWidth);
    this.viewH = Math.max(220, rect.height || window.innerHeight);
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
      const duration = 120;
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
    const grid = state.map.layers[this.layerZ] || state.map.layers[0];
    const visSet = new Set(state.visibleTiles || []);
    const hw = (this.tileW / 2) * this.zoom;
    const hh = (this.tileH / 2) * this.zoom;

    // --- LAYER 1: Continuous Seamless Painted Terrain Base (NO diamond grid!) ---
    ctx.save();
    ctx.fillStyle = this.layerZ === 1 ? '#1a202c' : '#2d4623';
    ctx.fillRect(0, 0, w, h);

    if (this.terrainPattern && this.layerZ === 0) {
      ctx.save();
      ctx.translate(w / 2 - this.camX * this.zoom, h / 2 - this.camY * this.zoom);
      ctx.scale(this.zoom * 0.65, this.zoom * 0.65);
      ctx.fillStyle = this.terrainPattern;
      const pad = 2500;
      ctx.fillRect(-pad, -pad, pad * 2, pad * 2);
      ctx.restore();
    }

    // Soft biome tints (radial organic patches, zero hard edges)
    const biomeTints = {
      desert: 'rgba(196, 154, 82, 0.42)',
      snow: 'rgba(218, 232, 245, 0.55)',
      swamp: 'rgba(42, 58, 34, 0.48)',
      volcanic: 'rgba(72, 28, 24, 0.55)',
      forest: 'rgba(24, 52, 24, 0.24)',
    };

    const visibleProps = [];
    const roadCoords = [];
    const waterCoords = [];

    for (let y = 0; y < state.map.height; y++) {
      for (let x = 0; x < state.map.width; x++) {
        const { sx, sy } = this.worldToScreen(x, y);
        if (sx + hw * 2 < -60 || sx - hw * 2 > w + 60 || sy + hh * 2 < -60 || sy - hh * 2 > h + 60) continue;
        if (!visSet.has(`${this.layerZ},${x},${y}`)) continue;

        const tId = grid[y][x];
        const cy = sy + hh;

        if (biomeTints[tId]) {
          const g = ctx.createRadialGradient(sx, cy, 4 * this.zoom, sx, cy, hw * 1.4);
          g.addColorStop(0, biomeTints[tId]);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(sx, cy, hw * 1.4, hh * 1.4, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // --- LAYER 2: Organic Ground Details ---
        if (tId === 'plains' && hash2d(x, y) > 0.72) {
          ctx.fillStyle = 'rgba(20, 42, 16, 0.35)';
          ctx.beginPath();
          ctx.ellipse(sx + (hash2d(y, x) - 0.5) * 14 * this.zoom, cy, 3 * this.zoom, 1.5 * this.zoom, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        if (tId === 'road') roadCoords.push({ x, y, sx, cy });
        if (tId === 'water') waterCoords.push({ x, y, sx, cy });

        // --- LAYER 4: Forests & Mountains (queued for depth sort) ---
        if (tId === 'forest') {
          visibleProps.push({ depth: x + y + 0.15, sx, sy: cy, type: 'trees', scale: 0.44 });
        } else if (tId === 'mountain') {
          visibleProps.push({ depth: x + y + 0.25, sx, sy: cy, type: 'mountain', scale: 0.46 });
        }
      }
    }

    // --- LAYER 3: Organic Rivers & Winding Roads ---
    for (const wPt of waterCoords) {
      const g = ctx.createRadialGradient(wPt.sx, wPt.cy, 4 * this.zoom, wPt.sx, wPt.cy, hw * 1.3);
      g.addColorStop(0, '#0c3b54');
      g.addColorStop(0.55, '#135c7a');
      g.addColorStop(0.76, '#2e7d8a');
      g.addColorStop(0.88, '#7a6c49'); // mossy earthen bank
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(wPt.sx, wPt.cy, hw * 1.3, hh * 1.3, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Subtle painted water shimmer lines
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
      ctx.lineWidth = Math.max(1, 1.2 * this.zoom);
      ctx.beginPath();
      ctx.moveTo(wPt.sx - 12 * this.zoom, wPt.cy - 2 * this.zoom);
      ctx.quadraticCurveTo(wPt.sx, wPt.cy - 5 * this.zoom, wPt.sx + 12 * this.zoom, wPt.cy - 1 * this.zoom);
      ctx.stroke();
    }

    if (roadCoords.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const rPt of roadCoords) {
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
          const nx = rPt.x + dx;
          const ny = rPt.y + dy;
          if (grid[ny]?.[nx] === 'road') {
            const nextScr = this.worldToScreen(nx, ny);
            ctx.strokeStyle = 'rgba(82, 62, 38, 0.55)';
            ctx.lineWidth = 14 * this.zoom;
            ctx.beginPath();
            ctx.moveTo(rPt.sx, rPt.cy);
            ctx.lineTo(nextScr.sx, nextScr.sy + hh);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(145, 118, 78, 0.72)';
            ctx.lineWidth = 7 * this.zoom;
            ctx.beginPath();
            ctx.moveTo(rPt.sx, rPt.cy);
            ctx.lineTo(nextScr.sx, nextScr.sy + hh);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // --- LAYER 5 & 6: Map Objects & Heroes (Painter's depth sort) ---
    for (const obj of state.map.objects || []) {
      if ((obj.z || 0) !== this.layerZ) continue;
      if (!visSet.has(`${this.layerZ},${obj.x},${obj.y}`)) continue;
      const { sx, sy } = this.worldToScreen(obj.x, obj.y);
      const ownerPlayer = obj.ownerSeat !== null && obj.ownerSeat !== undefined
        ? state.players.find((p) => p.seat === obj.ownerSeat)
        : null;
      const color = FACTIONS[ownerPlayer?.factionId || obj.subtype]?.themeColor || '#2563eb';
      visibleProps.push({
        depth: obj.x + obj.y + 0.4,
        sx,
        sy: sy + hh,
        type: obj.type,
        color,
        scale: obj.type === 'city' ? 0.54 : obj.type === 'resource' ? 0.34 : 0.42,
      });
    }

    for (const hero of state.heroes || []) {
      if ((hero.z || 0) !== this.layerZ) continue;
      const hx = hero._animX ?? hero.x;
      const hy = hero._animY ?? hero.y;
      const { sx, sy } = this.worldToScreen(hx, hy);
      visibleProps.push({
        depth: hx + hy + 0.55,
        sx,
        sy: sy + hh,
        type: 'hero',
        isSelected: hero.id === selectedHeroId,
        scale: 0.44,
      });
    }

    visibleProps.sort((a, b) => a.depth - b.depth);

    for (const p of visibleProps) {
      // Soft ground shadow under every sprite
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(p.sx + 4 * this.zoom, p.sy + 4 * this.zoom, 24 * this.zoom, 10 * this.zoom, 0, 0, Math.PI * 2);
      ctx.fill();

      if (p.isSelected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy + 3 * this.zoom, 24 * this.zoom, 11 * this.zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const img = this.images[p.type];
      if (img) {
        const sw = img.width * p.scale * this.zoom;
        const sh = img.height * p.scale * this.zoom;
        ctx.drawImage(img, p.sx - sw / 2, p.sy - sh * 0.84, sw, sh);
      }
    }

    // --- LAYER 7: Glowing Path Waypoints & Soft Atmospheric Fog of War ---
    for (let i = 0; i < previewPath.length; i++) {
      const step = previewPath[i];
      if ((step.z || 0) !== this.layerZ) continue;
      const { sx, sy } = this.worldToScreen(step.x, step.y);
      const isLast = i === previewPath.length - 1;
      ctx.save();
      ctx.fillStyle = isLast ? '#fbbf24' : 'rgba(253, 224, 71, 0.72)';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(sx, sy + hh, (isLast ? 6.5 : 3.5) * this.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Soft feathered Fog of War on unexplored tiles (no sharp checkerboard lines!)
    for (let y = 0; y < state.map.height; y++) {
      for (let x = 0; x < state.map.width; x++) {
        if (visSet.has(`${this.layerZ},${x},${y}`)) continue;
        const { sx, sy } = this.worldToScreen(x, y);
        if (sx + hw * 2 < -60 || sx - hw * 2 > w + 60 || sy + hh * 2 < -60 || sy - hh * 2 > h + 60) continue;
        const cy = sy + hh;
        const fog = ctx.createRadialGradient(sx, cy, hw * 0.4, sx, cy, hw * 1.45);
        fog.addColorStop(0, 'rgba(6, 9, 17, 0.96)');
        fog.addColorStop(0.75, 'rgba(6, 9, 17, 0.85)');
        fog.addColorStop(1, 'rgba(6, 9, 17, 0)');
        ctx.fillStyle = fog;
        ctx.beginPath();
        ctx.ellipse(sx, cy, hw * 1.45, hh * 1.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
