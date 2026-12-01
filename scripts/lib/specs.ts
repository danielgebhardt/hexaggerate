/**
 * What every generated slot wants: a family of parameters (what kind of level), a
 * difficulty tier (scripts/lib/evaluate.ts), and the level's name and tip.
 *
 * Within a set, the tiers start gentle and ramp to about basics-05 (tier 5), with breathers.
 * The first level of a set teaches its obstacle on a forgiving board.
 *
 * Tips are written for the family, so they hold whatever seed is chosen. Ids are permanent.
 * A new set (level 75 on) adds its own specs at the end.
 */
import type { Spec } from './build';

export type { Spec };

type Family = Omit<Spec, 'id' | 'name' | 'tip' | 'tier'>;

const R2 = { radius: 2 as const, bursts: [1, 2] as [number, number], slack: [0, 4] as [number, number], par: [4, 22] as [number, number] };
const R3 = { ...R2, radius: 3 as const };

// ---------------------------------------------------------------- set 1: Basics
const duo2: Family = { ...R2, colors: 'OS', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.55 };
const duo3: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.6 };
const towers: Family = { ...R2, colors: 'OSG', style: 'mixed', size: [2, 4], goal: 'total', goalShare: 0.6, start: [3, 5], startSize: [3, 6] };
const colorGoal = (c: string, others: string, clutter?: string): Family => ({
  ...R2,
  colors: c + others,
  bursts: [2, 2],
  style: 'mixed',
  size: [2, 4],
  goal: c,
  goalShare: 1,
  ...(clutter ? { clutter, clutterTiles: [5, 8] as [number, number] } : {}),
});
// one burst's worth per colour: a shorter queue, so even random play finishes in time
const wide: Family = { ...R3, colors: 'OSPY', bursts: [1, 1], slack: [2, 6], style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.5 };
const garden: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.6, pillar: true, blocked: [2, 4], where: 'any' };
const oddOne: Family = { ...R2, colors: 'OSG', style: 'mixed', size: [2, 4], goal: 'total', goalShare: 0.65, clutter: 'P', clutterTiles: [5, 8] };
const four: Family = { ...R2, colors: 'OSGY', style: 'mixed', size: [2, 4], goal: 'total', goalShare: 0.7 };
const tall: Family = { ...R2, colors: 'OSG', style: 'duo', size: [3, 6], goal: 'total', goalShare: 0.6 };
const deep: Family = { ...R2, colors: 'OSP', style: 'mixed', size: [2, 4], goal: 'total', goalShare: 0.65, start: [4, 6], startSize: [4, 6] };
const twoGoal: Family = { ...R2, colors: 'OSPG', bursts: [1, 1], slack: [2, 6], style: 'duo', size: [2, 4], goal: 'OS', goalShare: 1 };
const crossroads: Family = { ...R3, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.5, blocked: [6, 8], where: 'inner' };
const junk: Family = { ...R2, colors: 'OSP', style: 'mixed', size: [2, 4], goal: 'total', goalShare: 0.65, clutter: 'GB', clutterTiles: [5, 8] };
const squeeze: Family = { ...R3, colors: 'OSP', style: 'mixed', size: [2, 4], goal: 'total', goalShare: 0.65, pillar: true, blocked: [16, 18], where: 'rim', clutter: 'GB', clutterTiles: [5, 8] };
const rainbow: Family = { ...R2, colors: 'OSGYP', bursts: [1, 1], slack: [0, 5], style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.5 };
const gridlock: Family = { ...R2, colors: 'OSP', style: 'mixed', size: [2, 4], goal: 'total', goalShare: 0.65, blocked: [2, 4], where: 'any', clutter: 'GY', clutterTiles: [5, 8] };
const roots: Family = { ...colorGoal('O', 'SP'), start: [3, 5], startSize: [4, 6] };
const exam: Family = { ...squeeze, goalShare: 0.7, start: [2, 3], startSize: [3, 5] };
// like basics-05: more junk, a bigger goal
const squeezeHard: Family = { ...squeeze, clutter: 'GBY', clutterTiles: [7, 9], goalShare: 0.7 };

// ---------------------------------------------------------------- set 2: Cracked Stone
const crack = (n: [number, number], cracks: [number, number] = [1, 1]) => ({ cracked: { n, cracks, where: 'rim' as const, arcs: true } });
/** One cracked wall along the rim (one obstacle holding the spare room), for levels that mix obstacles. */
const wall = (n: [number, number], cracks: [number, number] = [1, 1]) => ({ cracked: { n, cracks, where: 'rim' as const, arcs: true, single: true } });
// a small middle in a whole ring of cracked stone: even an easy level needs the room
const crackEasy: Family = { ...R2, colors: 'OSPG', style: 'mono', size: [2, 4], goal: 'total', goalShare: 0.4, ...crack([12, 12]) };
const crackDuo: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.7, ...crack([8, 10]) };
const crackWall: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.6, clutter: 'GB', clutterTiles: [5, 8], ...crack([10, 12]) };
const crackCore = (cracks: [number, number]): Family => ({
  ...R3,
  colors: 'OSP',
  style: 'duo',
  size: [2, 4],
  goal: 'total',
  goalShare: 0.6,
  blocked: [18, 18],
  where: 'rim',
  clutter: 'GB',
  clutterTiles: [5, 8],
  cracked: { n: [10, 12], cracks, where: 'ring2', arcs: true },
});
// a cracked wall through the middle ring, plain stone on the rim
const crackLine: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.65, blocked: [4, 6], where: 'rim', clutter: 'G', clutterTiles: [5, 8], cracked: { n: [3, 4], cracks: [1, 2], where: 'ring1', arcs: true, single: true } };
const crackGoal = (c: string, others: string, cracks: [number, number]): Family => ({ ...colorGoal(c, others), ...crack([8, 12], cracks) });
const crackTowers: Family = { ...towers, colors: 'OSP', clutter: 'G', clutterTiles: [5, 8], ...crack([8, 12], [1, 2]) };
const crackJunk = (cracks: [number, number]): Family => ({ ...junk, goalShare: 0.7, ...crack([8, 12], cracks) });

// ---------------------------------------------------------------- set 3: Deep Freeze
const ice = (n: [number, number], ice: [number, number] = [1, 1], size: [number, number] = [3, 5]) => ({ frozen: { n, ice, size } });
const iceEasy: Family = { ...R2, colors: 'OS', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.55, ...ice([2, 2]) };
const iceDuo: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.6, blocked: [2, 4], where: 'rim', ...ice([2, 4], [1, 2]) };
// share 0.5: 10 of about 20 goal tiles (gentler); share 0.67 with 3 bursts' worth: 20 of about 30
const iceGoal = (c: string, others: string, thick: [number, number], hard = false): Family => ({
  ...colorGoal(c, others, 'P'),
  ...(hard ? { bursts: [3, 3] as [number, number], goalShare: 0.67 } : { goalShare: 0.5 }),
  ...ice([2, 3], thick),
});
const iceWide: Family = { ...wide, colors: 'OSP', goalShare: 0.5, blocked: [4, 6], where: 'rim', ...ice([3, 5], [1, 2]) };
const iceTowers: Family = { ...towers, colors: 'OSP', start: [2, 3], ...ice([2, 3], [1, 2]) };
const iceJunk: Family = { ...junk, colors: 'OSP', clutter: 'G', ...ice([2, 3], [1, 2]) };
const iceCrack = (thick: [number, number]): Family => ({
  ...R2,
  colors: 'OSP',
  style: 'duo',
  size: [2, 4],
  goal: 'total',
  goalShare: 0.6,
  clutter: 'G',
  clutterTiles: [5, 8],
  ...ice([2, 3], thick),
  ...wall([6, 8], [1, 2]),
});
// frozen stacks in the middle of a whole ring of cracked stone (radius 2)
const iceCore: Family = { ...crackEasy, goalShare: 0.5, ...ice([2, 2], [1, 2]) };

// ---------------------------------------------------------------- set 4: Fence Lines
// Fences take merges away, so the solver works harder (par drifts above its bound): these
// slots get a bigger budget. Small rooms keep the search small and make each fence count.
const fences = (n: [number, number], len: [number, number], ring?: number) => ({ fences: { n, len, ...(ring ? { ring } : {}) } });
// on radius 2, ring 1 has six cells: two mirrored arcs of 3 would close it (a moat), so arcs here are shorter
const fenceEasy: Family = { ...R2, colors: 'OSP', style: 'mono', size: [2, 4], goal: 'total', goalShare: 0.5, ...fences([2, 2], [2, 2]), budget: 600_000 };
const fenceRoom: Family = {
  ...R2,
  colors: 'OSP',
  style: 'duo',
  size: [2, 4],
  goal: 'total',
  goalShare: 0.6,
  blocked: [4, 6],
  where: 'rim',
  clutter: 'G',
  clutterTiles: [5, 8],
  ...fences([1, 2], [2, 3]),
  budget: 600_000,
};
// a fence all round the middle seven cells
const fenceMoat: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.6, ...fences([1, 1], [6, 6], 1), budget: 600_000 };
// colour goals: 20 of about 30 goal-colour tiles
const goal20 = { bursts: [3, 3] as [number, number], goalShare: 0.67 };
const fenceGoal = (c: string, others: string): Family => ({ ...colorGoal(c, others, 'P'), ...goal20, ...fences([2, 2], [1, 2]), budget: 600_000 });
const fenceCrack = (cracks: [number, number]): Family => ({ ...crackWall, clutter: 'G', ...wall([6, 8], cracks), ...fences([1, 2], [2, 3]), budget: 600_000 });
const fenceIce = (thick: [number, number]): Family => ({ ...iceDuo, ...ice([2, 3], thick), ...fences([1, 2], [2, 3]), budget: 600_000 });
const fenceTowers: Family = { ...towers, colors: 'OSP', start: [2, 3], ...fences([1, 2], [2, 3]), budget: 600_000 };

// ---------------------------------------------------------------- set 5: Colour Pads
const pads = (n: [number, number], goalColor = false) => ({ pads: { n, goalColor } });
const padEasy: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.55, blocked: [4, 6], where: 'rim', ...pads([2, 3]) };
// pads in the middle of a ring of cracked stone: every cell counts
const padRoom: Family = { ...crackEasy, goalShare: 0.5, ...pads([2, 3]) };
const padTight: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.6, blocked: [6, 8], where: 'rim', clutter: 'G', clutterTiles: [5, 8], ...pads([3, 5]) };
const padGoal = (c: string, others: string): Family => ({ ...colorGoal(c, others, 'P'), ...goal20, blocked: [4, 6], where: 'rim', ...pads([2, 4], true) });
const padFence: Family = { ...padEasy, goalShare: 0.6, ...fences([1, 2], [2, 3]), budget: 600_000 };
const padIce = (thick: [number, number]): Family => ({ ...padEasy, goalShare: 0.6, ...ice([2, 2], thick) });
const padTowers: Family = { ...towers, colors: 'OSP', start: [2, 3], blocked: [4, 6], where: 'rim', ...pads([2, 4]) };

// ---------------------------------------------------------------- set 6: Padlocks
const lock = (n: [number, number], pins: [number, number] = [1, 1], size: [number, number] = [3, 5]) => ({ locked: { n, pins, size } });
const lockEasy: Family = { ...R2, colors: 'OS', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.55, ...lock([2, 2]) };
// bigger locked stacks: their tiles are needed, so the solution opens them
const lockMid: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.6, ...lock([2, 3], [1, 2], [4, 6]) };
const lockTight: Family = { ...lockMid, blocked: [2, 4], where: 'rim', clutter: 'G', clutterTiles: [5, 8] };
const lockGoal = (c: string, others: string): Family => ({ ...colorGoal(c, others, 'P'), ...goal20, ...lock([2, 3], [1, 2]) });
// a colour goal whose colour is partly locked away: the solution has to open the lock
const lockColor: Family = { ...R2, colors: 'OS', style: 'duo', size: [2, 4], goal: 'O', bursts: [2, 2], slack: [2, 4], goalShare: 1, ...lock([1, 1], [1, 1], [4, 5]) };
const lockCrack: Family = { ...lockMid, ...wall([6, 8], [1, 2]) };
const lockFence: Family = { ...lockMid, ...fences([1, 2], [2, 3]), budget: 600_000 };
const lockPad: Family = { ...lockMid, blocked: [2, 4], where: 'rim', ...pads([2, 3]) };
const lockIce: Family = { ...lockMid, ...ice([1, 2], [1, 2]) };

// ---------------------------------------------------------------- set 7: Portals
const portals = (n: [number, number]) => ({ portals: { n } });
const portalEasy: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.6, blocked: [4, 6], where: 'rim', ...portals([1, 2]) };
// a fence all round the middle; the portals link opposite rim cells
const portalMoat: Family = { ...fenceMoat, ...portals([1, 2]) };
const portalLock: Family = { ...portalEasy, ...lock([2, 2], [1, 2]) };
const portalIce: Family = { ...portalEasy, ...ice([2, 2], [1, 2]) };
const portalCrack: Family = { ...portalEasy, blocked: undefined, ...crack([8, 10], [1, 2]) };
// portals add neighbours, so levels get easier: the harder ones need a tight board and junk
const portalTight: Family = { ...R2, colors: 'OSP', style: 'duo', size: [2, 4], goal: 'total', goalShare: 0.65, blocked: [6, 8], where: 'rim', clutter: 'GB', clutterTiles: [5, 8], ...portals([1, 2]) };

const spec = (id: string, tier: number, f: Family, name: string, tip: string): Spec => ({ id, tier, name, tip, ...f });

export const SPECS: Spec[] = [
  // set 1, levels 6–24 (basics-01 … 05 are hand-made)
  spec('basics-06', 1, duo2, 'Two Tone', 'Every stack has two colours. When its top pours away, the colour below joins in.'),
  spec('basics-07', 2, duo3, 'Three Ways', 'Three colours, two to a stack. Keep a free cell next to each colour.'),
  spec('basics-08', 2, towers, 'Ruins', 'Old towers hide colours inside. Pour their tops away to reach them.'),
  spec('basics-09', 3, colorGoal('G', 'OS'), 'Green Light', 'Only green counts. The other colours just take up room.'),
  spec('basics-10', 2, wide, 'Wide Open', 'A big board and four colours: plenty of room, if you keep the colours apart.'),
  spec('basics-11', 3, garden, 'Stone Garden', 'Stone splits the board. Count the free cells around each colour before you drop.'),
  spec('basics-12', 3, oddOne, 'Odd One Out', 'Purple can never make ten. Park it where it won’t block a merge.'),
  spec('basics-13', 4, four, 'Four Seasons', 'Four colours. Watch the next tray and keep a place for what’s coming.'),
  spec('basics-14', 2, tall, 'Tall Order', 'Tall stacks bring a lot at once. Drop them beside their own colour.'),
  spec('basics-15', 3, deep, 'Hidden Depths', 'The towers hold most of the tiles. Dig down in the right order.'),
  spec('basics-16', 4, twoGoal, 'Double Duty', 'Orange and sky blue both count; purple and green are in the way.'),
  spec('basics-17', 3, crossroads, 'Crossroads', 'Stone in the middle of a big board. Stacks meet around it.'),
  spec('basics-18', 4, junk, 'Junk Drawer', 'Green and blue can never make ten. Keep the junk in one corner, away from your merges.'),
  spec('basics-19', 5, squeezeHard, 'Pressure Point', 'Little room and a lot of junk. Every placement has to count.'),
  spec('basics-20', 3, rainbow, 'Rainbow', 'Five colours! Merge what you can, and keep a free cell beside each one.'),
  spec('basics-21', 4, colorGoal('B', 'OS', 'G'), 'Blue Moon', 'Only blue counts, and green can never make ten. Bring the blue together.'),
  spec('basics-22', 5, gridlock, 'Gridlock', 'Stone, junk and three colours on a small board. Plan where everything goes.'),
  spec('basics-23', 4, roots, 'Deep Roots', 'Only orange counts, and much of it is buried in the towers.'),
  spec('basics-24', 5, exam, 'Final Exam', 'Towers, junk and very little room: everything you have learned so far.'),

  // set 2: Cracked Stone (levels 25–49)
  spec('crack-01', 0, { ...crackEasy, teach: true }, 'First Crack', 'Cracked stone breaks when a stack beside it bursts. Broken stone is room to build on.'),
  spec('crack-02', 1, { ...crackEasy, goalShare: 0.5 }, 'Breakthrough', 'Burst right beside the stone to break it. The room you win back is yours.'),
  spec('crack-03', 1, { ...crackEasy, goalShare: 0.5, ...crack([12, 12], [1, 2]) }, 'Double Crack', 'Some stone has two cracks: it takes two bursts beside it to break.'),
  spec('crack-04', 2, crackDuo, 'Quarry', 'Three colours and a wall of cracked stone. Break it before you run out of room.'),
  spec('crack-05', 2, { ...crackDuo, clutter: 'G', clutterTiles: [5, 8], ...crack([8, 10], [1, 2]) }, 'Chisel', 'Count the cracks: each burst beside a stone takes one away.'),
  spec('crack-06', 1, { ...crackCore([1, 1]), colors: 'OSPG', style: 'mono', clutter: undefined, goalShare: 0.5 }, 'Easy Does It', 'A breather: stone that breaks with one burst, and room to spare once it does.'),
  spec('crack-07', 2, { ...crackDuo, clutter: 'G', clutterTiles: [5, 8] }, 'Rubble', 'Green can never make ten. Break stone to make room for it.'),
  spec('crack-08', 3, crackWall, 'Stonewalled', 'The board is mostly stone. Burst along the wall to open it up.'),
  spec('crack-09', 3, crackCore([1, 1]), 'Inner Sanctum', 'A small room inside a ring of cracked stone. Break out before it fills.'),
  spec('crack-10', 3, { ...crackDuo, clutter: 'GB', clutterTiles: [5, 8], ...crack([8, 10], [2, 2]) }, 'Hard Rock', 'Every stone here has two cracks. Burst twice beside it to break through.'),
  spec('crack-11', 3, crackTowers, 'Ruined Wall', 'Old towers stand beside the cracked stone. Burst them to break it.'),
  spec('crack-12', 3, crackGoal('Y', 'OS', [1, 2]), 'Gold Mine', 'Only yellow counts. Break the stone for room to gather it.'),
  spec('crack-13', 4, crackJunk([1, 2]), 'Scrap Heap', 'Green and blue are junk. Break stone early so the junk has somewhere to go.'),
  spec('crack-14', 2, { ...crackEasy, style: 'duo', goalShare: 0.45 }, 'Pebbles', 'A breather: stone that breaks easily. Use the room well.'),
  spec('crack-15', 3, crackLine, 'Fault Line', 'A crack runs through the middle of the board. Burst along it to open it up.'),
  spec('crack-16', 4, crackCore([1, 2]), 'Keep', 'A small room in thick walls. Every burst should break something.'),
  spec('crack-17', 4, { ...crackWall, ...crack([10, 12], [1, 2]) }, 'Bedrock', 'Two cracks on some of the wall. Burst where it breaks the most stone.'),
  spec('crack-18', 3, { ...crackGoal('S', 'OP', [1, 1]), clutter: 'G', clutterTiles: [5, 8] }, 'Sky Light', 'Only sky blue counts; green is junk. Break stone to keep room for both.'),
  spec('crack-19', 3, { ...crackTowers, clutter: 'GB', goalShare: 0.7, ...wall([8, 10], [2, 3]) }, 'Siege', 'Thick stone and old towers. Burst the towers where they crack the most.'),
  spec('crack-20', 5, { ...crackWall, ...crack([10, 12], [1, 3]) }, 'Avalanche', 'Stone with up to three cracks, and junk everywhere. Plan every burst.'),
  spec('crack-21', 3, { ...crackDuo, colors: 'OSGY', ...crack([8, 10], [1, 2]) }, 'Mosaic', 'Four colours and a wall of stone. Break it to give each colour room.'),
  spec('crack-22', 4, { ...crackJunk([2, 3]), ...wall([8, 10], [2, 3]) }, 'Landslide', 'Junk, and stone that takes two or three bursts. Room is precious.'),
  spec('crack-23', 5, crackCore([1, 3]), 'Dungeon', 'A tiny room, thick walls. Break out one burst at a time.'),
  spec('crack-24', 4, { ...crackGoal('V', 'OS', [1, 3]), clutter: 'P', clutterTiles: [5, 8] }, 'Ember', 'Only vermillion counts. Break stone to make room, and park purple out of the way.'),
  spec('crack-25', 5, { ...crackWall, colors: 'OSPY', bursts: [1, 1], slack: [2, 6], goalShare: 0.65, ...crack([10, 12], [1, 3]) }, 'Stonebreaker', 'Stone up to three cracks thick, junk and four colours: all you have learned about stone.'),

  // set 3: Deep Freeze (levels 50–74)
  spec('ice-01', 0, { ...iceEasy, teach: true }, 'Thin Ice', 'Frozen stacks can’t pour or be poured on. A burst beside one breaks the ice and sets it free.'),
  spec('ice-02', 1, iceEasy, 'Meltwater', 'A thawed stack joins in at once: it pulls its matching neighbours.'),
  spec('ice-03', 1, { ...iceEasy, ...ice([2, 3], [1, 2]) }, 'Thick Ice', 'Thicker ice needs more bursts. Each burst beside it takes one layer off.'),
  spec('ice-04', 2, iceDuo, 'Cold Snap', 'Three colours and frozen stacks. Burst beside the ice to get its tiles back.'),
  spec('ice-05', 2, { ...iceDuo, ...ice([3, 4], [1, 2]) }, 'Frost', 'More ice. Thaw the stacks you need first.'),
  spec('ice-06', 1, { ...iceEasy, colors: 'OY' }, 'Slush', 'A breather: thin ice and two colours.'),
  spec('ice-07', 2, iceWide, 'Ice Field', 'A big board dotted with frozen stacks. Thaw the ones next to your merges.'),
  spec('ice-08', 3, { ...iceGoal('Y', 'OS', [1, 1]), goalShare: 1, slack: [4, 8] }, 'Frozen Gold', 'Only yellow counts, and some of it is frozen. Burst beside it to set it free.'),
  spec('ice-09', 3, iceTowers, 'Glacier', 'Old towers and frozen stacks. Uncover colours near the ice.'),
  spec('ice-10', 2, { ...iceDuo, ...ice([2, 3], [2, 2]) }, 'Deep Frost', 'Every frozen stack has two layers. Two bursts beside it, then it joins in.'),
  spec('ice-11', 3, iceJunk, 'Permafrost', 'Green is junk and some stacks are frozen. Thaw them before the board fills.'),
  spec('ice-12', 3, iceGoal('S', 'OY', [1, 2]), 'Icicle', 'Only sky blue counts, purple is junk, and the frozen stacks hold some sky blue.'),
  spec('ice-13', 4, { ...iceCrack([1, 1]), budget: 600_000 }, 'Cold Stone', 'Cracked stone and frozen stacks together. One burst can break both.'),
  spec('ice-14', 2, { ...iceEasy, colors: 'OSP', ...ice([2, 3]) }, 'Snowmelt', 'A breather: thin ice everywhere. Thaw it as you go.'),
  spec('ice-15', 3, { ...iceWide, ...ice([3, 5], [1, 2]) }, 'Tundra', 'A wide board, and ice up to two layers thick. Plan which stacks to thaw.'),
  spec('ice-16', 4, { ...iceGoal('G', 'OS', [1, 2]), goalShare: 1, slack: [2, 5] }, 'Evergreen', 'Only green counts, purple is junk, and some green is frozen.'),
  spec('ice-17', 4, iceCore, 'Ice Palace', 'Frozen stacks in a small room walled by cracked stone. Break out and thaw.'),
  spec('ice-18', 3, { ...iceJunk, ...ice([2, 3], [2, 3]) }, 'Hailstorm', 'Thick ice and junk. Keep the junk away from the frozen stacks.'),
  spec('ice-19', 4, { ...crackEasy, colors: 'OSP', style: 'duo', goalShare: 0.5, ...crack([12, 12], [2, 2]), ...ice([2, 2], [1, 2]) }, 'Frostbite', 'Stone with two cracks, ice up to two layers. Every burst should hit both.'),
  spec('ice-20', 5, { ...iceGoal('Y', 'OS', [2, 3], true), ...wall([6, 8], [1, 1]) }, 'Polar Night', 'Only yellow counts. Thaw it and break stone for room.'),
  spec('ice-21', 3, { ...iceTowers, ...wall([6, 8], [1, 1]) }, 'Thaw', 'Towers, ice and thin stone. Break and thaw what you need.'),
  spec('ice-22', 4, { ...iceJunk, ...wall([8, 10], [1, 2]) }, 'Whiteout', 'Junk, ice and stone. The room you win back decides it.'),
  spec('ice-23', 5, { ...iceCrack([2, 3]), clutter: 'GB', goalShare: 0.5 }, 'Blizzard', 'Thick ice, cracked stone and junk. Plan every burst.'),
  spec('ice-24', 4, { ...iceCore, goalShare: 0.6, ...ice([2, 3], [1, 2]) }, 'Frozen Keep', 'Frozen stacks in a stone room. Break the walls and thaw the stacks.'),
  spec('ice-25', 5, { ...iceGoal('B', 'OS', [1, 3], true), ...wall([8, 10], [1, 2]) }, 'Ice Age', 'Only blue counts. Stone, ice and junk: everything at once.'),
  // set 4: Fence Lines (levels 75–99)
  spec('fence-01', 0, { ...fenceEasy, goalShare: 0.4, ...fences([1, 1], [3, 3]) }, 'Fenced Off', 'Nothing crosses a fence: stacks on either side never pour into each other.'),
  spec('fence-02', 1, { ...fenceEasy, goalShare: 0.55 }, 'Picket', 'Look for the fences before you drop: a match across one is no help.'),
  spec('fence-03', 1, { ...fenceEasy, ...fences([1, 1], [4, 4]) }, 'Long Fence', 'A long fence curls round the middle. Keep each colour on one side of it.'),
  spec('fence-04', 2, fenceRoom, 'Paddock', 'Fences and stone make small paddocks. Fill each with as few colours as you can.'),
  spec('fence-05', 2, { ...fenceRoom, colors: 'OSY' }, 'Hedgerow', 'A fence stops pours, not placements: you can build on either side.'),
  spec('fence-06', 1, { ...fenceEasy, colors: 'OSPY' }, 'Stile', 'A breather: a few fences and plenty of room.'),
  spec('fence-07', 3, fenceMoat, 'Moat', 'A fence rings the middle. Stacks inside and outside never meet.'),
  spec('fence-08', 3, { ...fenceRoom, clutter: 'GB' }, 'Corral', 'Fences and junk. Pen the junk where it blocks nothing.'),
  spec('fence-09', 3, fenceTowers, 'Old Walls', 'Old towers behind fences. Reach them from the open side.'),
  spec('fence-10', 2, { ...fenceMoat, colors: 'OSG', goalShare: 0.5 }, 'Ring Road', 'The middle is fenced in. Decide which colours live inside.'),
  spec('fence-11', 3, fenceGoal('Y', 'OS'), 'Fenced Gold', 'Only yellow counts. Fences keep it apart: find the side where it can meet.'),
  spec('fence-12', 3, fenceCrack([1, 1]), 'Dry Stone', 'Cracked stone and fences: a burst never reaches across a fence.'),
  spec('fence-13', 4, { ...fenceRoom, clutter: 'GB', goalShare: 0.65 }, 'Labyrinth', 'Fences everywhere. Plan which way each colour can flow.'),
  spec('fence-14', 2, { ...fenceRoom, colors: 'OSY', clutter: undefined, goalShare: 0.55, ...fences([3, 3], [2, 3]) }, 'Patchwork', 'Small fences all over the board.'),
  spec('fence-15', 3, fenceIce([1, 1]), 'Frost Fence', 'A frozen stack thaws only from its own side of a fence.'),
  spec('fence-16', 4, { ...fenceMoat, clutter: 'G', clutterTiles: [5, 8] }, 'Castle', 'A fenced middle and junk to place. Don’t let the junk fill both sides.'),
  spec('fence-17', 4, { ...fenceRoom, colors: 'OSPY', clutter: undefined, goalShare: 0.7 }, 'Allotments', 'Four colours, small plots. One colour to a plot if you can.'),
  spec('fence-18', 3, fenceGoal('S', 'OY'), 'Sky Garden', 'Only sky blue counts. Fences decide where it can gather.'),
  spec('fence-19', 4, { ...fenceCrack([1, 2]), clutter: 'GB' }, 'Rampart', 'Thicker stone behind fences. Burst on the stone’s own side.'),
  spec('fence-20', 5, { ...fenceRoom, clutter: 'GB', goalShare: 0.7 }, 'Hemmed In', 'Tight paddocks and junk. Every placement has to count.'),
  spec('fence-21', 3, { ...fenceTowers, ...fences([2, 2], [2, 2]) }, 'Fortress', 'Towers and long fences. Open the towers from the right side.'),
  spec('fence-22', 4, fenceIce([1, 2]), 'Frozen Fields', 'Fences and thicker ice. Thaw each stack from its own side.'),
  spec('fence-23', 5, { ...fenceCrack([1, 2]), clutter: 'GB' }, 'Barricade', 'Stone, fences and junk. Room is precious on both sides.'),
  spec('fence-24', 4, { ...fenceGoal('V', 'OS'), blocked: [4, 6], where: 'rim' }, 'Pasture', 'Only vermillion counts. Herd it to one side of the fences.'),
  spec('fence-25', 5, { ...fenceRoom, clutter: 'GB', goalShare: 0.7, ...fences([2, 2], [3, 3]) }, 'Boundary', 'Long fences, stone and junk: all you have learned about fences.'),

  // set 5: Colour Pads (levels 100–124)
  spec('pad-01', 0, { ...padEasy, teach: true }, 'Colour Pad', 'A colour pad only takes a stack whose top colour matches it.'),
  spec('pad-02', 1, { ...padEasy, goalShare: 0.6 }, 'Matchmaker', 'Each pad waits for its own colour. Keep a matching stack for it.'),
  spec('pad-03', 1, { ...padEasy, goalShare: 0.6, ...pads([3, 4]) }, 'Stepping Stones', 'More pads. Fill them with their colours and the rest of the board stays free.'),
  spec('pad-04', 2, padRoom, 'Garden Pads', 'Pads in a small room ringed by cracked stone. Every cell counts.'),
  spec('pad-05', 2, { ...padEasy, colors: 'OSG', goalShare: 0.6 }, 'Tiles', 'A pad stays a pad: when its stack pours away, it waits for its colour again.'),
  spec('pad-06', 1, { ...padEasy, goalShare: 0.55, colors: 'OSY' }, 'Easy Pads', 'A breather: a few pads and room to spare.'),
  spec('pad-07', 2, { ...padRoom, ...pads([2, 3], false) }, 'Lily Pads', 'Pads in a ring of stone. Break the stone for room, use the pads for merges.'),
  spec('pad-08', 3, padTight, 'Reserved', 'Little room, and much of it reserved for one colour each.'),
  spec('pad-09', 3, padGoal('Y', 'OS'), 'Golden Pads', 'Only yellow counts, and the pads want yellow. Put it where it can merge.'),
  spec('pad-10', 2, padFence, 'Fenced Pads', 'Pads and fences. A pad behind a fence only merges on its own side.'),
  spec('pad-11', 3, padTowers, 'Plinths', 'Old towers and pads. Uncover a pad’s colour where it can pour.'),
  spec('pad-12', 3, padIce([1, 1]), 'Cold Pads', 'Frozen stacks and pads. Thaw what you need, fill the pads with their colours.'),
  spec('pad-13', 4, { ...padTight, clutter: 'GB' }, 'Parking', 'Junk can never go on a pad. Keep free cells for it.'),
  spec('pad-14', 2, { ...padRoom, goalShare: 0.55 }, 'Welcome Mat', 'A breather: pads in a small room, and a small goal.'),
  spec('pad-15', 3, padGoal('S', 'OY'), 'Sky Pads', 'Only sky blue counts, and the pads take sky blue. Use them well.'),
  spec('pad-16', 4, { ...padFence, clutter: 'G', clutterTiles: [5, 8] }, 'Checkpoint', 'Pads, fences and junk. Plan where the junk can go.'),
  spec('pad-17', 4, { ...padTight, colors: 'OSPY', clutter: undefined }, 'Mosaic Floor', 'Four colours and many pads. Match them up.'),
  spec('pad-18', 3, padIce([1, 2]), 'Ice Rink', 'Pads, and ice up to two layers. Thaw what the pads need.'),
  spec('pad-19', 4, { ...padRoom, goalShare: 0.65, ...crack([12, 12], [1, 2]) }, 'Quarry Pads', 'Pads inside thicker stone. Break out early.'),
  spec('pad-20', 5, { ...padTight, goalShare: 0.7 }, 'Full House', 'Tiny room, many pads, a big goal. Every cell counts.'),
  spec('pad-21', 3, { ...padTowers, ...pads([3, 4]) }, 'Pedestals', 'Towers and many pads. Dig to the colours the pads need.'),
  spec('pad-22', 4, { ...padGoal('G', 'OS'), blocked: [6, 8], clutter: 'PB' }, 'Green Room', 'Only green counts; the junk never fits a pad.'),
  spec('pad-23', 5, { ...padTight, goalShare: 0.7, ...fences([1, 2], [2, 3]), budget: 600_000 }, 'Crowded', 'Pads, fences, stone and junk. Make every cell count.'),
  spec('pad-24', 4, { ...padIce([1, 2]), ...wall([6, 8], [1, 1]), blocked: undefined }, 'Slippery', 'Ice, stone and pads. One burst can do a lot.'),
  spec('pad-25', 5, { ...padTight, ...ice([1, 2], [1, 2]), clutter: 'GB' }, 'Grand Central', 'Pads, ice and junk: all you have learned about pads.'),

  // set 6: Padlocks (levels 125–149)
  spec('lock-01', 0, { ...R2, colors: 'OSP', style: 'mono', size: [2, 4], goal: 'total', goalShare: 0.5, ...lock([1, 2], [1, 1], [4, 6]), teach: true }, 'Padlocked', 'A locked stack opens only when its key colour bursts beside it.'),
  spec('lock-02', 1, lockEasy, 'Key Ring', 'Look at each lock’s colour. Burst that colour beside it.'),
  spec('lock-03', 1, { ...lockEasy, ...lock([2, 3], [1, 2]) }, 'Double Lock', 'Some locks have two pins: two bursts of the key colour.'),
  spec('lock-04', 2, lockMid, 'Strongbox', 'Three colours and locks. Burst the right colour in the right place.'),
  spec('lock-05', 2, { ...lockMid, colors: 'OSG' }, 'Combination', 'A burst of another colour does nothing to a lock. Plan for the key.'),
  spec('lock-06', 1, { ...lockEasy, goalShare: 0.5 }, 'Spare Key', 'A breather: single pins and room to spare.'),
  spec('lock-07', 2, lockTight, 'Vault', 'Stone, junk and locks. Open the locks before the room runs out.'),
  spec('lock-08', 3, lockGoal('Y', 'OS'), 'Treasure', 'Only yellow counts, and some of it is locked away.'),
  spec('lock-09', 3, lockCrack, 'Lock and Stone', 'Locks and cracked stone. One burst can do both.'),
  spec('lock-10', 3, { ...lockColor, ...lock([1, 2], [2, 2], [4, 5]) }, 'Deadbolt', 'Only orange counts. Every lock has two pins: two bursts of its key colour beside it.'),
  spec('lock-11', 3, lockFence, 'Locked Yard', 'Locks behind fences: the key must burst on the lock’s own side.'),
  spec('lock-12', 3, lockPad, 'Keyhole', 'Locks and pads. The pads decide where each key colour can land.'),
  spec('lock-13', 4, { ...lockTight, clutter: 'GB' }, 'Safe Room', 'Junk, stone and locks. Room is short; keys are shorter.'),
  spec('lock-14', 2, { ...lockMid, colors: 'OP' }, 'Latch', 'Two colours, and locks with one or two pins.'),
  spec('lock-15', 3, lockIce, 'Ice and Iron', 'Ice opens to any burst, a lock only to its key colour.'),
  spec('lock-16', 4, lockGoal('S', 'OY'), 'Locked Sky', 'Only sky blue counts, and some of it is locked.'),
  spec('lock-17', 3, { ...lockMid, colors: 'OSPY' }, 'Master Key', 'Four colours, four kinds of key. Plan your bursts.'),
  spec('lock-18', 3, { ...lockPad, ...pads([3, 4]) }, 'Turnstile', 'Many pads and locks. Fill the pads with the keys.'),
  spec('lock-19', 4, { ...lockColor, colors: 'OSP', ...lock([1, 2], [1, 2], [4, 5]), ...wall([6, 8], [2, 2]) }, 'Iron and Rock', 'Only orange counts. Thick stone and locks: burst where it helps both.'),
  spec('lock-20', 5, { ...lockTight, goalShare: 0.7 }, 'Lockdown', 'Locks, stone, junk and a big goal. Every burst must count.'),
  spec('lock-21', 4, { ...lockFence, ...fences([2, 2], [2, 2]) }, 'Gatehouse', 'Long fences and locks. Bring each key to the right side.'),
  spec('lock-22', 4, { ...lockIce, ...ice([2, 2], [1, 2]) }, 'Cold Iron', 'More ice and locks. Thaw first, then find the keys.'),
  spec('lock-23', 5, { ...lockTight, ...lock([3, 3], [1, 3]) }, 'Bank Job', 'Three locks, up to three pins. Plan every key.'),
  spec('lock-24', 4, { ...lockGoal('G', 'OS'), ...wall([6, 8], [1, 1]) }, 'Green Vault', 'Only green counts. Break stone for room and burst the keys.'),
  spec('lock-25', 5, { ...lockTight, ...pads([2, 3]), ...fences([1, 1], [2, 3]), budget: 600_000 }, 'Locksmith', 'Locks, pads, fences and junk: all you have learned about locks.'),

  // set 7: Portals (levels 150–174)
  spec('portal-01', 0, { ...portalEasy, teach: true }, 'Portal', 'Portal cells with the same number are neighbours: tiles pour through them.'),
  spec('portal-02', 1, portalEasy, 'Shortcut', 'A match on the far side of a portal pours as if it were next door.'),
  spec('portal-03', 1, { ...portalEasy, ...portals([2, 2]) }, 'Two Ways', 'Two portals. Check both ends before you drop.'),
  spec('portal-04', 2, { ...portalTight, clutter: 'G', goalShare: 0.6 }, 'Wormhole', 'A burst reaches through a portal too.'),
  spec('portal-05', 2, { ...portalTight, colors: 'OSY', clutter: 'G', goalShare: 0.6 }, 'Gateway', 'Use the portals to bring far colours together.'),
  spec('portal-06', 1, { ...portalEasy, goalShare: 0.65 }, 'Easy Passage', 'A breather: portals and room to spare.'),
  spec('portal-07', 2, portalMoat, 'Bridges', 'A fence rings the middle. Portals link opposite sides of the rim.'),
  spec('portal-08', 3, { ...portalTight, clutter: 'G' }, 'Teleport', 'Junk and portals. Keep the junk off the portal cells.'),
  spec('portal-09', 3, { ...portalTight, clutter: 'G', ...pads([2, 3]) }, 'Landing Pads', 'Portals and pads. Plan which colour lands where.'),
  spec('portal-10', 2, { ...portalTight, clutter: 'G', goalShare: 0.6, ...portals([2, 2]) }, 'Junction', 'Several portals. Pick the one that joins the most.'),
  spec('portal-11', 3, portalLock, 'Locked Gate', 'Locks and portals. A key burst reaches through a portal too.'),
  spec('portal-12', 3, { ...portalTight, clutter: 'G', ...ice([2, 2], [1, 2]) }, 'Frozen Gate', 'Bursts reach through portals: thaw ice from far away.'),
  spec('portal-13', 4, { ...portalMoat, clutter: 'G', clutterTiles: [5, 8] }, 'Island', 'A fenced middle, junk, and portals across the rim. Plan both sides.'),
  spec('portal-14', 2, { ...portalTight, colors: 'OS', clutter: 'G', goalShare: 0.6 }, 'Hop', 'Two colours, a portal, and junk to park.'),
  spec('portal-15', 3, { ...portalCrack, clutter: 'GB', clutterTiles: [5, 8], goalShare: 0.65 }, 'Rift', 'Cracked stone and portals. A burst reaches the far end of a portal too.'),
  spec('portal-16', 4, portalTight, 'Warp Zone', 'Junk and portals. Every portal end is precious.'),
  spec('portal-17', 4, { ...portalMoat, colors: 'OSPG', goalShare: 0.65 }, 'Orbit', 'Four colours around a fenced middle, joined by portals.'),
  spec('portal-18', 3, { ...portalTight, clutter: 'G', ...pads([3, 4]) }, 'Relay', 'Many pads and portals. Chain them together.'),
  spec('portal-19', 4, { ...portalTight, clutter: 'G', ...lock([2, 3], [1, 2], [4, 6]) }, 'Keyhole Gate', 'Locks and portals. Send the key colour through.'),
  spec('portal-20', 5, { ...portalTight, goalShare: 0.7 }, 'Event Horizon', 'Junk, portals and a big goal. Every link counts.'),
  spec('portal-21', 3, { ...portalIce, ...ice([2, 3], [1, 2]) }, 'Cold Gate', 'More ice and portals. Thaw from both ends.'),
  spec('portal-22', 4, { ...portalCrack, clutter: 'GB', clutterTiles: [5, 8], goalShare: 0.7 }, 'Fault Gate', 'Stone, junk and portals. Break room through the portals.'),
  spec('portal-23', 5, { ...portalTight, goalShare: 0.7, ...lock([2, 2], [1, 2], [4, 6]) }, 'Sealed Gate', 'Stone, junk, locks and portals. Plan every key.'),
  spec('portal-24', 4, { ...portalTight, clutter: 'G', ...pads([2, 3]), ...ice([1, 2], [1, 2]) }, 'Crossroads Gate', 'Pads, ice and portals together.'),
  spec('portal-25', 5, { ...portalTight, goalShare: 0.7, ...pads([2, 3]), ...fences([1, 1], [2, 3]), budget: 600_000 }, 'Grand Portal', 'Fences, pads, junk and portals: all you have learned.'),
];
