import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Combination, Manicure, Polish, StoredImage } from './types'

export const DB_NAME = 'tint-and-tonic'
export const DB_VERSION = 1

interface TintDB extends DBSchema {
  polishes: { key: string; value: Polish; indexes: { 'by-created': number } }
  images: { key: string; value: StoredImage }
  combinations: { key: string; value: Combination; indexes: { 'by-created': number } }
  manicures: { key: string; value: Manicure; indexes: { 'by-date': string } }
  meta: { key: string; value: unknown }
}

let dbPromise: Promise<IDBPDatabase<TintDB>> | null = null

export function getDB(): Promise<IDBPDatabase<TintDB>> {
  if (!dbPromise) {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB is not available in this browser.'))
    }
    dbPromise = openDB<TintDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const p = db.createObjectStore('polishes', { keyPath: 'id' })
          p.createIndex('by-created', 'createdAt')
          db.createObjectStore('images', { keyPath: 'id' })
          const c = db.createObjectStore('combinations', { keyPath: 'id' })
          c.createIndex('by-created', 'createdAt')
          const m = db.createObjectStore('manicures', { keyPath: 'id' })
          m.createIndex('by-date', 'date')
          db.createObjectStore('meta')
        }
      },
      blocked() {
        console.warn('Tint&Tonic: database upgrade blocked by another open tab.')
      },
    }).catch((err) => {
      dbPromise = null // allow a retry
      throw err
    })
  }
  return dbPromise
}

/** Test helper: forget the cached connection (used with fake-indexeddb). */
export async function closeDBForTests() {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null)
    db?.close()
  }
  dbPromise = null
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await (await getDB()).get('meta', key)) as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await (await getDB()).put('meta', value, key)
}
