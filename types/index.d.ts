export type Reading = {
  /** Remaining share of the tightest rate-limit window, 0 to 100. */
  left: number
  /** Which window that is: five_hour, seven_day, spend_limit. */
  kind: string
  resetsAt?: string
}

declare module 'claude-code' {
  interface PluginState {
    'weer-limiet': {
      reading: Reading | null
      override: number | null
      showLabel: boolean
    }
  }
}
