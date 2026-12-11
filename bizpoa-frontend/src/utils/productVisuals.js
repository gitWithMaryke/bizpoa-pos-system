const CATEGORY_HUES = {
  Groceries: '#059669',
  'Fresh & Dairy': '#0284c7',
  Beverages: '#0ea5e9',
  'Personal Care': '#8b5cf6',
  Household: '#14b8a6',
  Stationery: '#d97706',
  Bowl: '#d97706',
  Pan: '#0f7b5a',
  Electronics: '#7c3aed',
  Staples: '#d97706',
  'Dairy & Eggs': '#0284c7',
  Drinks: '#e11d48',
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
