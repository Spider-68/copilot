import type { ShortcutAction } from './types'

export interface KeyEventLike {
  key: string
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

const IGNORED_KEYS = new Set([
  'Control',
  'Alt',
  'Shift',
  'Meta',
  'AltGraph',
  'OS',
  'Super',
  'Hyper',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Dead',
  'Process',
  'Unidentified',
  'Compose'
])

const IGNORED_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'ContextMenu',
  'Fn'
])

const CODE_MAP: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Escape: 'Escape',
  Tab: 'Tab',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  IntlBackslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
  NumpadDecimal: 'numdec'
}

const KEY_MAP: Record<string, string> = {
  ' ': 'Space',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Escape: 'Escape',
  Tab: 'Tab',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown'
}

function keyFromCode(code: string): string | null {
  if (!code) return null
  if (CODE_MAP[code]) return CODE_MAP[code]
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter) return letter[1]
  const digit = /^Digit([0-9])$/.exec(code)
  if (digit) return digit[1]
  const fn = /^F([1-9]|1[0-9]|2[0-4])$/.exec(code)
  if (fn) return code
  const num = /^Numpad([0-9])$/.exec(code)
  if (num) return `num${num[1]}`
  return null
}

/**
 * Converts a DOM keyboard event to an Electron accelerator string.
 * Uses physical `e.code` first so bindings recorded on Cyrillic/non-Latin layouts stay valid.
 */
export function eventToAccelerator(e: KeyEventLike): string | null {
  if (IGNORED_KEYS.has(e.key) || IGNORED_CODES.has(e.code)) return null
  const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean) as string[]

  let key = keyFromCode(e.code)
  if (!key) {
    key = KEY_MAP[e.key] ?? (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.key) ? e.key : /^[a-z0-9]$/i.test(e.key) ? e.key.toUpperCase() : null)
  }
  if (!key) return null
  if (!mods.length && !/^F\d+$/.test(key)) return null
  return [...mods, key].join('+')
}

export interface ShortcutDuplicate {
  action: ShortcutAction
  accel: string
  duplicateOf: ShortcutAction
}

export function findDuplicateShortcuts(shortcuts: Record<ShortcutAction, string>): ShortcutDuplicate[] {
  const claimed = new Map<string, ShortcutAction>()
  const duplicates: ShortcutDuplicate[] = []
  for (const [action, raw] of Object.entries(shortcuts) as [ShortcutAction, string][]) {
    const accel = raw.trim()
    if (!accel) continue
    const prev = claimed.get(accel)
    if (prev) duplicates.push({ action, accel, duplicateOf: prev })
    else claimed.set(accel, action)
  }
  return duplicates
}
