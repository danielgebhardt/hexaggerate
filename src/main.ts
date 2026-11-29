import Phaser from 'phaser';
import { TitleScene } from './scenes/TitleScene';
import { COLORS } from './theme';
import { readSafeInsets } from './ui/layout';

function start() {
  // Render at the device's real pixel density so text and shapes stay crisp,
  // then zoom the canvas back down to CSS size.
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cssW = () => window.innerWidth;
  const cssH = () => window.innerHeight;

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: COLORS.bg,
    scale: {
      mode: Phaser.Scale.NONE,
      width: cssW() * dpr,
      height: cssH() * dpr,
      zoom: 1 / dpr,
    },
    render: { antialias: true },
    scene: [TitleScene],
  });
  game.registry.set('dpr', dpr);
  game.registry.set('safe', readSafeInsets());

  // Rebuild the current screen when the window size changes (rotation, split screen, desktop resize).
  let timer: number | undefined;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      game.registry.set('safe', readSafeInsets());
      game.scale.resize(cssW() * dpr, cssH() * dpr);
      game.scale.setZoom(1 / dpr);
      for (const s of game.scene.getScenes(true)) s.scene.restart(s.sys.settings.data);
    }, 150);
  });

  // Expose for automated browser tests.
  (window as unknown as { __game: Phaser.Game }).__game = game;
}

/**
 * Web app only (Add to Home Screen / Install app): register the offline service worker and ask the
 * browser to keep our storage instead of evicting it. Not in dev (the dev server has no sw.js).
 * When the Android wrapper arrives, skip this in the native app too.
 */
function initWebApp() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
  navigator.storage?.persist?.().catch(() => {});
}

initWebApp();
start();
