// Procedural Realistic-Fantasy Sprite & Terrain Atlas (zero emojis, zero flat grid tiles)
// Produces offscreen Canvas sprites usable by both PixiJS v8 (Texture.from) and Canvas 2D fallback.

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function hash2d(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

const TERRAIN_PALETTES = {
  plains: ['#4b6e35', '#5a803f', '#3d5c2b', '#6d9149'],
  forest: ['#2f4f28', '#3a5f31', '#253f20', '#486b3a'],
  road: ['#8b6f47', '#9c7d52', '#735a38', '#ad8f63'],
  desert: ['#c49a52', '#d4aa62', '#a88140', '#dfba74'],
  snow: ['#cbd5e1', '#e2e8f0', '#94a3b8', '#f1f5f9'],
  swamp: ['#36472b', '#455736', '#293722', '#52663f'],
  volcanic: ['#3b2322', '#4c2c2a', '#261515', '#7c2d12'],
  subterranean: ['#27303f', '#333f52', '#1c232e', '#475569'],
  water: ['#164e63', '#0e7490', '#0c4a6e', '#38bdf8'],
  mountain: ['#4b5563', '#64748b', '#334155', '#94a3b8'],
};

function createTerrainTile(terrainId, variant = 0) {
  const w = 96;
  const h = 52;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const pal = TERRAIN_PALETTES[terrainId] || TERRAIN_PALETTES.plains;

  // Soft diamond clip with 2px bleed so adjacent tiles blend seamlessly without grid seams
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w / 2, 1);
  ctx.lineTo(w - 1, h / 2);
  ctx.lineTo(w / 2, h - 1);
  ctx.lineTo(1, h / 2);
  ctx.closePath();
  ctx.clip();

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, pal[1]);
  grad.addColorStop(0.55, pal[0]);
  grad.addColorStop(1, pal[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Micro-texture mottling (grass, pebbles, sand ripples, water shimmer)
  for (let i = 0; i < 48; i++) {
    const rx = hash2d(i + variant * 17, 11) * w;
    const ry = hash2d(i + variant * 29, 23) * h;
    const rad = 1.5 + hash2d(i, 7) * 4.5;
    ctx.fillStyle = i % 3 === 0 ? pal[3] : pal[2];
    ctx.globalAlpha = terrainId === 'water' ? 0.25 : 0.18;
    ctx.beginPath();
    ctx.ellipse(rx, ry, rad * (terrainId === 'water' ? 2.2 : 1.2), rad * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (terrainId === 'road') {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#5c462a';
    for (let i = 0; i < 14; i++) {
      const rx = 20 + hash2d(i, variant + 5) * 56;
      const ry = 12 + hash2d(i, variant + 9) * 28;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 3.2, 1.8, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  return c;
}

function createTreeSprite(type = 'pine') {
  const c = makeCanvas(76, 92);
  const ctx = c.getContext('2d');
  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(42, 78, 22, 10, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#4a3222';
  ctx.fillRect(34, 58, 8, 20);
  ctx.fillStyle = '#6b4832';
  ctx.fillRect(34, 58, 3, 20);

  if (type === 'pine') {
    const tiers = [
      { y: 62, w: 28, h: 24, light: '#2f6b3c', dark: '#183c22' },
      { y: 46, w: 22, h: 22, light: '#387d47', dark: '#1d4929' },
      { y: 31, w: 15, h: 20, light: '#479457', dark: '#245832' },
    ];
    for (const t of tiers) {
      ctx.beginPath();
      ctx.moveTo(38, t.y - t.h);
      ctx.lineTo(38 + t.w, t.y);
      ctx.lineTo(38 - t.w, t.y);
      ctx.closePath();
      const g = ctx.createLinearGradient(38 - t.w, t.y - t.h, 38 + t.w, t.y);
      g.addColorStop(0, t.light);
      g.addColorStop(1, t.dark);
      ctx.fillStyle = g;
      ctx.fill();
    }
  } else {
    // Broadleaf oak canopy clusters
    const blobs = [
      { x: 26, y: 46, r: 16, col: '#2d5a2e' },
      { x: 49, y: 48, r: 15, col: '#1f4221' },
      { x: 38, y: 34, r: 18, col: '#3e783d' },
      { x: 33, y: 30, r: 11, col: '#55964f' },
    ];
    for (const b of blobs) {
      ctx.fillStyle = b.col;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}

function createMountainSprite() {
  const c = makeCanvas(110, 96);
  const ctx = c.getContext('2d');
  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(58, 80, 44, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawPeak = (cx, topY, halfW, baseY) => {
    // Lit left slope
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx - halfW, baseY);
    ctx.lineTo(cx - 2, baseY + 5);
    ctx.closePath();
    ctx.fillStyle = '#788496';
    ctx.fill();

    // Shadowed right slope
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx - 2, baseY + 5);
    ctx.lineTo(cx + halfW, baseY);
    ctx.closePath();
    ctx.fillStyle = '#3b4454';
    ctx.fill();

    // Snowcap
    const snowH = (baseY - topY) * 0.32;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx - halfW * 0.34, topY + snowH);
    ctx.lineTo(cx - 2, topY + snowH * 0.85);
    ctx.lineTo(cx + halfW * 0.3, topY + snowH * 1.05);
    ctx.closePath();
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
  };

  drawPeak(34, 30, 26, 76);
  drawPeak(76, 34, 24, 78);
  drawPeak(54, 12, 34, 80);
  return c;
}

function createCastleSprite(bannerColor = '#dc2626') {
  const c = makeCanvas(116, 112);
  const ctx = c.getContext('2d');

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(60, 94, 46, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Courtyard base & stone curtain wall
  const stoneGrad = ctx.createLinearGradient(20, 48, 96, 94);
  stoneGrad.addColorStop(0, '#94a3b8');
  stoneGrad.addColorStop(1, '#475569');
  ctx.fillStyle = stoneGrad;
  ctx.fillRect(24, 56, 68, 34);

  // Central keep
  ctx.fillStyle = '#64748b';
  ctx.fillRect(40, 30, 36, 46);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(40, 30, 16, 46);

  // Keep pitched roof
  ctx.beginPath();
  ctx.moveTo(58, 10);
  ctx.lineTo(80, 32);
  ctx.lineTo(36, 32);
  ctx.closePath();
  ctx.fillStyle = '#1e3a8a';
  ctx.fill();

  // Side towers
  for (const tx of [20, 82]) {
    ctx.fillStyle = tx === 20 ? '#94a3b8' : '#475569';
    ctx.fillRect(tx, 42, 16, 48);
    ctx.beginPath();
    ctx.moveTo(tx + 8, 24);
    ctx.lineTo(tx + 18, 43);
    ctx.lineTo(tx - 2, 43);
    ctx.closePath();
    ctx.fillStyle = '#1d4ed8';
    ctx.fill();
  }

  // Gatehouse arch
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(58, 82, 9, Math.PI, 0);
  ctx.lineTo(67, 90);
  ctx.lineTo(49, 90);
  ctx.closePath();
  ctx.fill();

  // Warm torchlight dots
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(45, 76, 3, 4);
  ctx.fillRect(68, 76, 3, 4);

  // Heraldic banner on central spire
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(57, 2, 2, 12);
  ctx.fillStyle = bannerColor;
  ctx.beginPath();
  ctx.moveTo(59, 3);
  ctx.lineTo(73, 7);
  ctx.lineTo(59, 11);
  ctx.closePath();
  ctx.fill();
  return c;
}

function createHeroSprite(cloakColor = '#2563eb') {
  const c = makeCanvas(72, 82);
  const ctx = c.getContext('2d');

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(36, 70, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warhorse body & legs
  ctx.strokeStyle = '#d6d3d1';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(26, 54); ctx.lineTo(24, 68);
  ctx.moveTo(32, 55); ctx.lineTo(34, 69);
  ctx.moveTo(42, 54); ctx.lineTo(44, 68);
  ctx.moveTo(47, 52); ctx.lineTo(51, 66);
  ctx.stroke();

  ctx.fillStyle = '#e7e5e4';
  ctx.beginPath();
  ctx.ellipse(36, 49, 15, 8, -0.08, 0, Math.PI * 2);
  ctx.fill();
  // Horse neck & head
  ctx.beginPath();
  ctx.moveTo(46, 46);
  ctx.lineTo(54, 34);
  ctx.lineTo(60, 38);
  ctx.lineTo(51, 51);
  ctx.closePath();
  ctx.fill();

  // Barding & flowing cloak
  ctx.fillStyle = cloakColor;
  ctx.beginPath();
  ctx.moveTo(31, 30);
  ctx.lineTo(14, 46);
  ctx.lineTo(24, 52);
  ctx.lineTo(35, 38);
  ctx.closePath();
  ctx.fill();

  // Armored Knight torso & helm
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(31, 27, 10, 17);
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(36, 22, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Plume
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(34, 15, 5, 2.5, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Shield
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(37, 32);
  ctx.lineTo(45, 32);
  ctx.lineTo(45, 41);
  ctx.lineTo(41, 46);
  ctx.lineTo(37, 41);
  ctx.closePath();
  ctx.fill();

  // Lance
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(33, 38);
  ctx.lineTo(56, 10);
  ctx.stroke();

  return c;
}

function createMineSprite() {
  const c = makeCanvas(82, 74);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(42, 62, 30, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rock mound
  ctx.beginPath();
  ctx.moveTo(12, 60);
  ctx.quadraticCurveTo(40, 14, 72, 60);
  ctx.closePath();
  ctx.fillStyle = '#57534e';
  ctx.fill();

  // Tunnel entrance & timber frame
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(30, 38, 22, 22);
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 4;
  ctx.strokeRect(29, 37, 24, 23);

  // Lantern glow
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(41, 42, 3.5, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function createChestSprite() {
  const c = makeCanvas(56, 52);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(28, 42, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.fillRect(16, 24, 24, 16);
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.arc(28, 24, 12, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 24, 24, 16);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(26, 26, 4, 5);
  return c;
}

function createShrineSprite() {
  const c = makeCanvas(64, 76);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(32, 64, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Stone obelisk
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(32, 12);
  ctx.lineTo(42, 62);
  ctx.lineTo(22, 62);
  ctx.closePath();
  ctx.fill();
  // Glowing rune
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(32, 36, 4.5, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function createArtifactSprite() {
  const c = makeCanvas(58, 62);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(56,189,248,0.22)';
  ctx.beginPath();
  ctx.arc(29, 32, 18, 0, Math.PI * 2);
  ctx.fill();
  // Pedestal
  ctx.fillStyle = '#64748b';
  ctx.fillRect(20, 42, 18, 10);
  // Glowing sword/relic
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(29, 14);
  ctx.lineTo(29, 42);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(22, 24);
  ctx.lineTo(36, 24);
  ctx.stroke();
  return c;
}

function createNeutralCampSprite() {
  const c = makeCanvas(72, 68);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(36, 56, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tent
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.moveTo(36, 22);
  ctx.lineTo(56, 52);
  ctx.lineTo(16, 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#450a0a';
  ctx.beginPath();
  ctx.moveTo(36, 34);
  ctx.lineTo(42, 52);
  ctx.lineTo(30, 52);
  ctx.closePath();
  ctx.fill();
  return c;
}

export class FantasyAtlas {
  constructor() {
    this.canvases = new Map();
  }

  getCanvas(key, builder) {
    if (!this.canvases.has(key)) {
      this.canvases.set(key, builder());
    }
    return this.canvases.get(key);
  }

  getTerrain(terrainId, x, y) {
    const v = Math.abs((x * 7 + y * 13) % 3);
    return this.getCanvas(`t_${terrainId}_${v}`, () => createTerrainTile(terrainId, v));
  }

  getObjectSprite(type, color = '#dc2626') {
    if (type === 'pine' || type === 'oak') return this.getCanvas(`tree_${type}`, () => createTreeSprite(type));
    if (type === 'mountain') return this.getCanvas('mountain', () => createMountainSprite());
    if (type === 'city') return this.getCanvas(`castle_${color}`, () => createCastleSprite(color));
    if (type === 'hero') return this.getCanvas(`hero_${color}`, () => createHeroSprite(color));
    if (type === 'mine') return this.getCanvas('mine', () => createMineSprite());
    if (type === 'resource') return this.getCanvas('chest', () => createChestSprite());
    if (type === 'artifact') return this.getCanvas('artifact', () => createArtifactSprite());
    if (type === 'neutral') return this.getCanvas('neutral', () => createNeutralCampSprite());
    return this.getCanvas('shrine', () => createShrineSprite());
  }

  getHeroPortrait(color = '#2563eb') {
    return this.getCanvas(`portrait_${color}`, () => {
      const c = makeCanvas(56, 56);
      const ctx = c.getContext('2d');
      const bg = ctx.createLinearGradient(0, 0, 56, 56);
      bg.addColorStop(0, '#1e293b');
      bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 56, 56);

      // Cloak & shoulders
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(6, 56);
      ctx.quadraticCurveTo(28, 34, 50, 56);
      ctx.closePath();
      ctx.fill();

      // Gorget & steel pauldron
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(18, 36, 20, 14);
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(28, 24, 11, 0, Math.PI * 2);
      ctx.fill();
      // Visor slit
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(21, 22, 14, 3);
      // Crest plume
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(28, 11, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      return c;
    });
  }

  getCreatureThumb(tier = 1, color = '#3b82f6') {
    return this.getCanvas(`cthumb_${tier}_${color}`, () => {
      const c = makeCanvas(38, 34);
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(19, 17, 2, 19, 17, 20);
      g.addColorStop(0, color);
      g.addColorStop(1, '#0f172a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 38, 34);

      // Stylized unit silhouette by tier (1-2 infantry/archer, 3-5 cavalry/beast, 6-7 elite/dragon)
      ctx.fillStyle = '#e2e8f0';
      if (tier <= 2) {
        ctx.beginPath();
        ctx.arc(19, 12, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(14, 18, 10, 12);
      } else if (tier <= 5) {
        ctx.beginPath();
        ctx.moveTo(19, 6);
        ctx.lineTo(29, 26);
        ctx.lineTo(9, 26);
        ctx.closePath();
        ctx.fill();
      } else {
        // Winged elite crest
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(19, 6);
        ctx.lineTo(33, 14);
        ctx.lineTo(25, 28);
        ctx.lineTo(13, 28);
        ctx.lineTo(5, 14);
        ctx.closePath();
        ctx.fill();
      }
      return c;
    });
  }
}
