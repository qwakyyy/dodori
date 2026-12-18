import assert from 'node:assert/strict'
import test from 'node:test'
import { diff } from './sync.js'

test('더 늦게 고친 쪽이 이기고, 한쪽에만 있는 단어는 건너간다', () => {
  const local = [{ id: 'a', updatedAt: 2 }, { id: 'b', updatedAt: 1 }, { id: 'c', updatedAt: 5 }]
  const remote = [{ id: 'a', updatedAt: 1 }, { id: 'b', updatedAt: 3 }, { id: 'd', updatedAt: 4 }, { id: 'c', updatedAt: 5 }]
  const { pull, push } = diff(local, remote)
  assert.deepEqual(pull.map((w) => w.id), ['b', 'd'])
  assert.deepEqual(push.map((w) => w.id), ['a'])
})
