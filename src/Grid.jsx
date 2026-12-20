import { useEffect, useMemo, useRef, useState } from 'react'
import { addRecall } from './db.js'
import { REVIEWS, carved, compose, dueAt, fade, jamoOf, layout, reviewsDone } from './forget.js'

const GAP = 48 // 점 사이 간격(px)
const PAD = 12 // 단어들 바깥으로 더 펼쳐둔 칸 수. 격자가 화면보다 크게 된다.
const SPREAD_MS = 450 // 고른 단어에서 회색이 번져 화면을 덮는 시간
const ZOOM = [0.4, 2.5] // 두 손가락으로 줄이고 늘릴 수 있는 배율
const NEAR = 140 // 마우스에서 이 거리(px) 안의 점이 가까울수록 커진다
const GROW = 2 // 마우스 바로 아래 점이 커지는 배수(1이면 두 배)
const RESCUE_MS = 900 // 구출한 단어의 글자가 흩어진 데서 제자리로 날아오는 시간
const RED = '#e5484d'
// 격자 글자만 손글씨 느낌의 마포꽃섬(마포구 브랜드 서체)으로 쓴다.
const whenOf = (at) => new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric' })
const fontOf = (size) => `${size}px MapoFlowerIsland, system-ui, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`
// 한 글자로 합쳐지지 않는 자모는 원래 자리에 흩어 그린다: 초성 왼쪽 위, 모음 오른쪽, 받침 아래.
const SPOTS = { cho: [-9, -9], jung: [10, -3], jong: [0, 12] }

// 단어 가운데의 격자 좌표(px)
function middleOf({ x, y, dir, letters }) {
  const n = letters.length - 1
  return { x: (x + (dir === 'h' ? n / 2 : 0)) * GAP, y: (y + (dir === 'v' ? n / 2 : 0)) * GAP }
}

export default function Grid({ words }) {
  const canvasRef = useRef(null)
  const cardRef = useRef(null)
  // 그리기 상태. view: 화면 가운데에 보이는 격자 위의 점, zoom: 배율, t: 회색이 번진 정도(0~1)
  const ui = useRef({ view: null, zoom: 1, mouse: null, rescue: null, quiz: null, hover: null, focus: null, t: 0, goal: 0, pan: null, kick() {} })
  const [selectedId, setSelectedId] = useState(null)

  const { placed, cells } = useMemo(() => {
    const now = Date.now()
    const map = layout([...words].sort((a, b) => a.createdAt - b.createdAt))
    map.placed.forEach((p) => Object.assign(p, fade(p.word, now), { due: dueAt(p.word) }))
    return map
  }, [words])
  const selected = placed.find((p) => p.word.id === selectedId)
  // ponytail: 화면을 그릴 때의 시각으로 고른다. 켜 둔 채로 복습할 때가 지나도 단어가 바뀔 때까지는 그대로.
  const now = Date.now()
  const due = placed.filter((p) => p.due <= now).sort((a, b) => a.due - b.due)
  const next = Math.min(...placed.map((p) => p.due))

  // 단어를 고르면 그 단어가 화면 왼쪽에 오도록 옮기고 회색을 번지게 한다. null이면 닫는다.
  function choose(p) {
    const s = ui.current
    setSelectedId(p?.word.id ?? null)
    s.hover = null
    // 복습할 단어는 열면 글자를 가려서 뜻과 예문만 보고 떠올리게 한다.
    s.quiz = p && p.due <= Date.now() ? p.word.id : null
    if (p) {
      if (s.focus !== p.word.id) s.t = 0
      s.focus = p.word.id
      s.pan = { x: p.x * GAP + innerWidth * 0.2 / s.zoom, y: middleOf(p).y }
    }
    s.goal = p ? 1 : 0
    s.kick()
  }

  // 구출하면 가렸던 글자들이 흩어진 자리에서 날아와 제자리에 박힌다.
  function rescued({ word, letters }) {
    ui.current.quiz = null
    ui.current.rescue = { id: word.id, lost: letters.map((_, i) => i), start: performance.now() }
    ui.current.kick()
    // 제자리에 박히면 바로 그 단어에서 나온다. 그 사이 다른 단어를 골랐으면 두고.
    setTimeout(() => ui.current.focus === word.id && ui.current.goal && choose(null), RESCUE_MS)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return // 단어가 없으면 격자를 그리지 않는다.
    const ctx = canvas.getContext('2d')
    const s = ui.current
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const all = [...cells.values()]
    const [xs, ys] = [all.map((c) => c.x), all.map((c) => c.y)]
    const lo = { x: (Math.min(0, ...xs) - PAD) * GAP, y: (Math.min(0, ...ys) - PAD) * GAP }
    const hi = { x: (Math.max(0, ...xs) + PAD) * GAP, y: (Math.max(0, ...ys) + PAD) * GAP }
    s.view ??= { x: (Math.min(0, ...xs) + Math.max(0, ...xs)) / 2 * GAP, y: (Math.min(0, ...ys) + Math.max(0, ...ys)) / 2 * GAP }
    const byId = (id) => placed.find((p) => p.word.id === id)

    // 화면 가운데가 단어들 바깥 PAD칸을 넘어가지 않게 한다. 점은 화면 끝까지 그린다.
    function clampView() {
      for (const a of ['x', 'y']) s.view[a] = Math.min(hi[a], Math.max(lo[a], s.view[a]))
    }

    // 화면 위의 점이 가리키는 격자 위의 점(px)
    function toWorld(cx, cy) {
      const box = canvas.getBoundingClientRect()
      return { x: (cx - box.left - box.width / 2) / s.zoom + s.view.x, y: (cy - box.top - box.height / 2) / s.zoom + s.view.y }
    }

    // 누른 칸의 단어. 엇갈린 칸이면 더 많이 잊은 단어. 고른 단어가 있으면 그 단어만.
    function hit(e) {
      const at = toWorld(e.clientX, e.clientY)
      const [x, y] = [Math.round(at.x / GAP), Math.round(at.y / GAP)]
      const here = (cells.get(`${x},${y}`)?.refs ?? []).map(([i]) => placed[i])
      if (s.goal) return here.find((p) => p.word.id === s.focus)
      return here.sort((a, b) => a.retention - b.retention)[0]
    }

    function draw() {
      const dpr = window.devicePixelRatio || 1
      const [w, h] = [canvas.clientWidth, canvas.clientHeight]
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr)
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr)
      clampView()
      const { x: vx, y: vy } = s.view
      const z = s.zoom
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.setTransform(dpr * z, 0, 0, dpr * z, (w / 2 - vx * z) * dpr, (h / 2 - vy * z) * dpr)
      // 캔버스의 caret-color에 강조색을 넣어 두고 꺼내 쓴다(light-dark가 풀린 값).
      const { color, caretColor: accent } = getComputedStyle(canvas)
      const now = performance.now()
      const rescue = s.rescue && placed.findIndex((p) => p.word.id === s.rescue.id)
      const circle = (x, y, r) => {
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = color

      // 고른 단어에서부터 화면 끝까지 회색이 번진다.
      const e = 1 - (1 - s.t) ** 3
      const focus = s.t > 0 ? byId(s.focus) : null
      if (focus) {
        const c = middleOf(focus)
        const r = Math.max(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => Math.hypot(vx + (a * w) / 2 / z - c.x, vy + (b * h) / 2 / z - c.y)))
        ctx.globalAlpha = 0.07
        circle(c.x, c.y, r * e)
      }

      ctx.globalAlpha = 0.3
      for (let x = Math.floor((vx - w / 2 / z) / GAP); x <= Math.ceil((vx + w / 2 / z) / GAP); x++) {
        for (let y = Math.floor((vy - h / 2 / z) / GAP); y <= Math.ceil((vy + h / 2 / z) / GAP); y++) {
          if (cells.has(`${x},${y}`)) continue
          const near = s.mouse ? Math.max(0, 1 - Math.hypot(x * GAP - s.mouse.x, y * GAP - s.mouse.y) * z / NEAR) : 0
          circle(x * GAP, y * GAP, (1.5 / z) * (1 + GROW * near * near))
        }
      }

      const hovered = !s.goal && byId(s.hover)
      if (hovered) {
        const n = hovered.letters.length
        ctx.globalAlpha = 0.1
        ctx.beginPath()
        ctx.roundRect((hovered.x - 0.45) * GAP, (hovered.y - 0.4) * GAP, (hovered.dir === 'h' ? n - 0.1 : 0.9) * GAP, (hovered.dir === 'v' ? n - 0.2 : 0.8) * GAP, GAP * 0.4)
        ctx.fill()
      }

      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (const cell of cells.values()) {
        const [px, py] = [cell.x * GAP, cell.y * GAP]
        // 다른 단어는 회색이 번지는 동안 빈 점으로 돌아간다.
        const shown = focus && !cell.refs.some(([i]) => placed[i] === focus) ? 1 - e : 1
        if (shown < 1) {
          ctx.globalAlpha = 0.3 * (1 - shown)
          ctx.fillStyle = color
          circle(px, py, 1.5 / z)
        }
        // 복습하는 동안에는 그 단어의 글자를 빈 점으로 가린다.
        if (s.quiz && cell.refs.some(([i]) => placed[i].word.id === s.quiz)) {
          ctx.globalAlpha = 0.3
          ctx.fillStyle = color
          circle(px, py, 1.5 / z)
          continue
        }
        ctx.globalAlpha = shown
        // 엇갈린 칸은 두 단어 중 하나라도 기억하는 조각이 남는다.
        const kept = new Set(cell.refs.flatMap(([p, i]) => [...placed[p].kept[i]]))
        if (!kept.size) {
          ctx.fillStyle = RED
          circle(px, py, 3.5)
          continue
        }
        ctx.fillStyle = cell.refs.some(([p]) => placed[p].carved) ? accent : color
        // 구출된 글자는 흩어진 자리에서 점점 느려지며 제자리에 멈춘다(easeOutCubic).
        let [ox, oy] = [0, 0]
        const ref = rescue >= 0 && cell.refs.find(([p, i]) => p === rescue && s.rescue.lost.includes(i))
        if (ref) {
          const t = reduce ? 1 : Math.min(1, (now - s.rescue.start) / RESCUE_MS)
          const left = (1 - t) ** 3
          const angle = ref[1] * 2.4 + 1
          ox = Math.cos(angle) * GAP * 3 * left
          oy = Math.sin(angle) * GAP * 3 * left
          ctx.globalAlpha = shown * Math.min(1, t * 3)
        }
        const glyph = compose(jamoOf(cell.ch).filter((_, n) => kept.has(n)))
        const pieces = typeof glyph === 'string' ? [] : Object.entries(glyph).filter(([, text]) => text)
        const parts = pieces.length > 1
          ? pieces.map(([slot, text]) => [text, ...SPOTS[slot], 17])
          : [[pieces[0]?.[1] ?? glyph, 0, 0, 30]]
        for (const [text, dx, dy, size] of parts) {
          ctx.font = fontOf(size)
          ctx.fillText(text, px + dx + ox, py + dy + oy)
        }
      }
      ctx.globalAlpha = 1

      // 설명은 단어 오른쪽에. 자리가 모자라면 단어 아래에.
      const card = cardRef.current
      if (card && focus) {
        const n = focus.letters.length
        const toScreen = (x, y) => [(x - vx) * z + w / 2, (y - vy) * z + h / 2]
        let [sx, sy] = toScreen((focus.x + (focus.dir === 'h' ? n : 1) - 0.4) * GAP, (focus.y - 0.4) * GAP)
        if (w - sx < 180) [sx, sy] = toScreen((focus.x - 0.4) * GAP, (focus.y + (focus.dir === 'v' ? n : 1) - 0.3) * GAP)
        card.style.transform = `translate(${sx}px, ${sy}px)`
        card.style.maxWidth = `${Math.min(320, w - sx - 16)}px`
        card.style.visibility = 'visible'
      }
    }

    let raf = 0
    let last = 0
    function frame(now) {
      const dt = Math.min(50, now - last)
      last = now
      const step = reduce ? 1 : dt / SPREAD_MS
      s.t = s.goal > s.t ? Math.min(s.goal, s.t + step) : Math.max(s.goal, s.t - step)
      if (s.pan) {
        const before = { ...s.view }
        const k = reduce ? 1 : Math.min(1, dt / 120)
        s.view.x += (s.pan.x - s.view.x) * k
        s.view.y += (s.pan.y - s.view.y) * k
        clampView()
        // 다 왔거나 격자 끝에 막혀 더 못 가면 멈춘다.
        if (Math.hypot(s.view.x - before.x, s.view.y - before.y) < 0.3) s.pan = null
      }
      if (s.rescue && now - s.rescue.start > RESCUE_MS) s.rescue = null
      draw()
      raf = s.t !== s.goal || s.pan || s.rescue ? requestAnimationFrame(frame) : 0
    }
    s.kick = () => {
      if (raf) return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }

    // 한 손가락은 끌어서 옮기고, 두 손가락은 벌리고 오므려서 늘리고 줄인다.
    let drag = null
    let pinch = null
    const fingers = new Map()
    function startPinch() {
      const [a, b] = [...fingers.values()]
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: s.zoom, at: toWorld(mid.x, mid.y) }
      drag = null
    }
    function down(e) {
      canvas.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      s.pan = null
      if (fingers.size === 2) return startPinch()
      drag = { x: e.clientX, y: e.clientY, from: { ...s.view }, moved: false }
    }
    function move(e) {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinch && fingers.size === 2) {
        // 두 손가락 사이에 있던 격자 위의 점이 계속 두 손가락 사이에 남는다.
        const [a, b] = [...fingers.values()]
        s.zoom = Math.min(ZOOM[1], Math.max(ZOOM[0], pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.dist))
        const box = canvas.getBoundingClientRect()
        s.view = {
          x: pinch.at.x - ((a.x + b.x) / 2 - box.left - box.width / 2) / s.zoom,
          y: pinch.at.y - ((a.y + b.y) / 2 - box.top - box.height / 2) / s.zoom,
        }
        draw()
        return
      }
      if (e.pointerType === 'mouse') s.mouse = toWorld(e.clientX, e.clientY)
      if (!drag) {
        if (e.pointerType !== 'mouse') return
        s.hover = hit(e)?.word.id ?? null
        canvas.style.cursor = s.hover ? 'pointer' : ''
        draw()
        return
      }
      const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y]
      if (Math.hypot(dx, dy) > 4) drag.moved = true
      s.view = { x: drag.from.x - dx / s.zoom, y: drag.from.y - dy / s.zoom }
      draw()
    }
    function up(e) {
      fingers.delete(e.pointerId)
      // 끌지 않고 누르기만 했으면 단어를 고르거나, 빈 곳이면 닫는다.
      if (drag && !drag.moved) choose(hit(e) ?? null)
      drag = null
      // 두 손가락 중 하나를 떼면 남은 손가락으로 이어서 끈다. 이때 놓은 곳을 누른 것으로 치지 않는다.
      if (pinch) {
        pinch = null
        const [rest] = fingers.values()
        if (rest) drag = { ...rest, from: { ...s.view }, moved: true }
      }
    }
    function key(e) {
      if (e.key === 'Escape' && s.goal) return choose(null)
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (!step || e.target !== canvas) return
      e.preventDefault()
      s.view.x += step[0] * GAP
      s.view.y += step[1] * GAP
      draw()
    }
    // 마우스 휠로 늘리고 줄인다. 커서 아래의 점은 그대로 커서 아래에 남는다.
    function wheel(e) {
      e.preventDefault()
      const at = toWorld(e.clientX, e.clientY)
      s.zoom = Math.min(ZOOM[1], Math.max(ZOOM[0], s.zoom * Math.exp(-e.deltaY * 0.004)))
      const box = canvas.getBoundingClientRect()
      s.view = { x: at.x - (e.clientX - box.left - box.width / 2) / s.zoom, y: at.y - (e.clientY - box.top - box.height / 2) / s.zoom }
      s.pan = null
      s.mouse = toWorld(e.clientX, e.clientY)
      draw()
    }
    const leave = () => {
      s.mouse = null
      draw()
    }
    const cancel = (e) => {
      fingers.delete(e.pointerId)
      drag = pinch = null
    }

    // 구출해서 단어가 다시 놓이면 이 효과가 새로 시작되니, 하던 애니메이션을 이어서 돌린다.
    if (s.rescue) s.kick()
    const resize = new ResizeObserver(draw)
    // 캔버스는 글꼴을 기다리지 않으니 내려받은 뒤 다시 그린다.
    let alive = true
    document.fonts.load(fontOf(30), '가').then(() => alive && draw())
    resize.observe(canvas)
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', cancel)
    canvas.addEventListener('pointerleave', leave)
    canvas.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', key)
    const scheme = matchMedia('(prefers-color-scheme: dark)')
    scheme.addEventListener('change', draw)
    window.addEventListener('themechange', draw)
    return () => {
      scheme.removeEventListener('change', draw)
      window.removeEventListener('themechange', draw)
      alive = false
      cancelAnimationFrame(raf)
      s.kick = () => {}
      resize.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
      canvas.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
    }
  }, [cells, placed])

  if (!words.length) {
    return <p className="empty">아직 격자가 비어 있어요. <a href="#collect">단어 모으기</a>에서 먼저 모아보세요.</p>
  }

  return (
    <section className="grid" aria-label="기억 격자">
      <canvas
        ref={canvasRef}
        tabIndex="0"
        aria-label="단어 격자. 오래 만나지 않은 단어는 자모가 지워지고, 다 지워진 글자 자리엔 빨간 점이 남아요. 화살표 키로 움직여요."
      />
      <ul className="sr-only" aria-label="격자의 단어">
        {placed.map((p, i) => (
          <li key={p.word.id}>
            <button onClick={() => choose(p)}>
              {i + 1}번째 단어, {p.letters.length}글자, {p.carved ? '새겨짐' : p.retention > 0.99 ? '또렷함' : `${Math.round(p.retention * 100)}% 남음`}
            </button>
          </li>
        ))}
      </ul>
      {!selected && (
        <aside className="review" aria-labelledby="review-title">
          <h2 id="review-title">복습할 단어 {due.length}</h2>
          {due.length > 0 ? (
            <ul>
              {due.map((p) => (
                <li key={p.word.id}>
                  <button className="quiet" onClick={() => choose(p)}>{p.word.meaning}</button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">{next < Infinity ? `다음 복습은 ${whenOf(next)}` : '모든 단어가 새겨졌어요'}</p>
          )}
        </aside>
      )}
      {selected && (
        <div className="card" ref={cardRef} key={selected.word.id}>
          <Clue entry={selected} onRescue={rescued} />
        </div>
      )}
    </section>
  )
}

function Clue({ entry, onRescue }) {
  const { word, letters, kept } = entry
  const [message, setMessage] = useState('')
  const [reveal, setReveal] = useState(false)
  const faded = kept.some((k, i) => k.size < jamoOf(letters[i]).length)
  // 복습할 때(모은 뒤 10분·1일·1주·2주·1달)가 와야 구출할 수 있다.
  const due = entry.due <= Date.now()
  // 흐려진 단어는 문장 속에서 빈칸으로. 활용형도 가리도록 끝의 '다'는 빼고 찾는다.
  // '하다' 말은 '하' 앞까지만 가린다. 서먹했다 → ○○했다
  const stem = (letters.length > 1 && letters.at(-1) === '다' ? letters.slice(0, -1) : letters).join('').replace(/(.)하$/, '$1')
  const example = word.myExample || word.example
  const sentence = faded || due ? example?.replaceAll(stem, '○'.repeat(stem.length)) : example

  async function handleSubmit(e) {
    e.preventDefault()
    const answer = e.currentTarget.elements.answer.value.replace(/\s/g, '')
    if (answer !== letters.join('')) {
      setMessage('아니에요. 다시 떠올려보세요.')
      return
    }
    try {
      await addRecall(word.id)
      onRescue(entry)
      const saved = { ...word, recalls: [...(word.recalls ?? []), Date.now()] }
      const left = REVIEWS.length - reviewsDone(saved)
      setMessage(carved(saved) ? '구출했어요! 이제 새겨져서 지워지지 않아요.' : `구출했어요. ${left}번 더 복습하면 새겨져요.`)
    } catch (err) {
      console.error(err)
      setMessage('저장하지 못했어요. 다시 시도해주세요.')
    }
  }

  return (
    <div>
      {word.pos && <p className="pos">[{word.pos}]</p>}
      {entry.carved && !message && <p className="pos">새겨진 단어예요. 이제 지워지지 않아요.</p>}
      <p>{word.meaning}</p>
      {sentence && <p className="example">{sentence}</p>}
      {faded && !due && <p className="pos">아직 복습할 때가 아니에요. {whenOf(entry.due)}에 복습할 단어로 올라와요.</p>}
      {due && (
        <form onSubmit={handleSubmit}>
          <label>
            <span className="sr-only">무슨 단어일까요?</span>
            <input name="answer" required autoComplete="off" lang="ko" placeholder="무슨 단어일까요?" />
          </label>
          <button type="button" className="quiet" onClick={() => setReveal(true)}>
            {reveal ? `정답: ${word.word}` : '정답 보기'}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </div>
  )
}
