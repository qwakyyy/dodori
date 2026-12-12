import assert from 'node:assert/strict'
import test from 'node:test'
import { stageOf } from './stages.js'

const on = (day, hour = 12) => ({ text: '썼다', at: new Date(2026, 11, day, hour).getTime() })
const myExample = '괜히 언짢았다.'

test('단어는 기록에 따라 자란다', () => {
  assert.equal(stageOf({}), 'collected')
  assert.equal(stageOf({ example: '책에서 본 문장' }), 'collected')
  assert.equal(stageOf({ myExample }), 'taming')
  assert.equal(stageOf({ myExample, uses: [on(1)] }), 'using')
  assert.equal(stageOf({ myExample, uses: [on(1), on(2), on(3)] }), 'graduated')
})

test('하루에 여러 번 써도 하루로 센다', () => {
  assert.equal(stageOf({ myExample, uses: [on(1, 0), on(1, 9), on(1, 23)] }), 'using')
  assert.equal(stageOf({ myExample, uses: [on(1), on(1), on(2)] }), 'using')
  assert.equal(stageOf({ myExample, uses: [on(1, 23), on(2, 0), on(2), on(5)] }), 'graduated')
})
