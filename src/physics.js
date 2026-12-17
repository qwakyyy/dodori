// 글자 모양 젤리가 든 병의 물리. 화면과 무관한 계산만 둔다. 단위는 픽셀과 스텝(1/60초).
// 부딪히고 쌓이는 건 matter-js가 딱딱한 상자로 계산하고, 글자 그림을 입힐 그물(grid)이
// 용수철로 상자를 따라가며 출렁이고 부딪힌 자리가 눌린다.
import Matter from 'matter-js'

const { Bodies, Body, Composite, Engine, Events, Sleeping } = Matter

export const W = 320
export const H = 400
export const CORNER = 60
const MAX_HEIGHT = 58
const MAX_SPEED = 22
const GRAVITY = 0.4
const PER_GRAVITY = 0.001 * (1000 / 60) ** 2 // matter 중력 1이 만드는 스텝당 가속도

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

// items: [{ aspect: 가로/세로, ... }]. 많아지면 다 같이 줄어서 병의 절반 남짓만 찬다.
export function createJar(items, random = Math.random) {
  const engine = Engine.create({ enableSleeping: true })
  Composite.add(engine.world, createWalls())

  const heights = items.map(({ aspect }) => Math.min(MAX_HEIGHT, (W * 0.75) / aspect))
  const area = items.reduce((sum, { aspect }, i) => sum + heights[i] ** 2 * aspect, 0)
  const scale = Math.min(1, Math.sqrt((W * H * 0.55) / (area || 1)))
  const waiting = items.map((item, i) => createWord(item, heights[i] * scale, random))
  const words = [] // 병에 들어온 단어
  const interval = Math.min(10, 240 / items.length)
  let time = 0

  Events.on(engine, 'collisionStart', ({ pairs }) => {
    for (const { bodyA, bodyB, collision } of pairs) {
      const [point] = collision.supports
      const speed = Math.abs(
        (bodyA.velocity.x - bodyB.velocity.x) * collision.normal.x +
        (bodyA.velocity.y - bodyB.velocity.y) * collision.normal.y,
      )
      for (const { word, position } of [bodyA, bodyB]) if (word && point) dent(word, point, position, speed)
    }
  })

  // ax, ay: 병이 움직여서 젤리가 받는 가속도. 가장 크게 움직인 거리를 돌려준다.
  function step(ax = 0, ay = 0) {
    // 한꺼번에 겹쳐 넣지 않고 위에서 하나씩 떨어뜨린다.
    while (waiting.length && time >= words.length * interval) {
      const word = waiting.shift()
      words.push(word)
      Composite.add(engine.world, word.body)
    }
    time++
    // 가라앉은 단어는 잠들어 멈추므로, 병을 흔들면 깨운다.
    if (Math.hypot(ax, ay) > 0.05) for (const { body } of words) Sleeping.set(body, false)
    engine.gravity.x = ax / PER_GRAVITY
    engine.gravity.y = (ay + GRAVITY) / PER_GRAVITY
    Engine.update(engine, 1000 / 60)

    let moved = waiting.length ? 1 : 0
    for (const word of words) {
      const { body } = word
      if (body.speed > MAX_SPEED) Body.setSpeed(body, MAX_SPEED)
      // 아주 세게 흔들어 벽을 뚫고 나가면 병 가운데로 돌려놓는다.
      const { x, y } = body.position
      if (x < 0 || x > W || y < 0 || y > H) Body.setPosition(body, { x: W / 2, y: H / 2 })
      moved = Math.max(moved, body.speed, wobble(word))
    }
    return moved
  }

  return { words, step }
}

function createWord(item, h, random) {
  const w = h * item.aspect
  const x = w / 2 + 12 + random() * (W - w - 24)
  const y = h / 2 + 12
  const body = Bodies.rectangle(x, y, w, h, {
    angle: (random() - 0.5) * 0.3,
    chamfer: { radius: h * 0.3 },
    restitution: 0.25,
    friction: 0.03, // 젤리끼리 미끄러져 빈틈을 채운다.
    frictionStatic: 0.1,
  })
  // 글자마다 두 칸씩 나눈 그물. 가운데 한 점에서 시작해 부풀어 오른다.
  const cols = Math.max(2, Math.round(item.aspect * 2))
  const grid = [-0.5, 0, 0.5].map((v) =>
    Array.from({ length: cols + 1 }, (_, i) => ({ restX: (i / cols - 0.5) * w, restY: v * h, x, y, vx: 0, vy: 0, tx: x, ty: y })),
  )
  const word = { ...item, w, h, cols, body, grid, age: 0 }
  body.word = word
  return word
}

// 부딪힌 점 가까이의 그물을 안쪽으로 민다.
function dent({ grid, h }, point, center, speed) {
  const dx = center.x - point.x
  const dy = center.y - point.y
  const dist = Math.hypot(dx, dy) || 1
  for (const p of grid.flat()) {
    const near = Math.exp(-((p.x - point.x) ** 2 + (p.y - point.y) ** 2) / (h * h * 0.5))
    p.vx += (dx / dist) * speed * near * 0.4
    p.vy += (dy / dist) * speed * near * 0.4
  }
}

// 그물이 상자를 용수철처럼 따라가게 한다. 가운데는 단단하고 바깥일수록 느슨해서 휘어진다.
function wobble(word) {
  const { body, grid, w, h } = word
  const growing = word.age++ < 30
  const cos = Math.cos(body.angle)
  const sin = Math.sin(body.angle)
  let moved = 0
  for (const p of grid.flat()) {
    const tx = body.position.x + p.restX * cos - p.restY * sin
    const ty = body.position.y + p.restX * sin + p.restY * cos
    const reach = Math.hypot(p.restX, p.restY) / Math.hypot(w / 2, h / 2)
    const spring = 0.3 - 0.2 * reach
    // 상자와의 속도 차이만 줄여서, 같이 움직일 때는 뒤처지지 않는다.
    p.vx += (tx - p.x) * spring - (p.vx - (tx - p.tx)) * 0.14
    p.vy += (ty - p.y) * spring - (p.vy - (ty - p.ty)) * 0.14
    p.tx = tx
    p.ty = ty
    const before = [p.x, p.y]
    // 글자를 알아볼 수 있을 만큼만 늘어나고, 병 밖으로는 나가지 않는다.
    const dx = p.x + p.vx - tx
    const dy = p.y + p.vy - ty
    const keep = growing ? 1 : Math.min(1, (h * 0.26) / (Math.hypot(dx, dy) || 1))
    ;[p.x, p.y] = clampToJar(tx + dx * keep, ty + dy * keep)
    moved = Math.max(moved, Math.hypot(p.x - before[0], p.y - before[1]))
  }
  return moved
}

// 두꺼운 벽으로 모서리가 둥근 병을 만든다.
function createWalls() {
  const options = { isStatic: true, friction: 0.03 }
  const thick = 200
  const walls = [
    Bodies.rectangle(W / 2, -thick / 2, W * 3, thick, options),
    Bodies.rectangle(W / 2, H + thick / 2, W * 3, thick, options),
    Bodies.rectangle(-thick / 2, H / 2, thick, H * 3, options),
    Bodies.rectangle(W + thick / 2, H / 2, thick, H * 3, options),
  ]
  for (const [cx, cy, start] of [
    [CORNER, CORNER, Math.PI],
    [W - CORNER, CORNER, -Math.PI / 2],
    [W - CORNER, H - CORNER, 0],
    [CORNER, H - CORNER, Math.PI / 2],
  ]) {
    for (let i = 0; i < 4; i++) {
      const angle = start + ((i + 0.5) / 4) * (Math.PI / 2)
      const far = CORNER + thick / 2
      walls.push(Bodies.rectangle(cx + Math.cos(angle) * far, cy + Math.sin(angle) * far, thick, 80, { ...options, angle }))
    }
  }
  return walls
}

function clampToJar(x, y) {
  const cx = clamp(x, CORNER, W - CORNER)
  const cy = clamp(y, CORNER, H - CORNER)
  const far = Math.max(1, Math.hypot(x - cx, y - cy) / CORNER)
  return [cx + (x - cx) / far, cy + (y - cy) / far]
}
