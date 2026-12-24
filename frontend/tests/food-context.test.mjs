import test from 'node:test'
import assert from 'node:assert/strict'
import { foodAnswerUpdate, foodQuestions } from '../src/services/foodContext.js'

test('each food answer changes only its own field and preserves unknown versus no', () => {
  assert.deepEqual(foodQuestions.map(([key]) => key).sort(), [
    'is_nutrition_exempt', 'is_single_ingredient', 'package_area_exemption', 'veg_nonveg_exempt',
  ])
  for (const [key] of foodQuestions) {
    for (const [raw, expected] of [['true', true], ['false', false], ['', null]]) {
      assert.deepEqual(foodAnswerUpdate(key, raw), { food_context: { [key]: expected } })
    }
  }
})

test('unsupported fields and unrecognized answers cannot assert an exemption', () => {
  assert.throws(() => foodAnswerUpdate('other', 'true'))
  assert.throws(() => foodAnswerUpdate('is_single_ingredient', 'detected'))
})
