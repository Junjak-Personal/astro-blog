export function beerAbv(og: number, fg: number) {
  return (og - fg) * 131.25;
}

export function ginjoClasses(remaining: number, added: boolean) {
  const prefix = added ? '' : '준마이';
  return [remaining <= 60 && `${prefix}긴죠`, remaining <= 50 && `${prefix}다이긴죠`].filter(Boolean).join(' · ');
}

export function dilution(abv: number, whisky: number, water: number) {
  return abv * whisky / (whisky + water);
}

export function maltBlend(same: boolean, percentB: number) {
  const single = same || percentB === 0 || percentB === 100;
  return {
    name: single ? '싱글 몰트' : '블렌디드 몰트',
    age: percentB === 100 ? 18 : 12,
  };
}
