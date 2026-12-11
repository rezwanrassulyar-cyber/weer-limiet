import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { buildScene } from './scene'

const usage = (limits: { kind: string; percentUsed: number; resetsAt?: string }[]) => ({
  value: {
    startedAt: 0,
    context: { window: 200000 },
    rateLimits: limits,
  },
})

const BACKDROP = {
  plugin: 'weer-limiet',
  component: 'Backdrop',
  props: { scene: 'weer', plugin: 'weer-limiet', glass: { blur: 20, opacity: 0.74 } },
} as const

const BESIDE = {
  plugin: 'weer-limiet',
  component: 'BesidePrompt',
  props: { maxColumns: 20, floatRows: 0, floatColumns: 0, isWorking: false, view: {} },
} as const

function engine(on: Parameters<TestBody>[1], used: number, week = { used: 10 }) {
  on('command.register', () => ({ value: { command: 'weer' } }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 't' } }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: { isSet: true, version: 1 } }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 1_765_000_000_000 }))
  on('session.usage', () =>
    usage([
      { kind: 'five_hour', percentUsed: used, resetsAt: '2099-01-01T00:00:00Z' },
      { kind: 'seven_day', percentUsed: week.used, resetsAt: '2099-01-05T00:00:00Z' },
    ]),
  )
  on('session.start', (_, e) => ({ cwd: e.cwd }))
}

test('reads the real usage: the tightest window decides', async ($, on) => {
  engine(on, 35) // 65% left in the 5-hour window, 90% in the week
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const desk = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg = await desk.find({ type: 'Svg' })
  expect(String(svg?.props.alt)).toContain('65%')
  expect(String(svg?.props.alt)).toContain('Licht bewolkt')
  await desk.unmount()

  const cell = await $.ui.mount({ ...BESIDE, surface: 'desktop' })
  expect((await cell.find({ type: 'Text' }))?.text).toBe('🌤 65%')
  await cell.unmount()
})

test('updates when a new measurement arrives', async ($, on) => {
  const week = { used: 10 }
  engine(on, 0, week)
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('command.run', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // the week window, 10% used, is the tightest at first
  expect(String((await $.command.run({ command: 'weer', args: '' } as never)).text)).toContain('90%')

  week.used = 72 // what the engine's own usage reads from now on too
  await $.session.measure({
    context: { window: 200000 },
    rateLimits: [
      { kind: 'five_hour', percentUsed: 0, resetsAt: '2099-01-01T00:00:00Z' },
      { kind: 'seven_day', percentUsed: 72, resetsAt: '2099-01-05T00:00:00Z' },
    ],
    changed: ['rateLimits'],
  } as never)

  const cell = await $.ui.mount({ ...BESIDE, surface: 'desktop' })
  expect((await cell.find({ type: 'Text' }))?.text).toBe('🌧 28%')
  await cell.unmount()
  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  expect(String((await ui.find({ type: 'Svg' }))?.props.alt)).toContain('Motregen: 28%')
  expect(String((await $.command.run({ command: 'weer', args: '' } as never)).text)).toContain('weekvenster')
  await ui.unmount()
})

for (const [pct, name] of [[100, 'Zonnig'], [65, 'Licht bewolkt'], [30, 'Motregen'], [5, 'Onweer']] as const) {
  test(`/weer test ${pct} draws ${name}`, async ($, on) => {
    engine(on, 0)
    on('command.run', () => ({ text: '' }))
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const said = await $.command.run({ command: 'weer', args: `test ${pct}` } as never)
    expect(String(said.text)).toContain(name)

    for (const surface of ['desktop', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...BACKDROP, surface })
      const svg = await ui.find({ type: 'Svg' })
      expect(String(svg?.props.alt)).toBe(`${name}: ${pct}% van je gebruikslimiet over`)
      // the label sits in the scene on mobile only, beside the prompt elsewhere
      expect(String(svg?.props.source).includes(`>${pct}%</text>`)).toBe(surface === 'mobile')
      await ui.unmount()
    }
  })
}

test('the label can be turned off', async ($, on) => {
  engine(on, 50)
  on('command.run', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'weer', args: 'label uit' } as never)

  const cell = await $.ui.mount({ ...BESIDE, surface: 'desktop' })
  expect(await cell.find({ type: 'Text' })).toBeUndefined()
  await cell.unmount()

  const ui = await $.ui.mount({ ...BACKDROP, surface: 'mobile' })
  expect(String((await ui.find({ type: 'Svg' }))?.props.source).includes('</text>')).toBe(false)
  await ui.unmount()
})

test('the scene darkens smoothly: 65% is a bit darker than 75%', () => {
  const sky = (p: number) => {
    // luminance of the sky's two stops together
    const svg = buildScene(p)
    let sum = 0
    for (const m of svg.slice(0, svg.indexOf('</linearGradient>')).matchAll(/stop-color="#([0-9a-f]{6})"/g)) {
      const n = parseInt(m[1] ?? '0', 16)
      sum += 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)
    }
    return sum
  }
  let last = Infinity
  for (let p = 100; p >= 0; p -= 5) {
    const now = sky(p)
    expect(now <= last).toBe(true)
    last = now
  }
  expect(sky(65) < sky(75)).toBe(true)
  expect(sky(75) - sky(65) < 40).toBe(true) // a step, not a jump
  for (const p of [100, 65, 30, 5]) expect(buildScene(p, { label: '5%' }).length < 50000).toBe(true)
})
