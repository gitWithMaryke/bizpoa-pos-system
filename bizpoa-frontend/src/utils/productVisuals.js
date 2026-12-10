const CATEGORY_HUES = {
  Bowl: '#d97706',
  Pan: '#0f7b5a',
  Beverages: '#0284c7',
  Electronics: '#7c3aed',
  Groceries: '#059669',
  Staples: '#d97706',
  'Dairy & Eggs': '#0284c7',
  Drinks: '#e11d48',
  Household: '#059669',
};

export function getMonogram(name = '') {
  const words = String(name)
    .split(/\s+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w));
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'BP';
}

export function getCategoryHue(categoryName = '') {
  if (!categoryName) return '#0F7B5A';
  if (CATEGORY_HUES[categoryName]) return CATEGORY_HUES[categoryName];
  let hash = 0;
  for (let i = 0; i < categoryName.length; i += 1) {
    hash = (hash * 31 + categoryName.charCodeAt(i)) % 360;
  }
  return `hsl(${hash}, 58%, 40%)`;
}
