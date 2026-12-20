import assert from 'node:assert/strict'
import test from 'node:test'
import { REVIEWS, compose, dueAt, fade, jamoOf, layout, retention } from './forget.js'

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

test('남은 기억은 복습할 때까지 남은 시간의 비율이고, 복습할 때가 되면 다 잊는다', () => {
  const MIN = 60 * 1000
  const once = word('언짢다')
  assert.equal(retention(once, START), 1)
  assert.equal(retention(once, START + 5 * MIN), 0.5)
  assert.equal(retention(once, START + 10 * MIN), 0)
  assert.equal(retention(once, START + DAY), 0)
  const reviewed = word('언짢다', { recalls: [START + DAY] }) // 다음은 1일 뒤
  assert.equal(retention(reviewed, START + DAY + DAY / 4), 0.75)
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

test('다섯 번 복습하거나 졸업한 단어는 새겨져서 지워지지 않는다', () => {
  const later = START + 100 * DAY
  const full = (w) => fade(w, later).kept.every((k, i) => k.size === jamoOf([...w.word][i]).length)
  assert.ok(!full(word('언짢다', { recalls: [1, 2, 3, 4].map((d) => START + d * DAY) })))
  assert.ok(full(word('언짢다', { recalls: [1, 2, 3, 4, 5].map((d) => START + d * DAY) })))
  const days = [1, 2, 3].map((d) => ({ text: '', at: START + d * DAY }))
  assert.ok(full(word('언짢다', { uses: days })))
})

test('일기에서 활용형까지 모은 단어를 찾고, 그 단어가 든 문장을 꺼낸다', async () => {
  const { wordsIn } = await import('./stages.js')
  const found = wordsIn('오늘은 비가 왔다. 동생이 늦어서 언짢았다!\n그래도 웃었다.', ['언짢다', '하다', '비', '도처'].map((t) => word(t)))
  assert.deepEqual(found.map((f) => [f.word.word, f.sentence]), [['언짢다', '동생이 늦어서 언짢았다!']])
  assert.equal(wordsIn('친구와 서먹했다.', [word('서먹하다')])[0]?.sentence, '친구와 서먹했다.')
})

test('모은 뒤 10분, 그 뒤로 1일·1주·2주·1달마다 복습할 때가 오고, 늦게 복습하면 그때부터 센다', () => {
  const recalls = []
  let last = START
  for (const gap of REVIEWS) {
    assert.equal(dueAt(word('언짢다', { recalls: [...recalls] })), last + gap)
    last += gap + 100 * DAY // 오래 묵혔다가 복습해도
    recalls.push(last)
    assert.ok(recalls.length === REVIEWS.length || dueAt(word('언짢다', { recalls: [...recalls] })) > last) // 바로 다시 복습할 때가 되진 않는다
  }
  assert.equal(dueAt(word('언짢다', { recalls })), Infinity)
})
