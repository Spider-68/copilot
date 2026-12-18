import { describe, expect, it } from 'vitest'
import { AudioLoopback } from '../src/main/audio-loopback'
import { findLoopbackDevices } from '../src/renderer/lib/audio-devices'

describe('system audio loopback device selection', () => {
  it('returns loopback audio inputs and ignores ordinary microphones and outputs', () => {
    expect(
      findLoopbackDevices([
        { deviceId: 'mic', kind: 'audioinput', label: 'Microphone' },
        { deviceId: 'monitor', kind: 'audioinput', label: 'Monitor of Built-in Audio' },
        { deviceId: 'loopback', kind: 'audioinput', label: 'Loopback' },
        { deviceId: 'speaker', kind: 'audiooutput', label: 'Loopback output' }
      ])
    ).toEqual([
      { deviceId: 'monitor', label: 'Monitor of Built-in Audio' },
      { deviceId: 'loopback', label: 'Loopback' }
    ])
  })

  describe('automatic system audio loopback', () => {
    it('creates one remapped source for the active default output and unloads it on shutdown', async () => {
      let sink = 'alsa_output.main'
      let moduleId: string | null = null
      let master = ''
      let nextId = 40
      const calls: string[][] = []
      const loopback = new AudioLoopback(async (args) => {
        calls.push(args)
        if (args[0] === 'get-default-sink') return sink
        if (args[0] === 'list') {
          return moduleId ? `${moduleId}\tmodule-remap-source\tmaster=${master} source_name=system_monitor_loopback` : ''
        }
        if (args[0] === 'load-module') {
          moduleId = String(++nextId)
          master = args[2].slice('master='.length)
          return moduleId
        }
        if (args[0] === 'unload-module') {
          moduleId = null
          return ''
        }
        throw new Error(`Unexpected pactl command: ${args.join(' ')}`)
      }, 'linux')

      await expect(loopback.ensure()).resolves.toBe('system_monitor_loopback')
      await expect(loopback.ensure()).resolves.toBe('system_monitor_loopback')
      expect(calls.filter(([cmd]) => cmd === 'load-module')).toHaveLength(1)
      expect(calls).toContainEqual([
        'load-module',
        'module-remap-source',
        'master=alsa_output.main.monitor',
        'source_name=system_monitor_loopback',
        'source_properties=device.description=Monitor_Loopback'
      ])

      sink = 'alsa_output.headphones'
      await expect(loopback.ensure()).resolves.toBe('system_monitor_loopback')
      expect(calls).toContainEqual(['unload-module', '41'])
      expect(calls).toContainEqual(['load-module', 'module-remap-source', 'master=alsa_output.headphones.monitor', 'source_name=system_monitor_loopback', 'source_properties=device.description=Monitor_Loopback'])

      await loopback.dispose()
      expect(calls.at(-1)).toEqual(['unload-module', '42'])
    })

    it('reports unsupported platforms without invoking pactl', async () => {
      const loopback = new AudioLoopback(async () => {
        throw new Error('pactl should not run')
      }, 'win32')

      await expect(loopback.ensure()).rejects.toThrow('только в Linux')
    })
  })

  it('recognizes localized monitor names and returns an empty list when none are available', () => {
    expect(findLoopbackDevices([{ deviceId: 'monitor', kind: 'audioinput', label: 'Монитор аудио' }])).toEqual([
      { deviceId: 'monitor', label: 'Монитор аудио' }
    ])
    expect(findLoopbackDevices([{ deviceId: 'mic', kind: 'audioinput', label: 'Microphone' }])).toEqual([])
  })
})
