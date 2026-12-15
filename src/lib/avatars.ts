export interface Avatar {
  shape: number;
  color: number;
}

export interface AvatarShapeSpec {
  name: string;
  path: string;
  angle: number;
  eyeY: number;
  pupilX: number;
  pupilYOffset: number;
}

export const AVATAR_SHAPES: readonly AvatarShapeSpec[] = [
  {
    name: 'Starburst',
    path: 'M48 6Q51 0 54 7L63 21 81 14Q88 12 86 21L82 37 96 46Q103 51 96 55L82 64 86 81Q88 89 80 86L64 80 54 94Q50 101 46 94L36 80 19 86Q12 89 14 80L18 64 4 55Q-2 51 4 46L19 37 14 20Q12 12 20 14L37 21Z',
    angle: -7,
    eyeY: 50,
    pupilX: 5,
    pupilYOffset: -1
  },
  {
    name: 'Arch',
    path: 'M7 48a43 43 0 1 1 86 0v32q0 9-8 9H15q-8 0-8-9Z',
    angle: 7,
    eyeY: 49,
    pupilX: -4,
    pupilYOffset: 0
  },
  {
    name: 'Square',
    path: 'M28 12h45q15 0 15 15v46q0 15-15 15H28q-16 0-16-15V27q0-15 16-15Z',
    angle: -10,
    eyeY: 50,
    pupilX: 4,
    pupilYOffset: 1
  },
  {
    name: 'Triangle',
    path: 'M39 13Q50-2 61 13L94 74Q102 90 83 90H17Q-2 90 6 74Z',
    angle: 8,
    eyeY: 58,
    pupilX: -5,
    pupilYOffset: -1
  },
  {
    name: 'Cloud',
    path: 'M50 14C61-7 87 8 81 28C106 27 106 57 88 61C104 82 76 101 62 83C57 104 26 99 29 77C7 88-6 58 14 47C-5 31 16 9 31 21Q35 2 50 14Z',
    angle: -5,
    eyeY: 50,
    pupilX: 3,
    pupilYOffset: 0
  },
  {
    name: 'Ghost',
    path: 'M49 7c24 0 42 17 42 42v34Q91 98 77 91L63 84 52 91Q48 94 42 90L32 84 19 91Q7 96 7 83V49C7 24 24 7 49 7Z',
    angle: -6,
    eyeY: 46,
    pupilX: -3,
    pupilYOffset: 1
  },
  {
    name: 'Diamond',
    path: 'M37 10Q50-1 63 10L91 38Q102 50 91 62L63 90Q50 101 37 90L9 62Q-2 50 9 38Z',
    angle: 7,
    eyeY: 49,
    pupilX: 5,
    pupilYOffset: -1
  },
  {
    name: 'Heart',
    path: 'M50 93C40 89 5 64 5 37 5 6 35 1 50 22 67 0 95 9 95 37 95 64 61 89 50 93Z',
    angle: 8,
    eyeY: 47,
    pupilX: -5,
    pupilYOffset: 0
  },
  {
    name: 'Hexagon',
    path: 'M27 7h46l22 42-25 42H30L5 49Z',
    angle: 0,
    eyeY: 49,
    pupilX: 0,
    pupilYOffset: 1
  },
  {
    name: 'Circle',
    path: 'M6 48a44 43 0 1 1 88 0a44 43 0 1 1-88 0',
    angle: -4,
    eyeY: 50,
    pupilX: -2,
    pupilYOffset: -1
  }
] as const;

export const AVATAR_COLORS: readonly { name: string; hex: string }[] = [
  // Original 10 Matchday poster colors
  { name: 'Vermilion', hex: '#ff501e' },
  { name: 'Stadium Yellow', hex: '#ffcc29' },
  { name: 'Electric Violet', hex: '#9f86ff' },
  { name: 'Sky Cyan', hex: '#2eaceb' },
  { name: 'Pitch Mint', hex: '#65d694' },
  { name: 'Bubblegum', hex: '#fea0c6' },
  { name: 'Acid Lime', hex: '#a8d933' },
  { name: 'Tangy Coral', hex: '#ff7649' },
  { name: 'Periwinkle', hex: '#9a8be1' },
  { name: 'Aqua Teal', hex: '#59d4cd' },
  // 10 additional vibrant neo-brutalist colors
  { name: 'Hot Magenta', hex: '#ff3b7f' },
  { name: 'Marigold', hex: '#ff9f1c' },
  { name: 'Cobalt', hex: '#4385ff' },
  { name: 'Emerald', hex: '#22c55e' },
  { name: 'Crimson', hex: '#f43f5e' },
  { name: 'Orchid', hex: '#e879f9' },
  { name: 'Lemon Zest', hex: '#fae03c' },
  { name: 'Deep Jade', hex: '#18b8a6' },
  { name: 'Watermelon', hex: '#fb7185' },
  { name: 'Lavender Pop', hex: '#c084fc' }
] as const;

export const AVATAR_SHAPE_COUNT = AVATAR_SHAPES.length;
export const AVATAR_COLOR_COUNT = AVATAR_COLORS.length;

export function isValidAvatar(value: unknown): value is Avatar {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { shape, color } = value as Record<string, unknown>;
  return (
    typeof shape === 'number' &&
    Number.isInteger(shape) &&
    shape >= 0 &&
    shape < AVATAR_SHAPE_COUNT &&
    typeof color === 'number' &&
    Number.isInteger(color) &&
    color >= 0 &&
    color < AVATAR_COLOR_COUNT
  );
}

export function normalizeAvatar(value: unknown, fallbackSeed = 0): Avatar {
  if (isValidAvatar(value)) return { shape: value.shape, color: value.color };
  const s = Math.abs(Math.floor(fallbackSeed));
  return {
    shape: s % AVATAR_SHAPE_COUNT,
    color: (s * 7 + 3) % AVATAR_COLOR_COUNT
  };
}

export function randomAvatar(): Avatar {
  return {
    shape: Math.floor(Math.random() * AVATAR_SHAPE_COUNT),
    color: Math.floor(Math.random() * AVATAR_COLOR_COUNT)
  };
}

export function shuffleAvatar(previous?: Avatar): Avatar {
  if (!previous) return randomAvatar();
  let shape = Math.floor(Math.random() * (AVATAR_SHAPE_COUNT - 1));
  if (shape >= previous.shape) shape++;
  let color = Math.floor(Math.random() * (AVATAR_COLOR_COUNT - 1));
  if (color >= previous.color) color++;
  return { shape, color };
}

export function cycleAvatarShape(current: Avatar, delta = 1): Avatar {
  return {
    shape: (current.shape + delta + AVATAR_SHAPE_COUNT) % AVATAR_SHAPE_COUNT,
    color: current.color
  };
}

export function cycleAvatarColor(current: Avatar, delta = 1): Avatar {
  return {
    shape: current.shape,
    color: (current.color + delta + AVATAR_COLOR_COUNT) % AVATAR_COLOR_COUNT
  };
}
