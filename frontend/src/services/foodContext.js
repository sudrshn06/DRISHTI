export const foodQuestions = [
  ['is_single_ingredient', 'Single-ingredient food'],
  ['is_nutrition_exempt', 'Nutrition declaration exemption for this food'],
  ['package_area_exemption', 'Nutrition exemption based on package area'],
  ['veg_nonveg_exempt', 'Vegetarian / non-vegetarian mark exemption'],
]

export function foodAnswerUpdate(key, value) {
  if (!foodQuestions.some(([name]) => name === key) || !['', 'true', 'false'].includes(value)) {
    throw new Error('Invalid food context answer')
  }
  return { food_context: { [key]: value === '' ? null : value === 'true' } }
}
