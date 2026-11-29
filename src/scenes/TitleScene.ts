import Phaser from 'phaser';
import { hexCorners } from '../core/hex';
import { COLORS, FONT } from '../theme';
import { layout } from '../ui/layout';

export const TITLE = 'Hexaggerate';

export class TitleScene extends Phaser.Scene {
  /** The title text, exposed for the browser check (e2e/webapp.cjs). */
  title?: Phaser.GameObjects.Text;

  constructor() {
    super('Title');
  }

  create() {
    const { W, H, u, safe } = layout(this);
    this.cameras.main.setBackgroundColor(COLORS.bg);

    const cy = safe.top + (H - safe.top - safe.bottom) * 0.42;
    const logo = this.add.graphics({ x: W / 2, y: cy });
    const hex = (r: number, color: number, dy = 0) => {
      logo.fillStyle(color, 1);
      logo.fillPoints(hexCorners(0, dy, r).map((p) => new Phaser.Math.Vector2(p.x, p.y)), true);
    };
    hex(u * 26, 0xb5852a, u * 1.5);
    hex(u * 26, COLORS.amber);
    hex(u * 17, COLORS.bg);
    hex(u * 9.5, COLORS.teal);
    this.tweens.add({ targets: logo, scale: 1.08, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.title = this.add
      .text(W / 2, cy + u * 40, TITLE, { fontFamily: FONT, fontSize: `${Math.round(u * 12)}px`, fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5)
      .setShadow(0, u * 1, '#0d1030', 0, false, true);
  }
}
