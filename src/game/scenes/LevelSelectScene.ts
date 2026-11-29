import Phaser from 'phaser';
import { compile } from '../../core/engine';
import { LEVELS } from '../../levels';
import { drawChip, drawIcon, drawStar } from '../draw';
import { TILE_COLORS, UI } from '../palette';
import { isUnlocked, save, totalStars } from '../save';
import { background, button, layout, text } from '../ui';

/** The levels, one card each: number, name, goal colours, stars; locked until the one before is cleared. */
export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('levels');
  }

  create() {
    const L = layout(this);
    const u = L.u;
    background(this);
    const headerH = 64 * u;
    button(this, L.x + 38 * u, L.y + headerH / 2, 44 * u, 44 * u, { icon: 'back' }, () => this.scene.start('menu'));
    text(this, L.x + L.w / 2, L.y + headerH / 2, 'Levels', 22 * u);
    text(this, L.x + L.w - 16 * u, L.y + headerH / 2, `★ ${totalStars()}/${LEVELS.length * 3}`, 16 * u, UI.accent, { origin: [1, 0.5] });
    const sv = save();
    const pad = 16 * u;
    const cardW = Math.min(L.w - pad * 2, 420 * u);
    const cardH = Math.min(92 * u, (L.h - headerH - 20 * u) / LEVELS.length - 12 * u);
    let y = L.y + headerH + 12 * u;
    LEVELS.forEach((lvl, k) => {
      const open = isUnlocked(lvl.id);
      const prog = sv.levels[lvl.id];
      const x0 = L.x + (L.w - cardW) / 2;
      const g = this.add.graphics();
      const r = 18 * u;
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(x0, y + 6 * u, cardW, cardH, r);
      g.fillStyle(open ? UI.buttonLight : UI.frame, 1);
      g.fillRoundedRect(x0, y, cardW, cardH, r);
      g.fillStyle(open ? UI.button : UI.frame, 1);
      g.fillRoundedRect(x0 + 4 * u, y + 5 * u, cardW - 8 * u, cardH - 9 * u, r * 0.85);
      text(this, x0 + 34 * u, y + cardH / 2, String(k + 1), 28 * u, open ? UI.accent : UI.textDim);
      text(this, x0 + 64 * u, y + cardH * 0.36, lvl.name, 19 * u, open ? UI.text : UI.textDim, { origin: [0, 0.5] });
      // the colours in play, as chips
      const c = compile(lvl);
      const used = new Set<number>();
      for (const st of c.queue) for (const x of st) used.add(x);
      for (const [, , st] of lvl.start ?? []) for (const ch of st) used.add('OSGYBVP'.indexOf(ch));
      [...used].sort().forEach((col, i) => {
        if (col < 0 || col >= TILE_COLORS.length) return;
        drawChip(g, col, x0 + 72 * u + i * 20 * u, y + cardH * 0.7, 7 * u);
      });
      if (open) {
        const sg = this.add.graphics();
        for (let q = 0; q < 3; q++) drawStar(sg, x0 + cardW - 84 * u + q * 30 * u, y + cardH * 0.42, 12 * u, (prog?.stars ?? 0) > q);
        if (prog) text(this, x0 + cardW - 54 * u, y + cardH * 0.76, `best ${prog.best} · par ${lvl.par}`, 11 * u, UI.textDim, { bold: false });
        else text(this, x0 + cardW - 54 * u, y + cardH * 0.76, `par ${lvl.par}`, 11 * u, UI.textDim, { bold: false });
        const hit = this.add.zone(x0 + cardW / 2, y + cardH / 2, cardW, cardH).setInteractive();
        hit.on('pointerup', () => this.scene.start('play', { id: lvl.id }));
      } else {
        const lg = this.add.graphics();
        drawIcon(lg, 'lock', x0 + cardW - 40 * u, y + cardH / 2, 30 * u, UI.textDim);
      }
      y += cardH + 12 * u;
    });
    const onRelayout = () => this.scene.restart();
    this.game.events.on('relayout', onRelayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', onRelayout));
  }
}
