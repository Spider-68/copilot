import { describe, expect, it } from 'vitest'
import { eventToAccelerator, findDuplicateShortcuts, type KeyEventLike } from '../src/shared/shortcuts'
import { DEFAULT_SETTINGS } from '../src/main/storage/settings'

function ev(partial: Partial<KeyEventLike> & Pick<KeyEventLike, 'key' | 'code'>): KeyEventLike {
  return { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...partial }
}

describe('eventToAccelerator', () => {
  it('converts Latin letter shortcuts with modifiers', () => {
    expect(eventToAccelerator(ev({ key: 'h', code: 'KeyH', ctrlKey: true, altKey: true }))).toBe('Control+Alt+H')
    expect(eventToAccelerator(ev({ key: 'S', code: 'KeyS', ctrlKey: true, shiftKey: true }))).toBe('Control+Shift+S')
    expect(eventToAccelerator(ev({ key: 'k', code: 'KeyK', metaKey: true }))).toBe('Super+K')
  })

  it('uses physical key code on Cyrillic (Ukrainian/Russian) keyboard layouts', () => {
    expect(eventToAccelerator(ev({ key: 'р', code: 'KeyH', ctrlKey: true, altKey: true }))).toBe('Control+Alt+H')
    expect(eventToAccelerator(ev({ key: 'і', code: 'KeyS', ctrlKey: true, altKey: true }))).toBe('Control+Alt+S')
    expect(eventToAccelerator(ev({ key: 'у', code: 'KeyE', ctrlKey: true, altKey: true }))).toBe('Control+Alt+E')
    expect(eventToAccelerator(ev({ key: 'ї', code: 'BracketRight', ctrlKey: true, altKey: true }))).toBe('Control+Alt+]')
  })

  it('maps navigation, editing, punctuation, numpad, and function keys', () => {
    expect(eventToAccelerator(ev({ key: 'Enter', code: 'Enter', ctrlKey: true, altKey: true }))).toBe('Control+Alt+Enter')
    expect(eventToAccelerator(ev({ key: 'Backspace', code: 'Backspace', ctrlKey: true, altKey: true }))).toBe('Control+Alt+Backspace')
    expect(eventToAccelerator(ev({ key: 'Delete', code: 'Delete', ctrlKey: true }))).toBe('Control+Delete')
    expect(eventToAccelerator(ev({ key: 'ArrowUp', code: 'ArrowUp', ctrlKey: true, altKey: true }))).toBe('Control+Alt+Up')
    expect(eventToAccelerator(ev({ key: 'ArrowDown', code: 'ArrowDown', ctrlKey: true, altKey: true }))).toBe('Control+Alt+Down')
    expect(eventToAccelerator(ev({ key: ' ', code: 'Space', ctrlKey: true }))).toBe('Control+Space')
    expect(eventToAccelerator(ev({ key: 'PageUp', code: 'PageUp', altKey: true }))).toBe('Alt+PageUp')
    expect(eventToAccelerator(ev({ key: '1', code: 'Digit1', ctrlKey: true }))).toBe('Control+1')
    expect(eventToAccelerator(ev({ key: '5', code: 'Numpad5', ctrlKey: true }))).toBe('Control+num5')
    expect(eventToAccelerator(ev({ key: 'F8', code: 'F8' }))).toBe('F8')
    expect(eventToAccelerator(ev({ key: 'F12', code: 'F12', ctrlKey: true }))).toBe('Control+F12')
  })

  it('ignores standalone modifiers, lock keys, dead keys, and non-F keys without modifiers', () => {
    expect(eventToAccelerator(ev({ key: 'Control', code: 'ControlLeft', ctrlKey: true }))).toBeNull()
    expect(eventToAccelerator(ev({ key: 'Alt', code: 'AltLeft', altKey: true }))).toBeNull()
    expect(eventToAccelerator(ev({ key: 'AltGraph', code: 'AltRight', altKey: true, ctrlKey: true }))).toBeNull()
    expect(eventToAccelerator(ev({ key: 'OS', code: 'MetaLeft', metaKey: true }))).toBeNull()
    expect(eventToAccelerator(ev({ key: 'CapsLock', code: 'CapsLock', ctrlKey: true }))).toBeNull()
    expect(eventToAccelerator(ev({ key: 'Dead', code: 'Backquote', ctrlKey: true }))).toBeNull()
    expect(eventToAccelerator(ev({ key: 'a', code: 'KeyA' }))).toBeNull()
  })

  it('falls back to e.key when e.code is empty', () => {
    expect(eventToAccelerator(ev({ key: 'h', code: '', ctrlKey: true, altKey: true }))).toBe('Control+Alt+H')
    expect(eventToAccelerator(ev({ key: 'р', code: '', ctrlKey: true, altKey: true }))).toBeNull()
  })
})

describe('findDuplicateShortcuts', () => {
  it('returns empty for default shortcuts', () => {
    expect(findDuplicateShortcuts(DEFAULT_SETTINGS.shortcuts)).toEqual([])
  })

  it('detects duplicate bindings across actions', () => {
    const dupes = findDuplicateShortcuts({
      ...DEFAULT_SETTINGS.shortcuts,
      answerNow: DEFAULT_SETTINGS.shortcuts.toggleOverlay
    })
    expect(dupes).toEqual([{ action: 'answerNow', accel: 'Control+Alt+H', duplicateOf: 'toggleOverlay' }])
  })
})
