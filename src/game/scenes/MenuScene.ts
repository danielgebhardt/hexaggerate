import Phaser from 'phaser';
import { GAME_NAME } from '../../name';
import { LEVELS } from '../../levels';
import { setSound, unlockAudio } from '../audio';
import { drawStack } from '../draw';
import { UI } from '../palette';
import { setHaptics } from '../platform';
import { isUnlocked, persist, save, totalStars } from '../save';
import { type Layout, background, button, layout, text } from '../ui';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('menu');
  }

  create() {
    const start = this.game.registry.get('startLevel') as string | undefined;
    if (start) {
      this.game.registry.remove('startLevel');
      this.scene.start('play', { id: start });
      return;
    }
    this.build();
    const onRelayout = () => this.scene.restart();
    this.game.events.on('relayout', onRelayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', onRelayout));
  }

  private build() {
    const L = layout(this);
    background(this);
    this.floaters(L);
    const u = L.u;
    const cx = L.x + L.w / 2;

    // logo: three stacks, the middle one tallest, bobbing gently
    let y = L.y + Math.max(L.h * 0.16, 90 * u);
    const logo = this.add.graphics();
    const r = 30 * u;
    drawStack(logo, [1, 1, 0, 0], -r * 1.8, r * 0.6, r);
    drawStack(logo, [2, 3, 3, 0, 0, 0, 0], 0, r * 0.2, r);
    drawStack(logo, [0, 6, 1, 1, 1], r * 1.8, r * 0.6, r);
    logo.setPosition(cx, y);
    this.tweens.add({ targets: logo, y: y - 6 * u, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    y += 70 * u;
    const title = text(this, cx, y, GAME_NAME, Math.min(44 * u, (L.w * 0.9) / (GAME_NAME.length * 0.62)), UI.text);
    title.setShadow(0, 3 * u, '#0b0e22', 0, false, true);
    y += 40 * u;
    text(this, cx, y, 'stack · pour · burst', 15 * u, UI.textDim, { bold: false });
    y += 36 * u;
    text(this, cx, y, `★ ${totalStars()} / ${LEVELS.length * 3}`, 18 * u, UI.accent);
    y += 44 * u;

    const bw = Math.min(L.w * 0.7, 300 * u);
    const bh = 64 * u;
    const sv = save();
    // first open level not cleared yet, or the first one short of three stars
    const next = LEVELS.find((l) => !sv.levels[l.id] && isUnlocked(l.id)) ?? LEVELS.find((l) => (sv.levels[l.id]?.stars ?? 0) < 3);
    const started = Object.keys(sv.levels).length > 0;
    button(
      this,
      cx,
      y + bh / 2,
      bw,
      bh,
      { icon: 'play', label: !started ? 'Play' : next ? `Continue · ${LEVELS.indexOf(next) + 1}` : 'All clear!', fill: 0x2f9e6b, fillLight: 0x46c48a, fontSize: 24 * u },
      () => (next ? this.scene.start('play', { id: next.id }) : this.scene.start('levels')),
    );
    y += bh + 18 * u;
    button(this, cx, y + bh * 0.42, bw, bh * 0.84, { icon: 'grid', label: 'Levels', fontSize: 20 * u }, () => this.scene.start('levels'));
    y += bh + 24 * u;

    const tb = 56 * u;
    const snd = button(this, cx - tb * 0.75, y + tb / 2, tb, tb, { icon: sv.sound ? 'sound' : 'mute' }, () => {
      sv.sound = !sv.sound;
      setSound(sv.sound);
      persist();
      snd.redraw({ icon: sv.sound ? 'sound' : 'mute' });
    });
    const hap = button(this, cx + tb * 0.75, y + tb / 2, tb, tb, { icon: sv.haptics ? 'buzz' : 'nobuzz' }, () => {
      sv.haptics = !sv.haptics;
      setHaptics(sv.haptics);
      persist();
      hap.redraw({ icon: sv.haptics ? 'buzz' : 'nobuzz' });
    });

    text(this, cx, L.y + L.h - 14 * u, `${LEVELS.length} levels · v${__APP_VERSION__}`, 12 * u, UI.textDim, { bold: false });
    this.input.once('pointerdown', () => unlockAudio());
  }

  /** Faint stacks drifting in the background. */
  private floaters(L: Layout) {
    for (let i = 0; i < 8; i++) {
      const g = this.add.graphics().setDepth(-5).setAlpha(0.13);
      const n = Phaser.Math.Between(2, 6);
      const st = Array.from({ length: n }, (_, k) => (i + (k > n / 2 ? 1 : 0)) % 4);
      drawStack(g, st, 0, 0, Phaser.Math.Between(16, 26) * L.u);
      const x = Phaser.Math.Between(0, L.W);
      const y = Phaser.Math.Between(0, L.H);
      g.setPosition(x, y);
      this.tweens.add({ targets: g, y: y - L.H * 0.12, duration: Phaser.Math.Between(7000, 12000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
}
