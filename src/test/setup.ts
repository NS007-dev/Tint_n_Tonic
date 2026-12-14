/// <reference types="node" />
import 'fake-indexeddb/auto'
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer'
import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup, configure } from '@testing-library/react'

// findBy*/waitFor default to 1 s, too tight for full-app renders under parallel load
configure({ asyncUtilTimeout: 4000 })

afterEach(() => {
  cleanup()
  localStorage.clear()
})

// jsdom gaps
window.scrollTo = (() => {}) as typeof window.scrollTo

// jsdom's Blob/File can't pass through structuredClone, so fake-indexeddb would store them as
// empty objects. Node's native Blob/File clone correctly, matching real browser IndexedDB behaviour.
globalThis.Blob = NodeBlob as unknown as typeof Blob
globalThis.File = NodeFile as unknown as typeof File
