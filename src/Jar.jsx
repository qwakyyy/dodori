import { useEffect, useRef } from 'react'
import { CORNER, createJar, H, W } from './physics.js'
import { STAGES, stageOf } from './stages.js'

const VIEW_W = 440
const VIEW_H = 500
const LEFT = (VIEW_W - W) / 2
const TOP = 60
const STEP_MS = 1000 / 60
const COLORS = { collected: '#8bd450', taming: '#18b38a', using: '#ff9f2e', graduated: '#a56bff' }

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value))

export default function Jar({ words }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const dpr = window.devicePixelRatio || 1
    canvas.width = VIEW_W * dpr
    canvas.height = VIEW_H * dpr

    const contents = createJar(
      words.map((w) => {
        const image = drawText(w.word, COLORS[stageOf(w)], words.length > 15 ? 56 : 96)
        return { image, aspect: image.width / image.height }
      }),
    )
    // 병의 위치와 속도. 손(target)을 용수철처럼 따라간다.
    const jar = { x: 0, y: 0, vx: 0, vy: 0, targetX: 0, targetY: 0 }
    let grab = null
    let frame = 0
    let last = 0
    let quiet = 0
    let idle = 0 // 마지막으로 건드린 뒤 지난 스텝

    function tick() {
      const ax = (jar.targetX - jar.x) * 0.08 - jar.vx * 0.3
      const ay = (jar.targetY - jar.y) * 0.08 - jar.vy * 0.3
      jar.vx += ax
      jar.vy += ay
      jar.x += jar.vx
      jar.y += jar.vy
      // 병이 움직이면 젤리는 반대쪽으로 쏠린다.
      const moved = contents.step(-ax, -ay)
      const still = moved < 0.1 && Math.hypot(jar.vx, jar.vy) < 0.05
      quiet = still ? quiet + 1 : 0
      idle++
    }

    function draw() {
      const { color } = getComputedStyle(canvas)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, VIEW_W, VIEW_H)
      // 병 바닥을 축으로 움직이는 방향을 따라 살짝 기운다.
      ctx.translate(VIEW_W / 2 + jar.x, TOP + H + jar.y)
      ctx.rotate(clamp(jar.vx * 0.012, 0.2))
      ctx.translate(-W / 2, -H)

      for (const word of contents.words) drawWord(ctx, word)

      ctx.strokeStyle = color
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.roundRect(-2, -2, W + 4, H + 4, CORNER + 2)
      ctx.stroke()
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.roundRect(W / 2 - 80, -26, 160, 22, 6)
      ctx.fill()
      // 유리에 비친 빛
      ctx.globalAlpha = 0.25
      ctx.lineWidth = 6
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(16, CORNER + 10)
      ctx.lineTo(16, H * 0.45)
      ctx.stroke()
      ctx.globalAlpha = 1
    }

    function loop(now) {
      // 화면 주사율과 상관없이 1초에 60번 계산한다. 밀린 계산은 3번까지만 따라잡는다.
      let steps = 0
      while (now - last >= STEP_MS && steps < 3) {
        tick()
        last += STEP_MS
        steps++
      }
      if (now - last >= STEP_MS) last = now
      draw()
      // 다 가라앉으면 배터리를 쓰지 않도록 멈춘다. 혹시 계속 떨더라도 8초 뒤에는 멈춘다.
      frame = !grab && (quiet > 30 || idle > 480) ? 0 : requestAnimationFrame(loop)
    }

    function wake() {
      quiet = 0
      idle = 0
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(loop)
    }

    function down(e) {
      canvas.setPointerCapture(e.pointerId)
      grab = { x: e.clientX, y: e.clientY }
      wake()
    }
    function move(e) {
      if (!grab) return
      const scale = VIEW_W / canvas.clientWidth
      jar.targetX = clamp((e.clientX - grab.x) * scale, LEFT - 8)
      jar.targetY = clamp((e.clientY - grab.y) * scale, 30)
      wake()
    }
    function up() {
      grab = null
      jar.targetX = 0
      jar.targetY = 0
      wake()
    }

    // 움직임을 줄이도록 설정한 사람에게는 이미 쌓인 모습부터 보여준다.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let i = 0; i < 600; i++) contents.step()
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    wake()
    // 테마가 바뀌면 병 색도 다시 그린다.
    const scheme = matchMedia('(prefers-color-scheme: dark)')
    scheme.addEventListener('change', wake)
    window.addEventListener('themechange', wake)
    return () => {
      scheme.removeEventListener('change', wake)
      window.removeEventListener('themechange', wake)
      cancelAnimationFrame(frame)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
    }
  }, [words])

  return (
    <section className="jar" aria-label="단어 병">
      <p>
        {words.length
          ? `단어 ${words.length}개가 담겼어요. 병을 잡고 흔들어보세요.`
          : '아직 병이 비어 있어요. 단어를 모으면 여기에 담겨요.'}
      </p>
      <canvas ref={canvasRef} role="img" aria-label={`단어 ${words.length}개가 담긴 병`} />
      <p className="legend">
        {Object.entries(STAGES).map(([stage, { name }]) => (
          <span key={stage}><i style={{ background: COLORS[stage] }} />{name}</span>
        ))}
      </p>
    </section>
  )
}

const fontOf = (size) => `700 ${size}px system-ui, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`
const RIM = 0.3 // 글자를 한 덩어리로 잇는 테두리 두께(글자 크기 대비)

// 단어를 통통한 글자 그림으로 만든다. 그림 크기는 글자에 꼭 맞춘다.
function drawText(text, color, size) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  ctx.font = fontOf(size)
  const box = ctx.measureText(text)
  const pad = (size * RIM) / 2
  canvas.width = Math.ceil(box.actualBoundingBoxLeft + box.actualBoundingBoxRight + pad * 2)
  canvas.height = Math.ceil(box.actualBoundingBoxAscent + box.actualBoundingBoxDescent + pad * 2)
  // 크기를 바꾸면 설정이 지워져서 다시 정한다.
  ctx.font = fontOf(size)
  ctx.lineJoin = 'round'
  const x = box.actualBoundingBoxLeft + pad
  const y = box.actualBoundingBoxAscent + pad
  ctx.lineWidth = pad * 2
  ctx.strokeStyle = color
  ctx.strokeText(text, x, y)
  // 이미 칠한 테두리만 한 번에 어둡게 한다.
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillStyle = 'rgb(0 0 0 / .5)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
  return canvas
}

// 그물의 칸마다 글자 그림을 삼각형 두 개로 나눠 붙인다.
function drawWord(ctx, { image, grid, cols, h }) {
  // 작은 글자는 휘어진 게 잘 안 보이니 큰 칸으로 나눠 빨리 그린다.
  const size = h < 40 ? 2 : 1
  const cw = image.width / cols
  const ch = image.height / 2
  for (let row = 0; row < 2; row += size) {
    for (let col = 0; col < cols; col += size) {
      const right = Math.min(col + size, cols)
      const a = grid[row][col]
      const b = grid[row][right]
      const c = grid[row + size][right]
      const d = grid[row + size][col]
      const part = { x: col * cw, y: row * ch, w: (right - col) * cw, h: size * ch }
      drawTriangle(ctx, image, part, [a, b, d], a, b, d)
      drawTriangle(ctx, image, part, [b, c, d], { x: b.x + d.x - c.x, y: b.y + d.y - c.y }, b, d)
    }
  }
}

// 그림 조각(part)의 왼쪽 위, 오른쪽 위, 왼쪽 아래가 화면의 세 점에 오도록 기울여 그린다.
function drawTriangle(ctx, image, part, corners, topLeft, topRight, bottomLeft) {
  const mx = (corners[0].x + corners[1].x + corners[2].x) / 3
  const my = (corners[0].y + corners[1].y + corners[2].y) / 3
  ctx.save()
  ctx.beginPath()
  for (const { x, y } of corners) {
    // 이웃 삼각형과의 틈이 보이지 않게 1px 넓힌다.
    const far = Math.hypot(x - mx, y - my) || 1
    ctx.lineTo(x + (x - mx) / far, y + (y - my) / far)
  }
  ctx.clip()
  place(ctx, part, topLeft, topRight, bottomLeft)
  // 이음매를 덮도록 조각보다 조금 넓게 잘라 온다.
  const x = Math.max(part.x - 4, 0)
  const y = Math.max(part.y - 4, 0)
  const w = Math.min(part.x + part.w + 4, image.width) - x
  const h = Math.min(part.y + part.h + 4, image.height) - y
  ctx.drawImage(image, x, y, w, h, x - part.x, y - part.y, w, h)
  ctx.restore()
}

// 가로 w, 세로 h인 그림의 세 모서리가 화면의 세 점에 오도록 좌표계를 옮긴다.
function place(ctx, { w, h }, topLeft, topRight, bottomLeft) {
  ctx.transform(
    (topRight.x - topLeft.x) / w,
    (topRight.y - topLeft.y) / w,
    (bottomLeft.x - topLeft.x) / h,
    (bottomLeft.y - topLeft.y) / h,
    topLeft.x,
    topLeft.y,
  )
}
