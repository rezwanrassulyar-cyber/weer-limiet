// Builds the weather scene for a remaining-usage percentage, 0 to 100.
// Every value is interpolated, so 65% is a little darker than 75%.

type Stops = ReadonlyArray<readonly [number, number]>

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const r1 = (v: number) => Math.round(v * 10) / 10
const r3 = (v: number) => Math.round(v * 1000) / 1000

/** Piecewise linear over stops given as [percent, value], percent descending. */
function ramp(p: number, stops: Stops): number {
  let prev: readonly [number, number] | undefined
  for (const [q, v] of stops) {
    if (p >= q) return prev === undefined ? v : v + ((prev[1] - v) * (p - q)) / (prev[0] - q)
    prev = [q, v]
  }
  return prev === undefined ? 0 : prev[1]
}

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Color over stops [percent, '#rrggbb'], percent descending. */
function colorAt(p: number, stops: ReadonlyArray<readonly [number, string]>): string {
  let out = '#'
  for (let ch = 0; ch < 3; ch++) {
    const v = ramp(p, stops.map(([q, c]) => [q, hex(c)[ch] ?? 0] as const))
    out += Math.round(v).toString(16).padStart(2, '0')
  }
  return out
}

const SKY_TOP = [[100, '#2b86e0'], [80, '#3c7fbd'], [60, '#76899b'], [40, '#46515d'], [20, '#232931'], [0, '#090b10']] as const
const SKY_LOW = [[100, '#bfe4ff'], [80, '#cfe0ee'], [60, '#b9c2ca'], [40, '#7b848d'], [20, '#3e444d'], [0, '#171a20']] as const
const CLOUD = [[100, '#ffffff'], [80, '#f8fafc'], [60, '#d3d8de'], [40, '#7a828c'], [20, '#454b54'], [0, '#262a31']] as const
const CLOUD_SHADE = [[100, '#e6eef6'], [80, '#dde3ea'], [60, '#b1b8c0'], [40, '#5f6670'], [20, '#353a42'], [0, '#1b1e24']] as const
const HILLS_FAR = [[100, '#7fb56b'], [80, '#79a868'], [60, '#6b8466'], [40, '#46564a'], [20, '#262e2a'], [0, '#0f1312']] as const
const HILLS_NEAR = [[100, '#5f9a4c'], [80, '#5b8f4b'], [60, '#536b4f'], [40, '#344037'], [20, '#1b211e'], [0, '#090c0b']] as const

// Clouds: x, y, scale, coverage at which each appears, layer (0 far, 1 near).
const CLOUDS = [
  [180, 190, 1.0, 0.0, 1],
  [760, 120, 0.8, 0.06, 0],
  [1180, 330, 1.1, 0.14, 1],
  [430, 360, 0.7, 0.26, 0],
  [1450, 150, 0.9, 0.36, 0],
  [980, 230, 1.3, 0.46, 1],
  [60, 420, 1.0, 0.56, 0],
  [620, 250, 1.4, 0.66, 1],
  [1320, 470, 1.0, 0.76, 0],
  [300, 90, 1.2, 0.86, 1],
] as const

function puff(x: number, y: number, s: number, light: string, shade: string): string {
  const e = (cx: number, cy: number, rx: number, ry: number, fill: string) =>
    `<ellipse cx="${r1(x + cx * s)}" cy="${r1(y + cy * s)}" rx="${r1(rx * s)}" ry="${r1(ry * s)}" fill="${fill}"/>`
  return (
    e(0, 18, 120, 34, shade) +
    e(-60, 0, 58, 42, light) +
    e(10, -22, 70, 56, light) +
    e(75, 2, 55, 40, light) +
    e(0, 14, 115, 28, light)
  )
}

// Deterministic drop field so the rain does not jump between redraws.
function rainPath(count: number, len: number, seed: number): string {
  let s = seed
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  let d = ''
  const dx = r1(-len * 0.18)
  for (let i = 0; i < count; i++) {
    const x = Math.round(rnd() * 1700)
    const y = Math.round(rnd() * 1000)
    const l = r1(len * (0.7 + rnd() * 0.6))
    d += `M${x} ${y}l${dx} ${l}`
  }
  return d
}

export type SceneOptions = {
  /** Text for a small corner label drawn into the scene itself, or none. */
  label?: string
  /** Milliseconds since the epoch: keeps the drift continuous across redraws. */
  now?: number
}

export function band(p: number): { icon: string; name: string } {
  if (p > 80) return { icon: '☀', name: 'Zonnig' }
  if (p > 60) return { icon: '🌤', name: 'Licht bewolkt' }
  if (p > 40) return { icon: '☁', name: 'Bewolkt' }
  if (p > 20) return { icon: '🌧', name: 'Motregen' }
  return { icon: '⛈', name: 'Onweer' }
}

export function buildScene(percentLeft: number, options: SceneOptions = {}): string {
  const p = clamp(percentLeft, 0, 100)
  const t = (options.now ?? 0) / 1000
  // A negative delay picks up each loop where the clock says it stands.
  const phase = (dur: number) => `animation-delay:-${r1(t % dur)}s`

  const skyTop = colorAt(p, SKY_TOP)
  const skyLow = colorAt(p, SKY_LOW)
  const cloud = colorAt(p, CLOUD)
  const shade = colorAt(p, CLOUD_SHADE)

  const sun = ramp(p, [[100, 1], [80, 0.85], [60, 0.3], [50, 0.06], [45, 0]])
  const rays = ramp(p, [[100, 0.22], [80, 0.1], [62, 0]])
  const coverage = ramp(p, [[96, 0], [45, 1]])
  const deck = ramp(p, [[66, 0], [45, 0.9], [20, 1]])
  const rain = ramp(p, [[42, 0], [20, 0.4], [0, 1]])
  const storm = ramp(p, [[20, 0], [0, 1]])
  const gloom = ramp(p, [[45, 0], [20, 0.25], [0, 0.55]])

  const parts: string[] = []
  const css: string[] = [
    '.drift{animation:drift linear infinite}',
    '@keyframes drift{from{transform:translateX(0)}to{transform:translateX(-1600px)}}',
    '.fall{animation:fall linear infinite}',
    '@keyframes fall{from{transform:translateY(-1000px)}to{transform:translateY(0)}}',
    '.turn{transform-origin:1250px 230px;animation:turn 240s linear infinite}',
    '@keyframes turn{to{transform:rotate(360deg)}}',
  ]

  parts.push(
    '<defs>' +
      `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyLow}"/></linearGradient>` +
      '<radialGradient id="glow"><stop offset="0" stop-color="#fff3b0" stop-opacity="0.9"/><stop offset="0.35" stop-color="#ffe27a" stop-opacity="0.35"/><stop offset="1" stop-color="#ffe27a" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="gloom" cx="0.5" cy="0.45" r="0.75"><stop offset="0.3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="1"/></radialGradient>' +
      '</defs>',
    '<rect width="1600" height="1000" fill="url(#sky)"/>',
  )

  // sun and its light
  if (sun > 0) {
    parts.push(`<g opacity="${r3(sun)}"><circle cx="1250" cy="230" r="420" fill="url(#glow)"/>`)
    if (rays > 0) {
      let rayPath = ''
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        const b = a + 0.09
        rayPath += `M1250 230L${r1(1250 + Math.cos(a) * 900)} ${r1(230 + Math.sin(a) * 900)}L${r1(1250 + Math.cos(b) * 900)} ${r1(230 + Math.sin(b) * 900)}Z`
      }
      parts.push(`<path class="turn" d="${rayPath}" fill="#fff8d0" opacity="${r3(rays)}"/>`)
    }
    parts.push('<circle cx="1250" cy="230" r="78" fill="#fff6cf"/></g>')
  }

  // drifting clouds, two layers, each drawn twice so the loop is seamless
  for (const layer of [0, 1]) {
    let g = ''
    for (const [x, y, s, th, l] of CLOUDS) {
      if (l !== layer) continue
      const o = clamp((coverage - th) / 0.14)
      if (o <= 0) continue
      const op = r3(o * (layer === 0 ? 0.8 : 0.95))
      g += `<g opacity="${op}">${puff(x, y, s, cloud, shade)}${puff(x + 1600, y, s, cloud, shade)}</g>`
    }
    if (g !== '') {
      const dur = layer === 0 ? 300 : 190
      parts.push(`<g class="drift" style="animation-duration:${dur}s;${phase(dur)}">${g}</g>`)
    }
  }

  // the overcast deck: big low shapes that close the sky
  if (deck > 0) {
    let g = `<rect x="-200" y="-20" width="3600" height="110" fill="${shade}"/>`
    for (let i = 0; i < 9; i++) {
      const x = i * 200 - 40
      const y = 40 + (i % 3) * 70
      g += puff(x, y, 2.1, shade, shade) + puff(x + 1600, y, 2.1, shade, shade)
    }
    for (let i = 0; i < 7; i++) {
      const x = i * 260 + 60
      const y = 230 + (i % 2) * 60
      g += puff(x, y, 1.6, cloud, shade) + puff(x + 1600, y, 1.6, cloud, shade)
    }
    parts.push(`<g opacity="${r3(deck)}"><g class="drift" style="animation-duration:420s;${phase(420)}">${g}</g></g>`)
  }

  // distant hills at the foot
  parts.push(
    `<path d="M0 880Q200 820 420 860T860 850T1300 840T1600 860V1000H0Z" fill="${colorAt(p, HILLS_FAR)}"/>`,
    `<path d="M0 930Q260 880 560 920T1120 910T1600 920V1000H0Z" fill="${colorAt(p, HILLS_NEAR)}"/>`,
  )

  if (gloom > 0) {
    parts.push(`<rect width="1600" height="1000" fill="url(#gloom)" opacity="${r3(gloom)}"/>`)
  }

  // rain: drizzle first, heavier toward 0
  if (rain > 0) {
    const count = Math.round(40 + 190 * rain)
    const len = 12 + 26 * rain
    const d = rainPath(count, len, 7)
    const dur = r1(2.6 - 1.4 * rain)
    parts.push(
      `<g opacity="${r3(0.22 + 0.3 * rain)}" stroke="#c9d6e6" stroke-width="${r1(1 + 0.9 * rain)}" stroke-linecap="round">` +
        `<g class="fall" style="animation-duration:${dur}s;${phase(dur)}"><path d="${d}"/><path transform="translate(0 1000)" d="${d}"/></g></g>`,
    )
  }

  // lightning: one brief, soft flash every several seconds, never a flicker
  if (storm > 0) {
    const peak = r3(0.1 + 0.16 * storm)
    const dur = r1(15 - 6 * storm)
    css.push(
      `@keyframes flash{0%,90%{opacity:0}91.5%{opacity:${peak}}95%,100%{opacity:0}}`,
      `@keyframes bolt{0%,90%{opacity:0}91%{opacity:${r3(0.55 + 0.35 * storm)}}94.5%,100%{opacity:0}}`,
      `.flash{opacity:0;animation:flash ${dur}s ease-out infinite}`,
      `.bolt{opacity:0;animation:bolt ${dur}s ease-out infinite}`,
    )
    const late = `animation-delay:-${r1((t + dur / 2) % dur)}s`
    parts.push(
      `<rect class="flash" style="${phase(dur)}" width="1600" height="1000" fill="#dfe7ff"/>`,
      `<path class="bolt" style="${phase(dur)}" d="M420 230L380 380L425 380L360 560L470 350L420 350L470 230Z" fill="#f2f5ff"/>`,
      `<path class="bolt" style="${late}" d="M1180 260L1150 370L1185 370L1130 520L1220 350L1185 350L1220 260Z" fill="#f2f5ff"/>`,
    )
  }

  if (options.label !== undefined) {
    // The slice crops a tall phone's sides; at x 1000 the pill sits in its top-right corner.
    parts.push(
      '<g transform="translate(1000 40)">' +
        '<rect x="-30" y="0" width="60" height="22" rx="11" fill="#000" opacity="0.45"/>' +
        `<text x="0" y="15.5" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="600" fill="#fff">${options.label}</text>` +
        '</g>',
    )
  }

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">' +
    `<style>${css.join('')}</style>` +
    parts.join('') +
    '</svg>'
  )
}
