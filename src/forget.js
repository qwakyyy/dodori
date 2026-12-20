// 단어는 마지막으로 만난 뒤 에빙하우스 망각 곡선을 따라 자모가 하나씩 지워진다.
import { stageOf } from './stages.js'

const DAY = 24 * 60 * 60 * 1000
// ponytail: 처음 만난 단어가 버티는 날 수. 너무 빨리(늦게) 지워지면 이 값만 고친다.
export const STABILITY_DAYS = 2

const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
const JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']
const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']
// 겹모음과 겹받침은 따로 지워진다. 짢 → 짠
const SPLIT = {
  ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ',
  ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
}
const JOIN = Object.fromEntries(Object.entries(SPLIT).map(([whole, parts]) => [parts, whole]))

// ponytail: 띄어쓰기는 칸을 차지하지 않게 뺀다. '눈을 감다' → '눈을감다'
export const lettersOf = (word) => [...word.word.replace(/\s/g, '')]

// 한 글자를 지워질 수 있는 조각으로 나눈다. 한글이 아니면 통째로 한 조각.
export function jamoOf(ch) {
  const code = ch.charCodeAt(0) - 0xac00
  if (code < 0 || code >= 11172) return [{ slot: 'cho', ch }]
  const slots = { cho: CHO[Math.floor(code / 588)], jung: JUNG[Math.floor(code / 28) % 21], jong: JONG[code % 28] }
  return Object.entries(slots).flatMap(([slot, j]) => [...(SPLIT[j] ?? j)].map((ch) => ({ slot, ch })))
}

// 남은 조각으로 글자를 만든다. 한 글자로 합칠 수 없으면 { cho, jung, jong } 자리별 자모를 돌려준다.
export function compose(jamo) {
  const slot = (name) => {
    const parts = jamo.filter((j) => j.slot === name).map((j) => j.ch).join('')
    return JOIN[parts] ?? parts
  }
  const [cho, jung, jong] = [slot('cho'), slot('jung'), slot('jong')]
  if (CHO.includes(cho) && JUNG.includes(jung)) {
    return String.fromCharCode(0xac00 + (CHO.indexOf(cho) * 21 + JUNG.indexOf(jung)) * 28 + JONG.indexOf(jong))
  }
  return { cho, jung, jong }
}

const MINUTE = 60 * 1000
// 복습할 때: 모은 뒤 10분, 1일, 1주, 2주, 1달. 한 번 구출할 때마다 다음 차례로 넘어간다.
export const REVIEWS = [10 * MINUTE, 1 * DAY, 7 * DAY, 14 * DAY, 30 * DAY]
export const reviewsDone = (word) => (word.recalls ?? []).length
// 다섯 번 다 복습하면 새겨져서 더 지워지지 않는다. 써보기를 졸업해도 새겨진다.
export const carved = (word) => reviewsDone(word) >= REVIEWS.length || stageOf(word) === 'graduated'

// 단어를 만난 때: 모은 날, 실제로 써본 날, 잊혀가다 떠올려낸 날.
const contactsOf = (word) => [word.createdAt, ...(word.uses ?? []).map((u) => u.at), ...(word.recalls ?? [])]

// 서로 다른 날 만날 때마다 기억이 두 배 오래 버틴다.
function memoryOf(word) {
  const contacts = contactsOf(word)
  const days = new Set(contacts.map((at) => new Date(at).toDateString())).size
  return { last: Math.max(...contacts), stability: STABILITY_DAYS * 2 ** (days - 1) * DAY }
}

// 남아 있는 기억(0~1).
export function retention(word, now = Date.now()) {
  const { last, stability } = memoryOf(word)
  return Math.exp(-Math.max(0, now - last) / stability)
}

// 다음 복습할 때(ms). 늦게 복습해도 다음 차례는 모은 때부터 센다. 새겨진 단어는 복습하지 않는다.
export const dueAt = (word) => (carved(word) ? Infinity : word.createdAt + REVIEWS[reviewsDone(word)])

function seeded(text) {
  let seed = 0
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647
  seed ||= 1
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

// 글자마다 남은 조각 번호(jamoOf 순서)의 Set. 지워지는 순서는 랜덤이지만
// 마지막으로 만난 때를 시드로 써서 새로고침해도 같고, 다시 떠올릴 때마다 새로 섞인다.
export function fade(word, now = Date.now()) {
  const letters = lettersOf(word)
  const pieces = letters.flatMap((ch, i) => jamoOf(ch).map((_, n) => [i, n]))
  const random = seeded(`${word.id}:${Math.max(...contactsOf(word))}`)
  for (let i = pieces.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pieces[i], pieces[j]] = [pieces[j], pieces[i]]
  }
  const left = carved(word) ? 1 : retention(word, now)
  const kept = letters.map(() => new Set())
  for (const [i, n] of pieces.slice(Math.round(pieces.length * (1 - left)))) kept[i].add(n)
  return { kept, retention: left, carved: carved(word) }
}

// 따로 놓인 단어들이 모이는 직사각형의 가로:세로(칸). 화면이 넓으니 가로로 길게.
const ASPECT = 1.6

// 단어를 주어진 순서대로 점 격자에 십자말풀이처럼 놓는다. 같은 목록이면 언제나 같은 자리다.
// 동사·형용사는 다 '다'로 끝나서, 끝의 '다'로는 엇갈리지 않는다.
export function layout(words) {
  const cells = new Map() // 'x,y' → { x, y, ch, h, v, open, refs: [[단어 번호, 글자 번호]] }
  const placed = []
  const at = (x, y) => cells.get(`${x},${y}`)

  for (const word of words) {
    const letters = lettersOf(word)
    if (!letters.length) continue
    const open = (i) => !(i === letters.length - 1 && letters[i] === '다')

    // 놓을 수 있으면 엇갈리는 칸 수, 없으면 -1
    function fits(x, y, dir) {
      const [dx, dy] = dir === 'h' ? [1, 0] : [0, 1]
      if (at(x - dx, y - dy) || at(x + letters.length * dx, y + letters.length * dy)) return -1
      let crosses = 0
      for (let i = 0; i < letters.length; i++) {
        const [cx, cy] = [x + i * dx, y + i * dy]
        const cell = at(cx, cy)
        if (cell) {
          if (cell.ch !== letters[i] || !cell.open || cell[dir] || !open(i)) return -1
          crosses++
        } else if (at(cx + dy, cy + dx) || at(cx - dy, cy - dx)) {
          return -1
        }
      }
      return crosses
    }

    let best = null
    for (const cell of cells.values()) {
      if (!cell.open) continue
      const dir = cell.h ? 'v' : 'h'
      letters.forEach((ch, i) => {
        if (ch !== cell.ch) return
        const [x, y] = dir === 'h' ? [cell.x - i, cell.y] : [cell.x, cell.y - i]
        const crosses = fits(x, y, dir)
        if (crosses < 1) return
        // 많이 엇갈리고 가운데에 가까운 자리
        const spread = letters.reduce((sum, _, k) => sum + (dir === 'h' ? (x + k) ** 2 + y ** 2 : x ** 2 + (y + k) ** 2), 0)
        const score = crosses * 1e9 - spread
        if (!best || score > best.score) best = { x, y, dir, score }
      })
    }
    if (!best) {
      // 엇갈릴 곳이 없으면 따로 놓는다. 단어들이 화면 비율의 직사각형으로 모이도록
      // 테두리를 가장 덜 키우는 빈자리를 고르고, 같으면 위·왼쪽의 빈틈부터 채운다.
      // 위아래로 두 칸씩 비워 두어서, 나중에 오는 단어가 세로로 엇갈릴 수 있다.
      best = { x: 0, y: 0, dir: 'h' }
      if (cells.size) {
        const n = letters.length
        const all = [...cells.values()]
        const [xs, ys] = [all.map((c) => c.x), all.map((c) => c.y)]
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
        const clear = (x, y) => {
          for (let cy = y - 2; cy <= y + 2; cy++) for (let cx = x - 1; cx <= x + n; cx++) if (at(cx, cy)) return false
          return true
        }
        let size = Infinity
        // 위·왼쪽으로는 넓히지 않는다. 넓히면 같은 크기끼리 위·왼쪽이 먼저 골려서 대각선으로 번진다.
        for (let y = y0; y <= y1 + 3; y++) {
          for (let x = x0; x <= x1 + 2; x++) {
            const w = Math.max(x1, x + n - 1) - x0 + 1
            const h = Math.max(y1, y) - y0 + 1
            const s = Math.max(w, h * ASPECT)
            if (s < size && clear(x, y)) [size, best] = [s, { x, y, dir: 'h' }]
          }
        }
      }
    }

    const { x, y, dir } = best
    const index = placed.push({ word, letters, x, y, dir }) - 1
    letters.forEach((ch, i) => {
      const [cx, cy] = dir === 'h' ? [x + i, y] : [x, y + i]
      const key = `${cx},${cy}`
      const cell = cells.get(key) ?? { x: cx, y: cy, ch, h: false, v: false, open: open(i), refs: [] }
      cell[dir] = true
      cell.refs.push([index, i])
      cells.set(key, cell)
    })
  }
  return { placed, cells }
}
