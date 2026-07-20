// Shared formatting for equipment set bonuses.
export type Bonus = {
  setnum: number; str: number; dex: number; mag: number; vit: number;
  min_dmg: number; max_dmg: number; magic_skill: number; series_hit: number;
  critical: number; ac: number; ev: number; magic_def: number; inc_ap: number; abilities: string | null;
};

const STAT_LABELS: [keyof Bonus, string][] = [
  ['str', 'STR'], ['dex', 'DEX'], ['mag', 'INT'], ['vit', 'VIT'],
  ['min_dmg', 'Min Dmg'], ['max_dmg', 'Max Dmg'], ['magic_skill', 'Magic Skill'],
  ['series_hit', 'Series Hit'], ['critical', 'Critical'], ['ac', 'AC'], ['ev', 'Evade'],
  ['magic_def', 'Magic Def'], ['inc_ap', 'Active Power'],
];

// cryptic ability codes -> readable (best-effort; unknown codes are lightly cleaned)
const ABILITY: Record<string, string> = {
  HITRECOVERYHP: 'HP recovery on hit', BGSPEEDUP: 'Battleground speed', HITRECOVERYAP: 'AP recovery on hit',
  ALLRESIST: 'All resistance', DAMAGEREDUCE: 'Damage reduction', REFLECTDAMAGE: 'Damage reflect',
};
function cleanAbility(code: string): string {
  const m = code.match(/^([A-Z]+?)_?(\d+)?$/);
  const base = m ? m[1] : code;
  const num = m && m[2] ? ` +${m[2]}` : '';
  return (ABILITY[base] || base.charAt(0) + base.slice(1).toLowerCase()) + num;
}

export function fmtBonus(b: Bonus): string[] {
  const out = STAT_LABELS.filter(([k]) => Number(b[k])).map(([k, l]) => `${l} +${b[k]}`);
  if (b.abilities) out.push(...b.abilities.split(',').map(s => s.trim()).filter(Boolean).map(cleanAbility));
  return out;
}
