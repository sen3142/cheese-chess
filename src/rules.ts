export const kinds = ['k', 'q', 'r', 'b', 'n', 'p'] as const
export type Kind = (typeof kinds)[number]
export const names: Record<Kind, string> = { k: '王', q: '后', r: '车', b: '象', n: '马', p: '兵' }
export const baseRules: Record<Kind, string> = {
  k: '向任意方向走一格，不可进入受攻击的格子。',
  q: '可沿横、竖、斜线移动任意格，不能越子。',
  r: '沿横线或竖线移动任意格，不能越子。',
  b: '沿斜线移动任意格，不能越子。',
  n: '向一个方向走两格，再垂直转一格，可跳过其他棋子。',
  p: '向前走一格，初次可走两格。向斜前方一格吃子，到达底线时升变。',
}

export const forms = {
  k: [
    { id: 'astral', name: '星跃国王', summary: '可按马的走法跳至空格', once: true },
    { id: 'guardian', name: '守护国王', summary: '与邻格己方车、马或象换位', once: true },
    { id: 'blink', name: '幻影国王', summary: '可沿斜线跳两格至空格', once: true },
  ],
  q: [
    { id: 'storm', name: '风暴女王', summary: '可按马的走法跳跃或吃子', once: true },
    { id: 'switch', name: '秘术女王', summary: '与己方任意马或象换位', once: true },
    { id: 'rift', name: '虚空女王', summary: '可隔一子跳至其后紧邻格或吃子', once: true },
  ],
  r: [
    { id: 'cannon', name: '烈焰炮车', summary: '可沿直线隔一个棋子吃子', once: true },
    { id: 'castle', name: '幽灵战车', summary: '可越过一个己方棋子到达空格', once: false },
    { id: 'bastion', name: '铁壁战车', summary: '可斜走一格或斜吃一格', once: false },
  ],
  b: [
    { id: 'revive', name: '复苏主教', summary: '在上下左右空格复活一名己方兵', once: true },
    { id: 'mist', name: '迷雾主教', summary: '可沿横竖方向移至相邻空格', once: false },
    { id: 'prism', name: '棱镜主教', summary: '可斜穿一个己方棋子移动或吃子', once: true },
  ],
  n: [
    { id: 'thunder', name: '雷霆骑士', summary: '可横竖跳两格，也可吃子', once: false },
    { id: 'wind', name: '疾风骑士', summary: '可跳三格再拐一格，也可吃子', once: false },
    { id: 'shadow', name: '暗影骑士', summary: '可斜跳两格，也可吃子', once: false },
  ],
  p: [
    { id: 'lance', name: '长枪卫兵', summary: '可吃掉正前方一格的敌子', once: false },
    { id: 'scout', name: '游击步兵', summary: '可向左或右平移一格至空格', once: true },
    { id: 'charge', name: '冲锋步兵', summary: '离开起点后仍可前进两格', once: false },
  ],
} as const

export type Form = (typeof forms)[Kind][number]
export type Skill = Form['id']
export type Loadout = Record<Kind, Form> | null
export const details: Partial<Record<Skill, string>> = {
  guardian: '换位后王失去易位权。王的新位置必须安全。',
  revive:
    '主教留在原位。必须已有己方兵被吃，不能在首末横线复活。复活的兵保留形态，视为已移动且已消耗一次性技能。',
  charge: '路径和终点都须为空。走两格后仍可被吃过路兵，升变除外。',
  rift: '沿横、竖或斜线越过紧邻的任意棋子，落在它后面的第一格。',
  cannon: '炮架可以是任意一方的棋子。原有车的走法仍然有效。',
  switch: '换位不受距离和沿途棋子限制。',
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
