// Canvas 2D 15x11 Hexagonal Tactical Battle Renderer
import { BATTLE_COLS, BATTLE_ROWS, getReachableHexes } from '../../shared/engine/hex_battle.js';

export class HexBattleRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hexR = 18;
    this.offsetX = 20;
    this.offsetY = 20;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(300, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(240, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = rect.width;
    this.viewH = rect.height;
    const rW = this.viewW / ((BATTLE_COLS + 0.8) * Math.sqrt(3));
    const rH = this.viewH / (BATTLE_ROWS * 1.5 + 1);
    this.hexR = Math.max(10, Math.min(rW, rH));
    const totalW = BATTLE_COLS * Math.sqrt(3) * this.hexR;
    const totalH = (BATTLE_ROWS * 1.5 + 0.5) * this.hexR;
    this.offsetX = (this.viewW - totalW) / 2 + this.hexR;
    this.offsetY = (this.viewH - totalH) / 2 + this.hexR;
  }

  hexToPixel(col, row) {
    const w = Math.sqrt(3) * this.hexR;
    const x = this.offsetX + col * w + (row & 1 ? w / 2 : 0);
    const y = this.offsetY + row * (this.hexR * 1.5);
    return { x, y };
  }

  pixelToHex(px, py) {
    let best = null;
    let bestDist = Infinity;
    for (let r = 0; r < BATTLE_ROWS; r++) {
      for (let c = 0; c < BATTLE_COLS; c++) {
        const { x, y } = this.hexToPixel(c, r);
        const d = Math.hypot(px - x, py - y);
        if (d < bestDist && d <= this.hexR * 1.05) {
          bestDist = d;
          best = { col: c, row: r };
        }
      }
    }
    return best;
  }

  drawHex(x, y, fill, stroke = '#334155', lineWidth = 1) {
    const ctx = this.ctx;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 180) * (60 * i - 30);
      const vx = x + this.hexR * Math.cos(ang);
      const vy = y + this.hexR * Math.sin(ang);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  render(battle) {
    if (!battle) return;
    this.resize();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    const active = battle.stacks.find((s) => s.uid === battle.activeUid);
    const reachSet = new Set(
      active ? getReachableHexes(battle, active).map((h) => `${h.col},${h.row}`) : []
    );
    const obsSet = new Set((battle.obstacles || []).map((o) => `${o.col},${o.row}`));

    for (let r = 0; r < BATTLE_ROWS; r++) {
      for (let c = 0; c < BATTLE_COLS; c++) {
        const { x, y } = this.hexToPixel(c, r);
        const key = `${c},${r}`;
        const wall = (battle.walls || []).find((w) => w.col === c && w.row === r && w.hp > 0);
        let fill = '#1e293b';
        if (obsSet.has(key)) fill = '#475569';
        else if (wall) fill = wall.type === 'gate' ? '#78350f' : '#64748b';
        else if (reachSet.has(key)) fill = 'rgba(59, 130, 246, 0.35)';
        this.drawHex(x, y, fill, '#334155', 1);
      }
    }

    for (const s of battle.stacks) {
      if (s.count <= 0) continue;
      const { x, y } = this.hexToPixel(s.col, s.row);
      const isAct = s.uid === battle.activeUid;
      this.drawHex(
        x,
        y,
        s.side === 'attacker' ? '#1d4ed8' : '#b91c1c',
        isAct ? '#fde047' : '#ffffff',
        isAct ? 2.5 : 1.2
      );
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(10, Math.round(this.hexR * 0.6))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(s.count), x, y);
    }
  }
}
