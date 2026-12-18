import { mkdirSync, writeFileSync } from 'node:fs'
import { appIcon } from '../src/main/util/png.ts'

mkdirSync('resources', { recursive: true })
writeFileSync('resources/icon.png', appIcon(512))
