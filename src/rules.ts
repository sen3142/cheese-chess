export const kinds = ['k', 'q', 'r', 'b', 'n', 'p'] as const
export type Kind = (typeof kinds)[number]
export const names: Record<Kind, string> = {
  k: 'King',
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
  p: 'Pawn',
}
export const baseRules: Record<Kind, string> = {
  k: 'Moves one square in any direction and cannot enter check.',
  q: 'Slides any distance along ranks, files, or diagonals.',
  r: 'Slides any distance along ranks or files.',
  b: 'Slides any distance along diagonals.',
  n: 'Jumps two squares in one direction and one at a right angle.',
  p: 'Moves one square forward, or two on its first move. Captures diagonally forward. Promotes on the far rank.',
}

export const forms = {
  k: [
    { id: 'astral', name: 'Astral King', summary: 'Jumps like a knight to an empty square', once: true },
    {
      id: 'guardian',
      name: 'Guardian King',
      summary: 'Swaps with an adjacent friendly rook, knight, or bishop',
      once: true,
    },
    {
      id: 'blink',
      name: 'Phantom King',
      summary: 'Jumps two squares diagonally to an empty square',
      once: true,
    },
  ],
  q: [
    { id: 'storm', name: 'Storm Queen', summary: 'Jumps and captures like a knight', once: true },
    { id: 'switch', name: 'Arcane Queen', summary: 'Swaps with any friendly knight or bishop', once: true },
    {
      id: 'rift',
      name: 'Rift Queen',
      summary: 'Jumps over an adjacent piece and may capture on landing',
      once: true,
    },
  ],
  r: [
    {
      id: 'cannon',
      name: 'Cannon Rook',
      summary: 'Captures along a rank or file by jumping one piece',
      once: true,
    },
    {
      id: 'castle',
      name: 'Ghost Rook',
      summary: 'Jumps one friendly piece to an empty square',
      once: false,
    },
    {
      id: 'bastion',
      name: 'Bastion Rook',
      summary: 'Moves or captures one square diagonally',
      once: false,
    },
  ],
  b: [
    {
      id: 'revive',
      name: 'Revival Bishop',
      summary: 'Revives a captured friendly pawn on an orthogonally adjacent empty square',
      once: true,
    },
    {
      id: 'mist',
      name: 'Mist Bishop',
      summary: 'Moves one square up, down, left, or right to an empty square',
      once: false,
    },
    {
      id: 'prism',
      name: 'Prism Bishop',
      summary: 'Jumps one friendly piece along a diagonal and may capture',
      once: true,
    },
  ],
  n: [
    {
      id: 'thunder',
      name: 'Thunder Knight',
      summary: 'Jumps two squares up, down, left, or right and may capture',
      once: false,
    },
    { id: 'wind', name: 'Gale Knight', summary: 'Jumps in a 3-by-1 L shape and may capture', once: false },
    {
      id: 'shadow',
      name: 'Shadow Knight',
      summary: 'Jumps two squares diagonally and may capture',
      once: false,
    },
  ],
  p: [
    { id: 'lance', name: 'Lancer Pawn', summary: 'Captures one square straight ahead', once: false },
    {
      id: 'scout',
      name: 'Scout Pawn',
      summary: 'Moves one square sideways to an empty square',
      once: true,
    },
    {
      id: 'charge',
      name: 'Charge Pawn',
      summary: 'May move two squares forward after its first move',
      once: false,
    },
  ],
} as const

export type Form = (typeof forms)[Kind][number]
export type Skill = Form['id']
export type Loadout = Record<Kind, Form> | null
export const details: Partial<Record<Skill, string>> = {
  guardian: 'Swapping ends the king’s right to castle. Its destination must be safe.',
  revive:
    'The bishop stays in place. The revived pawn keeps its form, counts as having moved, and has already spent any one-use skill. Revival is unavailable on the first and last ranks.',
  charge:
    'Both squares must be empty. An opposing pawn can capture en passant after the two-square move unless the pawn promotes.',
  rift: 'The queen can jump along a rank, file, or diagonal and lands immediately behind the piece.',
  cannon: 'The rook may jump a piece of either color and keeps its standard rook moves.',
  switch: 'The swap works at any distance and can pass through intervening pieces.',
}

export function roll(last?: Loadout): NonNullable<Loadout> {
  const picked = {} as NonNullable<Loadout>
  for (const kind of kinds) {
    picked[kind] = forms[kind][Math.floor(Math.random() * forms[kind].length)]
  }
  if (last && kinds.every((k) => last[k].id === picked[k].id)) {
    const k = kinds[Math.floor(Math.random() * kinds.length)]
    picked[k] = forms[k].find((s) => s.id !== last[k].id)!
  }
  return picked
}
