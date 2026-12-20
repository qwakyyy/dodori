import assert from 'node:assert/strict'
import test from 'node:test'
import { compose, fade, jamoOf, layout, retention } from './forget.js'

const DAY = 24 * 60 * 60 * 1000
const START = new Date(2026, 11, 1, 12).getTime()
const word = (text, extra) => ({ id: text, word: text, createdAt: START, ...extra })
const without = (ch, ...gone) => compose(jamoOf(ch).filter((j) => !gone.includes(j.ch)))

test('남은 자모로 글자를 다시 만든다', () => {
  for (let code = 0xac00; code <= 0xd7a3; code++) {
    const ch = String.fromCharCode(code)
    assert.equal(compose(jamoOf(ch)), ch)
  }
  assert.equal(without('짢', 'ㅎ'), '짠')
  assert.equal(without('과', 'ㅗ'), '가')
  assert.equal(without('다', 'ㅏ').cho, 'ㄷ')
  assert.deepEqual(without('언', 'ㅓ'), { cho: 'ㅇ', jung: '', jong: 'ㄴ' })
  assert.deepEqual(compose(jamoOf('A')), { cho: 'A', jung: '', jong: '' })
})

test('시간이 지나면 잊고, 여러 날 만난 단어는 천천히 잊는다', () => {
  const once = word('언짢다')
  const often = word('언짢다', { uses: [{ text: '', at: START + DAY }], recalls: [START + 2 * DAY] })
  assert.equal(retention(once, START), 1)
  assert.ok(retention(once, START + 3 * DAY) < retention(once, START + DAY))
  assert.ok(retention(often, START + 5 * DAY) > retention(once, START + 3 * DAY))
})

test('자모는 랜덤한 순서로 하나씩 지워지고, 새로고침해도 같다', () => {
  const w = word('불안하다')
  const count = (now) => fade(w, now).kept.reduce((sum, k) => sum + k.size, 0)
  assert.equal(count(START), 10)
  assert.equal(count(START + 100 * DAY), 0)
  let last = 10
  for (let d = 0; d <= 20; d++) {
    assert.ok(count(START + d * DAY) <= last, '지워진 자모가 되살아남')
    last = count(START + d * DAY)
  }
  const later = START + 2 * DAY
  assert.deepEqual(fade(w, later).kept.map((k) => [...k]), fade(w, later).kept.map((k) => [...k]))
})

test('따로 놓인 단어에도 나중에 온 단어가 엇갈릴 수 있다', () => {
  const { placed } = layout(['치부하다', '언짢다', '향응', '폭언'].map((t) => word(t)))
  assert.equal(placed.at(-1).dir, 'v', '폭언이 언짢다와 엇갈리지 않음')
})

test('단어를 십자말풀이처럼 놓고, 끝의 다로는 엇갈리지 않는다', () => {
  const texts = ['언짢다', '불안하다', '안타깝다', '다정하다', '하다', '다짐', '짐작', '서운하다', '사과', '과일', '눈을 감다', 'apple']
  const { placed, cells } = layout(texts.map((t) => word(t)))
  assert.equal(placed.length, texts.length)
  assert.ok(placed.some((p) => p.dir === 'v'), '하나도 엇갈리지 않음')
  for (const { letters, x, y, dir } of placed) {
    letters.forEach((ch, i) => {
      const cell = cells.get(dir === 'h' ? `${x + i},${y}` : `${x},${y + i}`)
      assert.equal(cell.ch, ch)
      if (cell.h && cell.v) assert.ok(!(i === letters.length - 1 && ch === '다'), '끝의 다로 엇갈림')
    })
  }
})

test('엇갈리지 않는 단어들은 대각선이 아니라 직사각형으로 모인다', () => {
  const texts = ['사과', '포도', '바람', '구름', '연필', '책상', '거울', '시계', '모자']
  const { cells } = layout(texts.map((t) => word(t)))
  const all = [...cells.values()]
  const span = (k) => Math.max(...all.map((c) => c[k])) - Math.min(...all.map((c) => c[k])) + 1
  assert.ok(span('x') < 12 && span('y') < 9, `${span('x')}x${span('y')}`)
})

test('서로 다른 날 세 번 구출하거나 졸업한 단어는 새겨져서 지워지지 않는다', () => {
  const later = START + 100 * DAY
  const full = (w) => fade(w, later).kept.every((k, i) => k.size === jamoOf([...w.word][i]).length)
  assert.ok(!full(word('언짢다', { recalls: [START + DAY, START + DAY + 1000] })), '같은 날 구출은 한 번')
  assert.ok(full(word('언짢다', { recalls: [START + DAY, START + 2 * DAY, START + 3 * DAY] })))
  const days = [1, 2, 3].map((d) => ({ text: '', at: START + d * DAY }))
  assert.ok(full(word('언짢다', { uses: days })))
})
