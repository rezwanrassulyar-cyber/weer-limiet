import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionRateLimit } from 'claude-code'

import type { Reading } from '../types'
import { band, buildScene } from './scene'

const PLUGIN = 'weer-limiet'
const reading = atom({ plugin: 'weer-limiet', key: 'reading' } as const, null)
const override = atom({ plugin: 'weer-limiet', key: 'override' } as const, null)
const showLabel = atom({ plugin: 'weer-limiet', key: 'showLabel' } as const, true)

const WINDOW_NAMES: Record<string, string> = {
  five_hour: '5-uursvenster',
  seven_day: 'weekvenster',
  spend_limit: 'uitgavenlimiet',
}

/** The tightest window decides the weather; a window past its reset counts as fresh. */
export function toReading(limits: readonly SessionRateLimit[], now: number): Reading | null {
  let worst: Reading | null = null
  for (const w of limits) {
    const isReset = w.resetsAt !== undefined && Date.parse(w.resetsAt) <= now
    const used = isReset ? 0 : w.percentUsed
    const left = Math.round(Math.min(100, Math.max(0, 100 - used)))
    if (worst === null || left < worst.left) {
      worst = { left, kind: w.kind, resetsAt: isReset ? undefined : w.resetsAt }
    }
  }
  return worst
}

const same = (a: Reading | null, b: Reading | null) =>
  a === b || (a !== null && b !== null && a.left === b.left && a.kind === b.kind && a.resetsAt === b.resetsAt)

function describe(r: Reading | null, forced: number | null): string {
  if (forced !== null) return `Testmodus: ${forced}% (${band(forced).name}). Typ /weer auto om terug te gaan.`
  if (r === null) {
    return 'Nog geen limietgegevens: die komen mee met het eerstvolgende antwoord van Claude, en alleen bij een abonnement (Pro/Max). Tot dan toont de achtergrond 100%.'
  }
  const reset = r.resetsAt ? `, reset ${new Date(r.resetsAt).toLocaleString('nl-NL')}` : ''
  return `${r.left}% over in je ${WINDOW_NAMES[r.kind] ?? r.kind}${reset}: ${band(r.left).name}.`
}

async function refresh($: EngineInterface, limits?: readonly SessionRateLimit[]): Promise<void> {
  const now = await $.clock.now()
  const fresh = toReading(limits ?? (await $.session.usage()).rateLimits, now)
  const prev = await read($, reading)
  if (fresh === null && prev !== null) return // keep the last reading rather than go blank
  if (!same(prev, fresh)) await update($, reading, () => fresh)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const stored = await $.store.get('showLabel')
    if (typeof stored === 'boolean') await update($, showLabel, () => stored)

    await $.command.register({
      name: 'weer',
      description: 'Weer-achtergrond: /weer, /weer label aan|uit, /weer test <0-100>, /weer auto',
    })

    const set = await $.theme.set({
      backdrop: { scene: 'weer', glass: { blur: 20, opacity: 0.74 } },
    })
    if (!set.isDrawn) $.ui.log(`weer-limiet: geen achtergrond op dit scherm (${set.reason})`)

    await refresh($)
    // A window can reset while nothing is sent; look again each minute.
    $.clock.every(60_000, () => refresh($))

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await refresh($, e.rateLimits) // cheap: nothing is written unless the reading moved
    return next(e)
  })

  on('command.run', { command: 'weer' }, async ($, e) => {
    const [verb = '', arg = ''] = e.args.trim().toLowerCase().split(/\s+/)

    if (verb === 'label') {
      const isOn = arg === '' ? !(await read($, showLabel)) : ['aan', 'on', 'ja'].includes(arg)
      await update($, showLabel, () => isOn)
      await $.store.set('showLabel', isOn)
      return { text: `Label ${isOn ? 'aan' : 'uit'}.` }
    }
    if (verb === 'test') {
      const n = Number(arg)
      if (arg === '' || !Number.isFinite(n) || n < 0 || n > 100) return { text: 'Gebruik: /weer test <0-100>' }
      await update($, override, () => Math.round(n))
      return { text: describe(null, Math.round(n)) }
    }
    if (verb === 'auto') {
      await update($, override, () => null)
      await refresh($)
      return { text: describe(await read($, reading), null) }
    }
    return { text: describe(await read($, reading), await read($, override)) }
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== PLUGIN || (e.surface !== 'desktop' && e.surface !== 'mobile')) return next(e)
    const { Svg } = $.ui.resolve(e)
    const forced = await read($, override)
    const live = await read($, reading)
    const pct = forced ?? live?.left ?? 100
    // Mobile has no cell beside the prompt, so the label goes into the scene there.
    const label = e.surface === 'mobile' && (await read($, showLabel)) ? `${pct}%` : undefined
    const source = buildScene(pct, { label, now: await $.clock.now() })

    return <Svg source={source} alt={`${band(pct).name}: ${pct}% van je gebruikslimiet over`} isInteractive />
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (!(await read($, showLabel)) || e.props.maxColumns < 6) return next(e)
    const { Text } = $.ui.resolve(e)
    const forced = await read($, override)
    const live = await read($, reading)
    const pct = forced ?? live?.left
    const text = pct === undefined ? '… ?%' : `${band(pct).icon} ${pct}%${forced !== null ? '*' : ''}`

    return <Text dimColor>{text}</Text>
  })
}
