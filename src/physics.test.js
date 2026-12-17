import assert from 'node:assert/strict'
import test from 'node:test'
import { createJar, H, W } from './physics.js'

const ASPECTS = [1, 2, 3, 4, 7]

for (const count of [1, 10, 40, 100]) {
  test(`단어 ${count}개: 흔들어도 병 안에 있고, 놔두면 가라앉아 멈춘다`, () => {
    let seed = 1
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const jar = createJar(Array.from({ length: count }, (_, i) => ({ aspect: ASPECTS[i % 5] })), random)
    for (let i = 0; i < 300; i++) jar.step()
    assert.equal(jar.words.length, count)
    for (let i = 0; i < 300; i++) {
      jar.step(Math.sin(i / 4) * 6, Math.cos(i / 5) * 6)
      for (const { x, y } of jar.words.flatMap((w) => w.grid.flat())) {
        assert.ok(x >= -0.01 && x <= W + 0.01 && y >= -0.01 && y <= H + 0.01, `스텝 ${i}에서 병을 벗어남: ${x}, ${y}`)
      }
    }
    let moved
    for (let i = 0; i < 600; i++) moved = jar.step()
    assert.ok(moved < 0.1, `멈추지 않음: ${moved}`)
    for (const { grid, w, h } of jar.words) {
      const [a, b] = [grid[1][0], grid[1].at(-1)]
      assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - w) < h * 0.3, '멈춘 뒤에도 글자가 늘어나 있음')
    }
    assert.ok(Math.max(...jar.words.map((w) => w.body.bounds.max.y)) > H - 4, '바닥에 닿지 않음')
  })
}
