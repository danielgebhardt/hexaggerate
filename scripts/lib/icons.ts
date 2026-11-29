/**
 * App icons for the web app, rendered from assets/icon.svg (opaque, artwork inside the maskable
 * safe zone). Nothing is committed: scripts/lib/webapp.ts renders them into every build.
 */
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

export const BG = '#1b1f3b';

const SOURCE = fileURLToPath(new URL('../../assets/icon.svg', import.meta.url));

/** Opaque square icon (no alpha channel, so it also suits iOS). */
export const squareIcon = (size: number): Promise<Buffer> =>
  sharp(SOURCE, { density: 300 }).resize(size, size).flatten({ background: BG }).removeAlpha().png().toBuffer();

/**
 * "Maskable" web icon. The artwork already sits inside the central safe zone, so Android's
 * circle/squircle masks never clip it, and the same source works.
 */
export const maskableIcon = squareIcon;
