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
];
