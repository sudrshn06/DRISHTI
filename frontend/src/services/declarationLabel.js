export const FIELD_LABELS = {
  COMMON_GENERIC_NAME: 'Product name',
  BRAND_NAME: 'Brand or trade name',
  MRP: 'Maximum retail price',
  NET_QUANTITY: 'Net quantity',
  UNIT_SALE_PRICE: 'Unit sale price',
  MANUFACTURER_PACKER_IMPORTER: 'Business declaration',
  MONTH_YEAR: 'Date information',
  COUNTRY_OF_ORIGIN: 'Country of origin',
  CONSUMER_CARE: 'Consumer care details',
  FSSAI_LICENCE: 'FSSAI licence',
  FSSAI_INGREDIENTS: 'Ingredients',
  FSSAI_ALLERGENS: 'Allergen information',
  FSSAI_NUTRITION: 'Nutrition information',
  FSSAI_VEG_NONVEG: 'Vegetarian or non-vegetarian mark',
};

export const getFieldLabel = (candidate) => {
  if (candidate.field === 'MANUFACTURER_PACKER_IMPORTER') {
    const role = candidate.normalized_value?.role;
    return role ? `Business declaration — ${role.replace(/_/g, ' ').toLowerCase()}` : FIELD_LABELS[candidate.field];
  }
  return FIELD_LABELS[candidate.field];
};

export function declarationRows(items) {
  const candidates = items
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => FIELD_LABELS[candidate.field]);
  // Keep original indices for corrections even when priority rows move.
  const attention = candidates.filter(({ candidate }) => candidate.status === 'REVIEW_REQUIRED');
  const other = candidates.filter(({ candidate }) => candidate.status !== 'REVIEW_REQUIRED');
  const limit = Math.max(0, 5 - attention.length);
  const extra = other.slice(limit);
  return { attention, visible: other.slice(0, limit), extra };
}

export function priorityFinding(rules) {
  return rules.find(rule => rule.status === 'FAIL')
    || rules.find(rule => rule.status === 'REVIEW_REQUIRED')
    || rules[0] || null;
}
