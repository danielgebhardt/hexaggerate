/**
 * Every animation timing in one place, so the feel can be tuned. Milliseconds unless noted.
 */
export const FEEL = {
  /** A dropped stack glides from the finger (or the tray) onto its cell. */
  PLACE_MS: 110,
  /** Pause after a stack lands before its events start. */
  SETTLE_MS: 70,
  /** In a pour, tiles leave one at a time this far apart... */
  HOP_GAP_MS: 50,
  /** ...and each tile's arc takes this long. */
  HOP_MS: 210,
  /** Arc height of a hop, in tile radii. */
  HOP_ARC: 0.9,
  /** Pause between two events. */
  EVENT_GAP_MS: 60,
  /** A burst: tiles swell and vanish, particles fly. */
  BURST_MS: 380,
  /** Particles per burst. */
  BURST_PARTICLES: 18,
  /** Cracks and thaws start this far into the burst that caused them (they play together). */
  HIT_DELAY_MS: 120,
  /** A crack: the stone shakes and chips fly. */
  CRACK_MS: 220,
  /** Chips per crack. */
  CRACK_CHIPS: 7,
  /** A stone breaking: it sinks and crumbles into rubble. */
  BREAK_MS: 360,
  /** Rubble pieces when a stone breaks. */
  BREAK_RUBBLE: 14,
  /** A layer of ice coming off: the shell flashes and shards fly. */
  ICE_MS: 220,
  /** Shards per layer of ice. */
  ICE_SHARDS: 8,
  /** A thaw: the shell bursts into shards and fades. */
  THAW_MS: 380,
  /** A pin coming out of a lock: the lock jolts. */
  PIN_MS: 200,
  /** A lock springing open: it pops up and fades while the chains fall. */
  UNLOCK_MS: 380,
  /** Chain links flying off an opened lock. */
  UNLOCK_LINKS: 10,
  /** Both ends of a portal flash while tiles pour through it. */
  PORTAL_FLASH_MS: 320,
  /** A stack dropped where it can't go flies back to its tray slot. */
  SNAP_BACK_MS: 180,
  /** Undo: the board fades to the earlier position. */
  UNDO_MS: 140,
  /** Pause after the last event before the win/lose panel. */
  END_DELAY_MS: 450,
  /** A drag starts once the finger moves this far (CSS px); less is a tap. */
  DRAG_START_PX: 8,
  /** While dragging, the stack floats this far above the finger (in tile radii). */
  DRAG_LIFT: 1.4,
};
