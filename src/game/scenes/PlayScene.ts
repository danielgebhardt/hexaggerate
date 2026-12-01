/**
 * Playing one level. The rules live in src/core (Session); this scene draws the board,
 * takes input (drag a tray stack onto a cell, or tap a stack then a cell), and animates the
 * events the engine returns, in order. Input is locked while events play.
 */
import Phaser from 'phaser';
import { cellKey, fitsPad, formatStack, hasEmptyCell, isOpen, nextTray, remaining } from '../../core/engine';
import { DIRS, fromPixel, hexCorners, toPixel } from '../../core/hex';
import { Session } from '../../core/session';
import { SETS, parseId, levelNumber } from '../../core/sets';
import type { CrackEvent, GameEvent, LevelDef, Move, ThawEvent } from '../../core/types';
import { LEVELS, levelById } from '../../levels';
import { sfx, unlockAudio } from '../audio';
import {
  EDGE_CORNERS,
  MAX_DRAWN,
  TILT,
  drawCell,
  drawChip,
  drawCrackedStone,
  drawFence,
  drawIce,
  drawLock,
  drawPad,
  drawPortal,
  drawStack,
  drawStar,
  drawStone,
  drawTile,
  hexPoints,
  iceBadge,
  lockBadge,
  stackStep,
} from '../draw';
import { FEEL } from '../feel';
import { TILE_COLORS, UI, hex } from '../palette';
import { haptic } from '../platform';
import { markTipSeen, recordClear, save } from '../save';
import { type Button, type Layout, background, button, layout, modal, panelOf, text } from '../ui';

type Rect = [number, number, number, number];

interface Drag {
  slot: number;
  /** Where the finger went down (canvas px). */
  x0: number;
  y0: number;
  /** A real drag (moved past DRAG_START_PX), not a tap. */
  moving: boolean;
  /** The cell under the floating stack, or -1. */
  target: number;
}

export class PlayScene extends Phaser.Scene {
  level!: LevelDef;
  session!: Session;
  private L!: Layout;
  /** Board geometry: hex corner radius of a cell, tile radius, board centre (canvas px). */
  private size = 0;
  private tileR = 0;
  private ox = 0;
  private oy = 0;
  private index = new Map<string, number>();
  /** What is drawn on each cell right now (lags the session's state while events play). */
  private display: number[][] = [];
  /** Cracks and ice as drawn right now (they lag the session's state like `display`). */
  private shownCracks: number[] = [];
  private shownIce: number[] = [];
  private iceTexts: (Phaser.GameObjects.Text | null)[] = [];
  /** Pads and portal swirls (static, over the highlight). */
  marks!: Phaser.GameObjects.Graphics;
  private portalBadges: { cell: number; g: Phaser.GameObjects.Graphics }[] = [];
  private views: Phaser.GameObjects.Graphics[] = [];
  private counts: (Phaser.GameObjects.Text | null)[] = [];
  private hot!: Phaser.GameObjects.Graphics;
  /** Tray: slot centres (stack base) and their views. */
  private slots: { x: number; y: number; r: number; g: Phaser.GameObjects.Graphics }[] = [];
  private trayRing!: Phaser.GameObjects.Graphics;
  private preview!: Phaser.GameObjects.Graphics;
  private ghost: Phaser.GameObjects.Graphics | null = null;
  /** Set while events play; input is locked. */
  busy = 0;
  /** Which panel is open: 'intro', 'win', 'lose', or null. */
  overlay: string | null = null;
  private overlayC: Phaser.GameObjects.Container | null = null;
  private panelButtons: Record<string, Button> = {};
  selected = -1;
  drag: Drag | null = null;
  private hud!: { moves: Phaser.GameObjects.Text; par: Phaser.GameObjects.Text; goal: Phaser.GameObjects.Graphics; goalTexts: Phaser.GameObjects.Text[] };
  private buttons: Record<string, Button> = {};
  /** Bumped on undo/restart so a running animation stops touching the board. */
  private gen = 0;

  constructor() {
    super('play');
  }

  create(data: { id?: string; session?: Session }) {
    this.level = levelById(data?.id ?? '') ?? LEVELS[0];
    this.session = data?.session && data.session.level.id === this.level.id ? data.session : new Session(this.level);
    this.busy = 0;
    // every animation here runs on this scene's tweens and clock: ?speed scales them all alike
    const speed = (this.registry.get('speed') as number | undefined) ?? 1;
    this.tweens.timeScale = speed;
    this.time.timeScale = speed;
    this.overlay = null;
    this.overlayC = null;
    this.selected = -1;
    this.drag = null;
    this.ghost = null;
    this.L = layout(this);
    background(this);
    this.buildHud();
    this.buildBoard();
    this.buildTray();
    this.syncAll();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    const onRelayout = () => this.scene.restart({ id: this.level.id, session: this.session });
    this.game.events.on('relayout', onRelayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', onRelayout));
    // the test/debug hook
    const w = window as unknown as { __hex?: Record<string, unknown> };
    w.__hex = { ...(w.__hex ?? {}), play: this.hook() };
    if (!data?.session && !save().tipsSeen.includes(this.level.id)) this.showIntro();
    else if (this.session.status !== 'playing') this.time.delayedCall(10, () => this.showEnd());
  }

  /** The level's display number. */
  private number() {
    const p = parseId(this.level.id);
    return p ? levelNumber(p.set, p.pos) : LEVELS.indexOf(this.level) + 1;
  }

  /** Back to the level grid of this level's set. */
  private toLevels() {
    this.scene.start('levels', { set: parseId(this.level.id)?.set });
  }

  // ---------------------------------------------------------------- layout and drawing

  private buildHud() {
    const { L } = this;
    const u = L.u;
    const top = L.y;
    const barH = 56 * u;
    this.buttons.back = button(this, L.x + 32 * u, top + barH / 2, 44 * u, 44 * u, { icon: 'back' }, () => this.toLevels());
    const idx = this.number();
    text(this, L.x + L.w / 2, top + barH * 0.36, this.level.name, 20 * u);
    text(this, L.x + L.w / 2, top + barH * 0.78, `Level ${idx}`, 12 * u, UI.textDim, { bold: false });
    const moves = text(this, L.x + L.w - 16 * u, top + barH * 0.36, '', 20 * u, UI.text, { origin: [1, 0.5] });
    const par = text(this, L.x + L.w - 16 * u, top + barH * 0.78, `par ${this.level.par}`, 12 * u, UI.textDim, { origin: [1, 0.5], bold: false });
    const goal = this.add.graphics();
    this.hud = { moves, par, goal, goalTexts: [] };
    // tip line under the goal
    text(this, L.x + L.w / 2, top + barH + 58 * u, this.level.tip, 12 * u, UI.textDim, { bold: false, wrap: L.w - 40 * u });
  }

  /** Goal entries: total tiles and/or tiles of a colour, each with a progress bar. */
  private goalItems(cleared: number[]): { color: number; need: number; got: number }[] {
    const c = this.session.c;
    const items: { color: number; need: number; got: number }[] = [];
    if (c.goalTotal) items.push({ color: -1, need: c.goalTotal, got: Math.min(c.goalTotal, cleared.reduce((a, b) => a + b, 0)) });
    c.goalColors.forEach((n, col) => n > 0 && items.push({ color: col, need: n, got: Math.min(n, cleared[col]) }));
    return items;
  }

  /** The goal bars, for the given cleared counts (during a move: as of the last burst shown). */
  private drawGoal(cleared = this.session.state.cleared) {
    const { L } = this;
    const u = L.u;
    const g = this.hud.goal;
    g.clear();
    for (const t of this.hud.goalTexts) t.destroy();
    this.hud.goalTexts = [];
    const items = this.goalItems(cleared);
    const y = L.y + 56 * u + 20 * u;
    const w = Math.min(L.w - 32 * u, 380 * u);
    const each = w / items.length;
    items.forEach((it, i) => {
      const x0 = L.x + (L.w - w) / 2 + i * each;
      const ix = x0 + 14 * u;
      if (it.color >= 0) drawChip(g, it.color, ix, y, 11 * u);
      else {
        // "any colour": three little chips
        drawChip(g, 0, ix - 6 * u, y + 3 * u, 7 * u);
        drawChip(g, 1, ix + 6 * u, y + 3 * u, 7 * u);
        drawChip(g, 3, ix, y - 6 * u, 7 * u);
      }
      const bx = x0 + 32 * u;
      const bw = each - 32 * u - 66 * u;
      g.fillStyle(UI.frameDark, 1);
      g.fillRoundedRect(bx, y - 6 * u, bw, 12 * u, 6 * u);
      const frac = it.got / it.need;
      const col = it.color >= 0 ? TILE_COLORS[it.color].base : UI.good;
      if (frac > 0) {
        g.fillStyle(col, 1);
        g.fillRoundedRect(bx, y - 6 * u, Math.max(12 * u, bw * frac), 12 * u, 6 * u);
      }
      const label = `${it.got}/${it.need}`;
      this.hud.goalTexts.push(text(this, bx + bw + 8 * u, y, label, 15 * u, frac >= 1 ? UI.good : UI.text, { origin: [0, 0.5] }));
    });
  }

  private buildBoard() {
    const { L } = this;
    const u = L.u;
    const c = this.session.c;
    const R = this.level.radius;
    const boardTop = L.y + 56 * u + 84 * u;
    const trayH = 200 * u;
    const boardBottom = L.y + L.h - trayH;
    const availW = L.w * 0.96;
    const availH = boardBottom - boardTop;
    const head = 1.8; // headroom above the top row for stacks, in cell sizes
    this.size = Math.min(availW / ((2 * R + 1) * Math.sqrt(3)), availH / ((3 * R + 2) * TILT + head));
    this.tileR = this.size * 0.9;
    const boardH = ((3 * R + 2) * TILT + head) * this.size;
    this.ox = L.x + L.w / 2;
    this.oy = boardTop + (availH - boardH) / 2 + head * this.size + (1.5 * R + 1) * this.size * TILT;
    this.index.clear();
    c.cells.forEach((a, i) => this.index.set(cellKey(a.q, a.r), i));
    // static board: sockets and stone pillars, drawn back to front
    const order = c.cells.map((_, i) => i).sort((a, b) => this.cellXY(a).y - this.cellXY(b).y);
    const base = this.add.graphics().setDepth(1);
    for (const i of order) {
      const p = this.cellXY(i);
      if (!c.blocked[i]) drawCell(base, p.x, p.y, this.size);
    }
    this.hot = this.add.graphics().setDepth(2);
    // colour pads and portals sit on the sockets, over the highlight
    const marks = this.add.graphics().setDepth(3);
    this.marks = marks;
    for (const i of order) {
      const p = this.cellXY(i);
      if (c.pad[i] >= 0) drawPad(marks, p.x, p.y, this.size, c.pad[i]);
      if (c.portal[i] >= 0) drawPortal(marks, p.x, p.y, this.size);
    }
    this.views = [];
    this.counts = [];
    this.iceTexts = [];
    this.portalBadges = [];
    for (let i = 0; i < c.cells.length; i++) {
      const p = this.cellXY(i);
      // lower rows draw over higher ones (their stacks stand in front)
      const g = this.add.graphics().setDepth(10 + p.y / 10000);
      if (c.blocked[i]) drawStone(g, p.x, p.y, this.size * 0.98);
      this.views.push(g);
      this.counts.push(null);
      this.iceTexts.push(null);
    }
    // fences: rails along shared edges, ordered with the stacks by their lower end
    for (const [i, j] of c.fences) {
      const d = DIRS.findIndex((dd) => c.cells[i].q + dd.q === c.cells[j].q && c.cells[i].r + dd.r === c.cells[j].r);
      const p = this.cellXY(i);
      const corners = hexCorners(0, 0, this.size).map((q) => ({ x: p.x + q.x, y: p.y + q.y * TILT }));
      const [a, b] = EDGE_CORNERS[d].map((k) => corners[k]);
      const fg = this.add.graphics().setDepth(10 + Math.max(a.y, b.y) / 10000 + 0.00005);
      drawFence(fg, a.x, a.y, b.x, b.y, this.size * 0.32);
    }
    // portal numbers, on a badge at the front of each end (stays visible over a stack)
    let pair = 0;
    const seen = new Set<number>();
    c.portal.forEach((j, i) => {
      if (j < 0 || seen.has(i)) return;
      pair++;
      for (const k of [i, j]) {
        seen.add(k);
        const p = this.cellXY(k);
        const bx = p.x;
        const by = p.y + this.size * 0.62 * TILT;
        const r = this.size * 0.2;
        const bg = this.add.graphics().setDepth(this.views[k].depth + 0.004);
        bg.fillStyle(UI.portalDark, 1).fillCircle(bx, by, r + this.L.u * 1.5);
        bg.fillStyle(UI.portalLight, 1).fillCircle(bx, by, r);
        text(this, bx, by, String(pair), r * 1.4, UI.portalDark).setDepth(this.views[k].depth + 0.005);
        this.portalBadges.push({ cell: k, g: bg });
      }
    });
  }

  private buildTray() {
    const { L } = this;
    const u = L.u;
    const r = Math.min(this.tileR * 1.05, (L.w / 3) * 0.3, 44 * u);
    const y = L.y + L.h - 112 * u;
    this.trayRing = this.add.graphics().setDepth(5);
    this.slots = [0, 1, 2].map((k) => ({ x: L.x + (L.w * (k + 0.5)) / 3, y, r, g: this.add.graphics().setDepth(20) }));
    // bottom row: undo, next-tray preview, restart
    const by = L.y + L.h - 34 * u;
    this.buttons.undo = button(this, L.x + 44 * u, by, 64 * u, 52 * u, { icon: 'undo' }, () => this.undo());
    this.buttons.restart = button(this, L.x + L.w - 44 * u, by, 64 * u, 52 * u, { icon: 'restart' }, () => this.restart());
    this.preview = this.add.graphics().setDepth(5);
    text(this, L.x + L.w / 2, by - 24 * u, 'next', 11 * u, UI.textDim, { bold: false });
  }

  /** Centre of cell i (canvas px). */
  private cellXY(i: number) {
    const p = toPixel(this.session.c.cells[i], this.size);
    return { x: this.ox + p.x, y: this.oy + p.y * TILT };
  }

  /** The cell under a point (canvas px), or -1. */
  private cellAt(x: number, y: number): number {
    const a = fromPixel({ x: x - this.ox, y: (y - this.oy) / TILT }, this.size);
    return this.index.get(cellKey(a.q, a.r)) ?? -1;
  }

  /** Top face of the top tile of cell i's drawn stack (canvas px). */
  private topXY(i: number, n = this.display[i].length) {
    const p = this.cellXY(i);
    return { x: p.x, y: p.y - Math.max(0, n - 1) * stackStep(n, this.tileR) };
  }

  private drawCellStack(i: number) {
    const g = this.views[i];
    if (this.session.c.blocked[i]) return;
    g.clear();
    this.counts[i]?.destroy();
    this.counts[i] = null;
    this.iceTexts[i]?.destroy();
    this.iceTexts[i] = null;
    const p = this.cellXY(i);
    if (this.shownCracks[i]) {
      drawCrackedStone(g, p.x, p.y, this.size * 0.98, this.shownCracks[i]);
      return;
    }
    const st = this.display[i];
    if (st.length) drawStack(g, st, p.x, p.y, this.tileR);
    const key = this.session.c.key[i];
    if (st.length && this.shownIce[i] && key >= 0) {
      drawLock(g, p.x, p.y, this.tileR, st.length, key);
      // the pin count, on a steel badge
      const b = lockBadge(st.length, this.tileR);
      const br = this.tileR * 0.24;
      g.fillStyle(UI.chainDark, 1);
      g.fillCircle(p.x + b.x, p.y + b.y, br + this.L.u * 1.5);
      g.fillStyle(UI.chain, 1);
      g.fillCircle(p.x + b.x, p.y + b.y, br);
      this.iceTexts[i] = text(this, p.x + b.x, p.y + b.y, String(this.shownIce[i]), br * 1.35, UI.chainDark).setDepth(g.depth + 0.002);
    } else if (st.length && this.shownIce[i]) {
      drawIce(g, p.x, p.y, this.tileR, st.length, this.shownIce[i]);
      // the count, on a frosty badge
      const b = iceBadge(st.length, this.tileR);
      const br = this.tileR * 0.3;
      g.fillStyle(0x1c3c5c, 0.9);
      g.fillCircle(p.x + b.x, p.y + b.y, br + this.L.u * 1.5);
      g.fillStyle(0xe8f7ff, 1);
      g.fillCircle(p.x + b.x, p.y + b.y, br);
      this.iceTexts[i] = text(this, p.x + b.x, p.y + b.y, String(this.shownIce[i]), br * 1.35, 0x1c3c5c).setDepth(g.depth + 0.002);
    }
    if (st.length > MAX_DRAWN) {
      const t = this.topXY(i);
      this.counts[i] = text(this, t.x, t.y - this.tileR * 0.05, String(st.length), this.tileR * 0.55, 0x10132a)
        .setDepth(g.depth + 0.001)
        .setStroke(hex(0xffffff), this.L.u * 3);
    }
  }

  private drawTray() {
    const s = this.session.state;
    const q = this.session.c.queue;
    this.trayRing.clear();
    this.slots.forEach((sl, k) => {
      sl.g.clear();
      sl.g.setPosition(0, 0).setAlpha(1);
      // slot socket
      this.trayRing.fillStyle(this.selected === k ? UI.cellHot : UI.frameDark, this.selected === k ? 0.55 : 0.6);
      this.trayRing.fillPoints(hexPoints(sl.x, sl.y + sl.r * 0.1, sl.r * 1.25), true);
      const t = s.tray[k];
      if (t >= 0 && !(this.drag?.moving && this.drag.slot === k)) drawStack(sl.g, q[t], sl.x, sl.y, sl.r);
    });
    // next tray preview
    this.preview.clear();
    const { L } = this;
    const u = L.u;
    const nx = nextTray(this.session.c, s);
    const pr = 9 * u;
    nx.forEach((qi, i) => {
      const x = L.x + L.w / 2 + (i - (nx.length - 1) / 2) * 34 * u;
      drawStack(this.preview, q[qi], x, L.y + L.h - 26 * u, pr);
    });
    if (!nx.length) this.preview.fillStyle(UI.textDim, 0.4).fillRect(L.x + L.w / 2 - 12 * u, L.y + L.h - 27 * u, 24 * u, 2 * u);
  }

  private drawHot() {
    this.hot.clear();
    const s = this.session.state;
    const c = this.session.c;
    const target = this.drag?.moving ? this.drag.target : -1;
    if (target >= 0) {
      const p = this.cellXY(target);
      drawCell(this.hot, p.x, p.y, this.size, 1);
    } else if (this.selected >= 0) {
      // tap mode: show every cell the selected stack can go to (pads only take their colour)
      const st = c.queue[s.tray[this.selected]];
      for (let i = 0; i < c.cells.length; i++) {
        if (!isOpen(c, s, i) || !fitsPad(c, st, i)) continue;
        const p = this.cellXY(i);
        drawCell(this.hot, p.x, p.y, this.size, 0.45);
      }
    }
  }

  private updateHud(cleared = this.session.state.cleared) {
    this.hud.moves.setText(String(this.session.placements));
    this.hud.moves.setColor(hex(this.session.placements > this.level.par ? UI.accent : UI.text));
    this.drawGoal(cleared);
    this.buttons.undo.setEnabled(this.session.history.length > 0);
  }

  /** Redraw everything from the session's current state. */
  private syncAll() {
    this.display = this.session.state.stacks.map((st) => st.slice());
    this.shownCracks = this.session.state.cracks.slice();
    this.shownIce = this.session.state.ice.slice();
    for (let i = 0; i < this.display.length; i++) this.drawCellStack(i);
    this.drawTray();
    this.drawHot();
    this.updateHud();
  }

  // ---------------------------------------------------------------- input

  private locked() {
    return this.busy > 0 || this.overlay !== null || this.session.status !== 'playing';
  }

  private slotAt(x: number, y: number): number {
    const s = this.session.state;
    for (let k = 0; k < this.slots.length; k++) {
      const sl = this.slots[k];
      if (s.tray[k] < 0) continue;
      const dx = x - sl.x;
      const dy = y - (sl.y - sl.r * 0.3);
      if (Math.abs(dx) < this.L.w / 6 && Math.abs(dy) < sl.r * 1.8) return k;
    }
    return -1;
  }

  /** Can tray slot `slot`'s stack go on `cell`? (Open, and the pad there, if any, fits.) */
  private canDrop(cell: number, slot: number) {
    const { c, state } = this.session;
    return cell >= 0 && state.tray[slot] >= 0 && isOpen(c, state, cell) && fitsPad(c, c.queue[state.tray[slot]], cell);
  }

  private onDown(p: Phaser.Input.Pointer) {
    unlockAudio();
    if (this.locked()) return;
    const k = this.slotAt(p.x, p.y);
    if (k >= 0) {
      this.drag = { slot: k, x0: p.x, y0: p.y, moving: false, target: -1 };
      return;
    }
    // tap mode: a selected stack, then a cell
    if (this.selected >= 0) {
      const cell = this.cellAt(p.x, p.y);
      if (this.canDrop(cell, this.selected)) {
        const slot = this.selected;
        this.selected = -1;
        void this.placeAt({ slot, cell }, null);
      } else if (cell >= 0 && isOpen(this.session.c, this.session.state, cell)) {
        // an open colour pad of another colour: say no, keep the selection
        sfx.bump();
        haptic.warn();
        this.flashCell(cell, UI.bad);
      } else {
        this.selected = -1;
        this.drawTray();
        this.drawHot();
      }
    }
  }

  private onMove(p: Phaser.Input.Pointer) {
    const d = this.drag;
    if (!d || !p.isDown) return;
    const u = this.L.u;
    if (!d.moving) {
      if (Math.hypot(p.x - d.x0, p.y - d.y0) < FEEL.DRAG_START_PX * u) return;
      d.moving = true;
      this.selected = -1;
      sfx.pick();
      haptic.light();
      this.ghost = this.add.graphics().setDepth(900);
      const st = this.session.c.queue[this.session.state.tray[d.slot]];
      drawStack(this.ghost, st, 0, 0, this.tileR);
      this.drawTray();
    }
    // the stack floats above the finger so it stays visible
    const gx = p.x;
    const gy = p.y - this.tileR * FEEL.DRAG_LIFT;
    this.ghost!.setPosition(gx, gy);
    const cell = this.cellAt(gx, gy);
    const target = this.canDrop(cell, d.slot) ? cell : -1;
    if (target !== d.target) {
      d.target = target;
      if (target >= 0) haptic.tick();
      this.drawHot();
    }
  }

  private onUp(p: Phaser.Input.Pointer) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (!d.moving) {
      // a tap on a tray stack selects it (tap again to drop the selection)
      if (this.slotAt(p.x, p.y) === d.slot) {
        this.selected = this.selected === d.slot ? -1 : d.slot;
        if (this.selected >= 0) sfx.pick();
      }
      this.drawTray();
      this.drawHot();
      return;
    }
    const ghost = this.ghost!;
    this.ghost = null;
    if (d.target >= 0) {
      void this.placeAt({ slot: d.slot, cell: d.target }, ghost);
      return;
    }
    // can't go there: fly back to the tray
    sfx.bump();
    haptic.warn();
    const sl = this.slots[d.slot];
    this.busy++;
    this.tweens.add({
      targets: ghost,
      x: sl.x,
      y: sl.y,
      duration: FEEL.SNAP_BACK_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        ghost.destroy();
        this.busy--;
        this.drawTray();
        this.drawHot();
      },
    });
    this.drawHot();
  }

  // ---------------------------------------------------------------- moves and animation

  private wait(ms: number) {
    return new Promise<void>((res) => this.time.delayedCall(ms, () => res()));
  }

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig) {
    return new Promise<void>((res) => this.tweens.add({ ...cfg, onComplete: () => res() }));
  }

  /** Place a tray stack and play its events. `ghost` is the dragged stack, if any. */
  private async placeAt(m: Move, ghost: Phaser.GameObjects.Graphics | null) {
    const queueIndex = this.session.state.tray[m.slot];
    const stack = this.session.c.queue[queueIndex];
    const events = this.session.play(m);
    if (!events) {
      ghost?.destroy();
      this.drawTray();
      return;
    }
    const gen = ++this.gen;
    this.busy++;
    // the stack glides onto its cell
    const sl = this.slots[m.slot];
    const g = ghost ?? this.add.graphics().setDepth(900);
    if (!ghost) {
      drawStack(g, stack, 0, 0, this.tileR);
      g.setPosition(sl.x, sl.y);
    }
    this.slots[m.slot].g.clear();
    this.drawHot();
    const to = this.cellXY(m.cell);
    await this.tween({ targets: g, x: to.x, y: to.y, duration: FEEL.PLACE_MS, ease: 'Cubic.easeOut' });
    g.destroy();
    if (gen !== this.gen) return;
    this.display[m.cell] = stack.slice();
    this.drawCellStack(m.cell);
    sfx.drop();
    haptic.light();
    this.shownCleared = this.session.history[this.session.history.length - 1].before.cleared.slice();
    this.updateHud(this.shownCleared);
    await this.wait(FEEL.SETTLE_MS);
    for (let k = 0; k < events.length; k++) {
      if (gen !== this.gen) return;
      const e = events[k];
      // the cracks and thaws a burst causes play with it, a moment after it starts
      const hits: (CrackEvent | ThawEvent)[] = [];
      while (e.type === 'burst' && k + 1 < events.length && (events[k + 1].type === 'crack' || events[k + 1].type === 'thaw'))
        hits.push(events[++k] as CrackEvent | ThawEvent);
      await Promise.all([
        this.playEvent(e, gen),
        (async () => {
          if (!hits.length) return;
          await this.wait(FEEL.HIT_DELAY_MS);
          if (gen === this.gen) await Promise.all(hits.map((h) => this.playHit(h)));
        })(),
      ]);
      await this.wait(FEEL.EVENT_GAP_MS);
    }
    if (gen !== this.gen) return;
    // the board must now match the rules exactly
    this.syncAll();
    this.busy--;
    if (this.session.status !== 'playing') {
      this.busy++;
      await this.wait(FEEL.END_DELAY_MS);
      this.busy--;
      if (gen === this.gen) this.showEnd();
    }
  }

  /** A ring flashing on a cell (portal ends, a refused pad). */
  private flashCell(i: number, color: number) {
    const p = this.cellXY(i);
    const ring = this.add.graphics().setDepth(944);
    ring.lineStyle(4 * this.L.u, color, 1);
    ring.strokePoints(hexPoints(0, 0, this.size * 0.85), true);
    ring.setPosition(p.x, p.y);
    this.tweens.add({ targets: ring, scaleX: 1.25, scaleY: 1.25, alpha: 0, duration: FEEL.PORTAL_FLASH_MS, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  }

  private async playEvent(e: GameEvent, gen: number) {
    if (e.type === 'pour' && this.session.c.portal[e.to] === e.from) {
      // through a portal: both ends flash
      sfx.portal();
      this.flashCell(e.from, UI.portalLight);
      this.flashCell(e.to, UI.portalLight);
    }
    if (e.type === 'pour') {
      const from = this.display[e.from];
      const to = this.display[e.to];
      const toLen = to.length;
      const fromLen = from.length;
      const hops: Promise<void>[] = [];
      for (let k = 0; k < e.count; k++) {
        hops.push(
          (async () => {
            await this.wait(k * FEEL.HOP_GAP_MS);
            if (gen !== this.gen) return;
            const start = this.topXY(e.from, fromLen - k);
            from.pop();
            this.drawCellStack(e.from);
            const end = this.topXY(e.to, toLen + k + 1);
            const fly = this.add.graphics().setDepth(950);
            drawTile(fly, e.color, 0, 0, this.tileR, undefined, true);
            fly.setPosition(start.x, start.y);
            sfx.hop(k);
            const arc = this.tileR * FEEL.HOP_ARC + Math.abs(end.y - start.y) * 0.3;
            await this.tween({
              targets: { t: 0 },
              t: 1,
              duration: FEEL.HOP_MS,
              ease: 'Sine.easeInOut',
              onUpdate: (tw) => {
                const t = tw.getValue() ?? 0;
                fly.setPosition(start.x + (end.x - start.x) * t, start.y + (end.y - start.y) * t - Math.sin(Math.PI * t) * arc);
              },
            });
            fly.destroy();
            if (gen !== this.gen) return;
            to.push(e.color);
            this.drawCellStack(e.to);
          })(),
        );
      }
      await Promise.all(hops);
      return;
    }
    if (e.type !== 'burst') return;
    // burst
    const st = this.display[e.cell];
    const n = st.length;
    const top = this.topXY(e.cell, n);
    const removed = st.splice(n - e.count, e.count);
    this.drawCellStack(e.cell);
    // the burst run swells and fades where it stood
    const col = this.add.graphics().setDepth(940);
    const base = this.cellXY(e.cell);
    const step = stackStep(n, this.tileR);
    removed.forEach((c, i) => drawTile(col, c, 0, -(n - e.count + i) * step, this.tileR, step / this.tileR + 0.02, i === removed.length - 1));
    col.setPosition(base.x, base.y);
    sfx.burst(e.count);
    haptic.heavy();
    this.particles(top.x, top.y, e.color);
    const label = text(this, top.x, top.y - this.tileR, `+${e.count}`, 22 * this.L.u, TILE_COLORS[e.color].light).setDepth(960);
    this.tweens.add({ targets: label, y: label.y - 40 * this.L.u, alpha: 0, duration: FEEL.BURST_MS * 2.2, ease: 'Cubic.easeOut', onComplete: () => label.destroy() });
    // goal progress counts up with the burst
    this.shownCleared[e.color] += e.count;
    this.drawGoal(this.shownCleared);
    await this.tween({ targets: col, scaleX: 1.35, scaleY: 1.35, alpha: 0, duration: FEEL.BURST_MS, ease: 'Cubic.easeOut' });
    col.destroy();
  }

  /** A crack off a stone, or a layer off a frozen stack: a small effect, a sound, a haptic. */
  private async playHit(e: CrackEvent | ThawEvent) {
    const i = e.cell;
    const p = this.cellXY(i);
    const u = this.L.u;
    if (e.type === 'crack') {
      const top = { x: p.x, y: p.y - this.size * 0.42 };
      if (e.left > 0) {
        this.shownCracks[i] = e.left;
        this.drawCellStack(i);
        sfx.crack(e.left);
        haptic.medium();
        this.chips(top.x, top.y, [UI.crack, UI.crackLight, UI.crackDark], FEEL.CRACK_CHIPS, this.tileR * 1.1, FEEL.CRACK_MS * 1.6);
        // a short shake
        const g = this.views[i];
        await this.tween({ targets: g, x: { from: -3 * u, to: 3 * u }, duration: FEEL.CRACK_MS / 4, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
        g.x = 0;
        return;
      }
      // it breaks: the stone sinks and fades while rubble flies, leaving an empty cell
      const ghost = this.add.graphics().setDepth(this.views[i].depth + 0.0005);
      drawCrackedStone(ghost, 0, 0, this.size * 0.98, 3);
      ghost.setPosition(p.x, p.y);
      this.shownCracks[i] = 0;
      this.drawCellStack(i);
      sfx.shatter();
      haptic.heavy();
      this.chips(top.x, top.y, [UI.crack, UI.crackLight, UI.crackDark, UI.stone], FEEL.BREAK_RUBBLE, this.tileR * 1.8, FEEL.BREAK_MS * 1.5);
      await this.tween({ targets: ghost, y: p.y + this.size * 0.35, scaleX: 0.7, scaleY: 0.55, alpha: 0, duration: FEEL.BREAK_MS, ease: 'Cubic.easeIn' });
      ghost.destroy();
      return;
    }
    if (this.session.c.key[i] >= 0) {
      await this.playLockHit(e);
      return;
    }
    // ice
    const n = this.display[i].length;
    const b = iceBadge(n, this.tileR);
    const at = { x: p.x, y: p.y + b.y + this.tileR * 0.5 };
    const shell = this.add.graphics().setDepth(this.views[i].depth + 0.003);
    drawIce(shell, 0, 0, this.tileR, n, Math.max(1, e.left + 1));
    shell.setPosition(p.x, p.y);
    this.shownIce[i] = e.left;
    this.drawCellStack(i);
    if (e.left > 0) {
      sfx.ice(e.left);
      haptic.light();
      this.chips(at.x, at.y, [UI.ice, UI.iceLight, 0xffffff], FEEL.ICE_SHARDS, this.tileR * 1.2, FEEL.ICE_MS * 1.6);
      await this.tween({ targets: shell, alpha: 0, duration: FEEL.ICE_MS, ease: 'Cubic.easeOut' });
    } else {
      sfx.thaw();
      haptic.medium();
      this.chips(at.x, at.y, [UI.ice, UI.iceLight, 0xffffff], FEEL.ICE_SHARDS * 2, this.tileR * 2, FEEL.THAW_MS * 1.4);
      const label = text(this, p.x, at.y - this.tileR * 0.6, 'free!', 16 * u, UI.iceLight).setDepth(960);
      this.tweens.add({ targets: label, y: label.y - 30 * u, alpha: 0, duration: FEEL.THAW_MS * 2, ease: 'Cubic.easeOut', onComplete: () => label.destroy() });
      await this.tween({ targets: shell, scaleX: 1.3, scaleY: 1.3, alpha: 0, duration: FEEL.THAW_MS, ease: 'Cubic.easeOut' });
    }
    shell.destroy();
  }

  /** A pin out of a lock (it jolts), or the lock springing open (it pops off, links fly). */
  private async playLockHit(e: ThawEvent) {
    const i = e.cell;
    const p = this.cellXY(i);
    const n = this.display[i].length;
    const u = this.L.u;
    const key = this.session.c.key[i];
    const old = this.add.graphics().setDepth(this.views[i].depth + 0.003);
    drawLock(old, 0, 0, this.tileR, n, key);
    old.setPosition(p.x, p.y);
    this.shownIce[i] = e.left;
    this.drawCellStack(i);
    const b = lockBadge(n, this.tileR);
    if (e.left > 0) {
      sfx.pin(e.left);
      haptic.light();
      await this.tween({ targets: old, x: { from: p.x - 3 * u, to: p.x + 3 * u }, alpha: 0, duration: FEEL.PIN_MS, ease: 'Sine.easeInOut' });
    } else {
      sfx.unlock();
      haptic.medium();
      this.chips(p.x, p.y + b.y, [UI.chain, UI.chainDark, TILE_COLORS[key].light], FEEL.UNLOCK_LINKS, this.tileR * 1.6, FEEL.UNLOCK_MS * 1.4);
      const label = text(this, p.x, p.y + b.y - this.tileR, 'open!', 16 * u, TILE_COLORS[key].light).setDepth(960);
      this.tweens.add({ targets: label, y: label.y - 30 * u, alpha: 0, duration: FEEL.UNLOCK_MS * 2, ease: 'Cubic.easeOut', onComplete: () => label.destroy() });
      await this.tween({ targets: old, y: p.y - this.tileR * 0.8, alpha: 0, duration: FEEL.UNLOCK_MS, ease: 'Back.easeIn' });
    }
    old.destroy();
  }

  /** Small hexagonal chips flying out from (x, y) and falling (stone rubble, ice shards). */
  private chips(x: number, y: number, colors: number[], n: number, dist: number, ms: number) {
    for (let k = 0; k < n; k++) {
      const g = this.add.graphics().setDepth(946);
      const r = this.tileR * (0.08 + Math.random() * 0.1);
      g.fillStyle(colors[k % colors.length], 1);
      g.fillPoints(hexPoints(0, 0, r), true);
      g.setPosition(x, y);
      const a = Math.PI * (1.05 + Math.random() * 0.9);
      const d = dist * (0.5 + Math.random() * 0.6);
      this.tweens.add({
        targets: g,
        x: x + Math.cos(a) * d,
        y: { from: y, to: y + Math.sin(a) * d * TILT + dist * 0.7 },
        angle: Phaser.Math.Between(-200, 200),
        alpha: 0,
        duration: ms * (0.8 + Math.random() * 0.4),
        ease: 'Quad.easeIn',
        onComplete: () => g.destroy(),
      });
    }
  }

  /** Cleared counts as of the last burst animated (the HUD lags the rules while events play). */
  private shownCleared: number[] = [];

  private particles(x: number, y: number, color: number) {
    const c = TILE_COLORS[color];
    const u = this.L.u;
    const ring = this.add.graphics().setDepth(945);
    ring.lineStyle(4 * u, c.light, 1);
    ring.strokeEllipse(0, 0, this.tileR * 2, this.tileR * 2 * TILT);
    ring.setPosition(x, y);
    this.tweens.add({ targets: ring, scaleX: 2.4, scaleY: 2.4, alpha: 0, duration: FEEL.BURST_MS, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    for (let i = 0; i < FEEL.BURST_PARTICLES; i++) {
      const g = this.add.graphics().setDepth(946);
      const r = this.tileR * (0.12 + Math.random() * 0.14);
      g.fillStyle(i % 3 ? c.light : c.base, 1);
      g.fillPoints(hexPoints(0, 0, r), true);
      g.setPosition(x, y);
      const a = (i / FEEL.BURST_PARTICLES) * Math.PI * 2 + Math.random() * 0.4;
      const dist = this.tileR * (1.4 + Math.random() * 1.6);
      this.tweens.add({
        targets: g,
        x: x + Math.cos(a) * dist,
        y: y + Math.sin(a) * dist * TILT - this.tileR * 0.6,
        angle: Phaser.Math.Between(-180, 180),
        alpha: 0,
        duration: FEEL.BURST_MS * (1 + Math.random() * 0.6),
        ease: 'Cubic.easeOut',
        onComplete: () => g.destroy(),
      });
    }
  }

  undo() {
    if (this.busy || !this.session.history.length) return;
    if (this.overlay && this.overlay !== 'lose') return;
    this.closeOverlay();
    this.gen++;
    this.session.undo();
    sfx.undo();
    this.selected = -1;
    this.syncAll();
    this.cameras.main.flash(FEEL.UNDO_MS, 40, 46, 90);
  }

  restart() {
    if (this.busy) return;
    this.closeOverlay();
    this.gen++;
    this.session.restart();
    this.selected = -1;
    this.syncAll();
  }

  // ---------------------------------------------------------------- panels

  private goalLine(): string {
    const c = this.session.c;
    const parts: string[] = [];
    if (c.goalTotal) parts.push(`${c.goalTotal} tiles`);
    c.goalColors.forEach((n, col) => n > 0 && parts.push(`${n} ${TILE_COLORS[col].name}`));
    return `Clear ${parts.join(' and ')}`;
  }

  private showIntro() {
    const { L } = this;
    const u = L.u;
    const w = Math.min(L.w - 40 * u, 340 * u);
    // the first level of a set shows its new obstacle in three steps
    const pos = parseId(this.level.id);
    const teaches = pos?.pos === 1 ? SETS[pos.set - 1].introduces : undefined;
    const h = (teaches ? 420 : 300) * u;
    const m = modal(this, L, w, h);
    const p = panelOf(m);
    p.add(text(this, 0, -h / 2 + 40 * u, this.level.name, 24 * u, UI.accent));
    p.add(text(this, 0, -h / 2 + 78 * u, this.goalLine(), 17 * u));
    p.add(text(this, 0, -h / 2 + 104 * u, `in ${this.level.par} placements for 3 stars`, 13 * u, UI.textDim, { bold: false }));
    p.add(text(this, 0, -h / 2 + 128 * u, this.level.tip, 14 * u, UI.text, { bold: false, wrap: w - 40 * u, origin: [0.5, 0] }));
    if (teaches) p.add(this.teachPicture(teaches, w, h / 2 - 140 * u));
    const play = button(this, 0, h / 2 - 42 * u, 150 * u, 52 * u, { icon: 'play', label: 'Play', fill: 0x2f9e6b, fillLight: 0x46c48a }, () =>
      this.closeOverlay(),
    );
    p.add(play);
    this.panelButtons = { play };
    this.overlay = 'intro';
    this.overlayC = m;
  }

  /** The tip card's picture of a set's new obstacle, centred on y (a container for the panel). */
  private teachPicture(kind: NonNullable<(typeof SETS)[number]['introduces']>, w: number, y: number): Phaser.GameObjects.Container {
    const u = this.L.u;
    const box = this.add.container(0, 0);
    const g = this.add.graphics();
    box.add(g);
    const r = 24 * u;
    const xs = [-w * 0.3, 0, w * 0.3];
    const arrow = (x: number) => {
      g.fillStyle(UI.accent, 1);
      g.fillTriangle(x + 7 * u, y - r * 0.3, x - 5 * u, y - r * 0.3 - 7 * u, x - 5 * u, y - r * 0.3 + 7 * u);
    };
    const label = (x: number, yy: number, str: string, color: number) => {
      const t = text(this, x, yy, str, 13 * u, color);
      box.add(t);
      return t;
    };
    let caption = '';
    if (kind === 'cracked' || kind === 'frozen' || kind === 'locked') {
      // three steps: 2 → 1 → open
      for (const [k, x] of xs.entries()) {
        drawCell(g, x, y, r * 1.1);
        if (kind === 'cracked') {
          if (k < 2) drawCrackedStone(g, x, y, r * 1.08, 2 - k);
        } else {
          const st = [1, 1, 0];
          drawStack(g, st, x, y, r);
          if (k < 2 && kind === 'frozen') drawIce(g, x, y, r, st.length, 2 - k);
          if (k < 2 && kind === 'locked') {
            drawLock(g, x, y, r, st.length, 0);
            label(x + r * 1.15, y - r * 0.2, String(2 - k), UI.text);
          }
        }
        if (k < 2) arrow(x + w * 0.15);
      }
      caption =
        kind === 'cracked'
          ? 'each burst beside it: one crack less'
          : kind === 'frozen'
            ? 'each burst beside it: one layer less'
            : 'each burst of the key colour beside it: one pin less';
    } else if (kind === 'fences') {
      // two neighbours with the same top colour, a fence between: no pour
      const s = r * 1.15;
      const dx = (s * Math.sqrt(3)) / 2;
      for (const x of [-dx, dx]) drawCell(g, x, y, s);
      drawStack(g, [1, 0, 0], -dx, y, r);
      drawFence(g, 0, y - s * 0.5 * TILT, 0, y + s * 0.5 * TILT, s * 0.32);
      drawStack(g, [0, 0], dx, y, r);
      label(dx + w * 0.24, y - r * 0.4, '✗', UI.bad);
      caption = 'a fence between them: nothing pours across';
    } else if (kind === 'pads') {
      // an orange pad; an orange-topped stack fits, a sky-blue one doesn't
      for (const x of xs) drawPad(g, x, y, r * 1.1, 0);
      drawStack(g, [1, 0], xs[1], y, r);
      drawStack(g, [0, 1], xs[2], y, r);
      label(xs[1] + r * 1.25, y - r * 0.3, '✓', UI.good).setFontSize(Math.round(20 * u));
      label(xs[2] + r * 1.25, y - r * 0.3, '✗', UI.bad).setFontSize(Math.round(20 * u));
      caption = 'a pad takes only a stack of its top colour';
    } else {
      // two portal ends far apart, both "1": they are neighbours
      for (const x of [xs[0], xs[2]]) drawPortal(g, x, y, r * 1.1);
      drawStack(g, [1, 0, 0], xs[0], y, r);
      drawStack(g, [0], xs[2], y, r);
      // the link: a low arc between the two stacks, and the numbered badges in front
      g.lineStyle(3 * u, UI.portalLight, 0.9);
      g.beginPath();
      for (let k = 0; k <= 20; k++) {
        const t = k / 20;
        const px = xs[0] + r * 1.1 + (xs[2] - xs[0] - r * 2.2) * t;
        const py = y - r * 0.4 - Math.sin(Math.PI * t) * r * 1.2;
        if (k) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.strokePath();
      const badges = this.add.graphics();
      box.add(badges);
      for (const x of [xs[0], xs[2]]) {
        badges.fillStyle(UI.portalDark, 1).fillCircle(x, y + r * 0.62, r * 0.36);
        badges.fillStyle(UI.portalLight, 1).fillCircle(x, y + r * 0.62, r * 0.3);
        label(x, y + r * 0.62, '1', UI.portalDark);
      }
      caption = 'the same number: they are neighbours';
    }
    label(0, y + 40 * u, caption, UI.textDim).setFontStyle('normal').setFontSize(Math.round(12 * u));
    return box;
  }

  closeOverlay() {
    if (this.overlay === 'intro') markTipSeen(this.level.id);
    this.overlayC?.destroy();
    this.overlayC = null;
    this.overlay = null;
    this.panelButtons = {};
  }

  private showEnd() {
    if (this.overlay) return;
    const won = this.session.status === 'won';
    const { L } = this;
    const u = L.u;
    const w = Math.min(L.w - 40 * u, 340 * u);
    const h = 300 * u;
    const m = modal(this, L, w, h);
    const p = panelOf(m);
    const next = LEVELS[LEVELS.indexOf(this.level) + 1];
    const bw = (w - 60 * u) / 3;
    const by = h / 2 - 44 * u;
    if (won) {
      const stars = this.session.stars();
      recordClear(this.level.id, stars, this.session.placements);
      sfx.win();
      haptic.success();
      p.add(text(this, 0, -h / 2 + 40 * u, 'Cleared!', 28 * u, UI.accent));
      for (let i = 0; i < 3; i++) {
        const sg = this.add.graphics();
        drawStar(sg, 0, 0, 26 * u, i < stars);
        sg.setPosition((i - 1) * 64 * u, -h / 2 + 100 * u).setScale(0);
        p.add(sg);
        this.tweens.add({ targets: sg, scale: 1, delay: 250 + i * 220, duration: 260, ease: 'Back.easeOut', onStart: () => i < stars && sfx.star(i) });
      }
      const pl = this.session.placements;
      p.add(text(this, 0, -h / 2 + 150 * u, `${pl} placement${pl === 1 ? '' : 's'} · par ${this.level.par}`, 16 * u));
      if (this.session.usedUndo) p.add(text(this, 0, -h / 2 + 176 * u, 'Undo used: one star off', 12 * u, UI.textDim, { bold: false }));
      else if (pl > this.level.par) p.add(text(this, 0, -h / 2 + 176 * u, `Par is ${this.level.par}: can you beat it?`, 12 * u, UI.textDim, { bold: false }));
      this.panelButtons = {
        levels: button(this, -bw - 10 * u, by, bw, 52 * u, { icon: 'grid' }, () => this.toLevels()),
        retry: button(this, 0, by, bw, 52 * u, { icon: 'restart' }, () => this.restart()),
      };
      if (next)
        this.panelButtons.next = button(this, bw + 10 * u, by, bw, 52 * u, { icon: 'next', fill: 0x2f9e6b, fillLight: 0x46c48a }, () =>
          this.scene.start('play', { id: next.id }),
        );
      else this.panelButtons.next = button(this, bw + 10 * u, by, bw, 52 * u, { icon: 'home' }, () => this.scene.start('menu'));
    } else {
      const stuck = this.session.state.tray.some((t) => t >= 0);
      const full = stuck && !hasEmptyCell(this.session.c, this.session.state);
      sfx.lose();
      haptic.warn();
      // stuck with empty cells left: they are all colour pads that the tray doesn't fit
      p.add(text(this, 0, -h / 2 + 40 * u, !stuck ? 'Out of stacks!' : full ? 'No room left!' : 'Nowhere it fits!', 26 * u, UI.bad));
      const rem = remaining(this.session.c, this.session.state.cleared);
      const short = rem.total || rem.colors.reduce((a, b) => a + b, 0);
      p.add(text(this, 0, -h / 2 + 92 * u, `${short} more tile${short === 1 ? '' : 's'} to clear`, 16 * u));
      p.add(text(this, 0, -h / 2 + 130 * u, 'Undo the last placement, or start again.', 13 * u, UI.textDim, { bold: false, wrap: w - 40 * u }));
      this.panelButtons = {
        levels: button(this, -bw - 10 * u, by, bw, 52 * u, { icon: 'grid' }, () => this.toLevels()),
        undo: button(this, 0, by, bw, 52 * u, { icon: 'undo' }, () => this.undo()),
        retry: button(this, bw + 10 * u, by, bw, 52 * u, { icon: 'restart', fill: 0x2f9e6b, fillLight: 0x46c48a }, () => this.restart()),
      };
    }
    for (const b of Object.values(this.panelButtons)) p.add(b);
    this.overlay = won ? 'win' : 'lose';
    this.overlayC = m;
  }

  // ---------------------------------------------------------------- test/debug hook

  private hook() {
    const css = (x: number, y: number) => [x / this.L.dpr, y / this.L.dpr];
    const rect = (b: Phaser.GameObjects.Container): Rect => {
      const m = b.getWorldTransformMatrix();
      return [m.tx / this.L.dpr, m.ty / this.L.dpr, b.width / this.L.dpr, b.height / this.L.dpr];
    };
    return {
      info: () => ({
        id: this.level.id,
        index: this.number(),
        placements: this.session.placements,
        par: this.level.par,
        status: this.session.status,
        stars: this.session.stars(),
        usedUndo: this.session.usedUndo,
        busy: this.busy > 0 || !!this.drag?.moving,
        overlay: this.overlay,
        selected: this.selected,
        tray: this.session.state.tray.slice(),
        stacks: this.session.state.stacks.map(formatStack),
        cracks: this.session.state.cracks.slice(),
        ice: this.session.state.ice.slice(),
        shownCracks: this.shownCracks.slice(),
        shownIce: this.shownIce.slice(),
        shown: this.display.map(formatStack),
        cleared: this.session.state.cleared.slice(),
        buttons: Object.fromEntries(Object.entries(this.buttons).map(([k, b]) => [k, rect(b)])),
        panel: Object.fromEntries(Object.entries(this.panelButtons).map(([k, b]) => [k, rect(b)])),
      }),
      /** Where to put a finger to pick up tray slot k (CSS px). */
      slotPoint: (k: number) => {
        const sl = this.slots[k];
        return css(sl.x, sl.y - sl.r * 0.3);
      },
      /** Where to lift the finger so a dragged stack lands on cell i (CSS px). */
      dropPoint: (i: number) => {
        const p = this.cellXY(i);
        return css(p.x, p.y + this.tileR * FEEL.DRAG_LIFT);
      },
      /** Where to tap to choose cell i in tap mode (CSS px). */
      cellPoint: (i: number) => {
        const p = this.cellXY(i);
        return css(p.x, p.y);
      },
      closeOverlay: () => this.closeOverlay(),
    };
  }
}
