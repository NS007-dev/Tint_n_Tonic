import type { Combination, Manicure, Polish, StoredImage } from '../types'
import { createId } from '../../lib/id'
import type { ParsedBackup, RejectedRecord } from './reader'

/**
 * Pure planning step: compares a validated backup with the local studio and decides,
 * record by record, what an import would do. The preview shows this plan and the
 * commit step writes exactly `plan.add` — nothing else.
 *
 * Safety rules:
 *  - An existing record is never replaced. Same id + identical content → "already in your studio".
 *  - Same id + different content → a conflict, resolved by the chosen strategy:
 *      'skip' keeps the local record; 'copy' imports the backup's version under a new id.
 *  - Imported photos never reuse an id that exists locally; they get a fresh id instead.
 *  - References between imported records (combination → polish, record → photo) are remapped.
 */

export type DuplicateStrategy = 'skip' | 'copy'

export interface LocalSnapshot {
  polishes: Map<string, Polish>
  combinations: Map<string, Combination>
  manicures: Map<string, Manicure>
  imageIds: Set<string>
}

export interface Conflict {
  kind: 'polish' | 'combination' | 'manicure'
  id: string
  label: string
  resolution: 'kept-yours' | 'imported-as-copy'
}

export interface ImportPlan {
  add: {
    polishes: Polish[]
    combinations: Combination[]
    manicures: Manicure[]
    images: StoredImage[]
  }
  alreadyPresent: { polishes: number; combinations: number; manicures: number }
  conflicts: Conflict[]
  rejected: RejectedRecord[]
  warnings: string[]
  photos: { restored: number; missing: number }
  /** Polishes in the backup whose brand + name match a different local polish (informational) */
  possibleDuplicates: { label: string }[]
}

type Comparable = Polish | Combination | Manicure

function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((v as Record<string, unknown>)[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v)
}

/** Same record content. Photo ids are ignored: a re-imported photo may legitimately live under another id. */
function sameContent(a: Comparable, b: Comparable): boolean {
  const strip = (r: Comparable) => {
    const { ...copy } = r as unknown as Record<string, unknown>
    delete copy.imageId
    delete copy.previewImageId
    delete copy.imageIds
    return copy
  }
  return stableStringify(strip(a)) === stableStringify(strip(b))
}

export function planImport(backup: ParsedBackup, local: LocalSnapshot, strategy: DuplicateStrategy): ImportPlan {
  const plan: ImportPlan = {
    add: { polishes: [], combinations: [], manicures: [], images: [] },
    alreadyPresent: { polishes: 0, combinations: 0, manicures: 0 },
    conflicts: [],
    rejected: [...backup.rejected],
    warnings: [...backup.warnings],
    photos: { restored: 0, missing: 0 },
    possibleDuplicates: [],
  }

  // ---------- photos: assign final ids lazily, only for photos actually used ----------
  const takenImageIds = new Set(local.imageIds)
  const imageIdMap = new Map<string, string | null>() // backup id → final id (null = unavailable)
  const missingPhotoReasons = new Map<string, string>()

  const resolveImage = (backupImageId: string | undefined): string | undefined => {
    if (!backupImageId) return undefined
    if (imageIdMap.has(backupImageId)) return imageIdMap.get(backupImageId) ?? undefined
    const img = backup.images.get(backupImageId)
    if (!img || !img.blob) {
      imageIdMap.set(backupImageId, null)
      missingPhotoReasons.set(backupImageId, img?.problem ?? 'it is not listed in the backup')
      plan.photos.missing++
      return undefined
    }
    const finalId = takenImageIds.has(backupImageId) ? createId('img') : backupImageId
    takenImageIds.add(finalId)
    imageIdMap.set(backupImageId, finalId)
    plan.add.images.push({
      id: finalId,
      blob: img.blob,
      type: img.entry.type,
      width: img.entry.width,
      height: img.entry.height,
      createdAt: img.entry.createdAt,
    })
    plan.photos.restored++
    return finalId
  }

  // ---------- polishes ----------
  const takenPolishIds = new Set(local.polishes.keys())
  const polishIdMap = new Map<string, string>()
  const localByName = new Map<string, Polish>()
  for (const p of local.polishes.values()) localByName.set(`${p.brand}|${p.name}`.toLowerCase(), p)

  for (const p of backup.polishes) {
    const existing = local.polishes.get(p.id)
    if (existing && sameContent(existing, p)) {
      plan.alreadyPresent.polishes++
      polishIdMap.set(p.id, p.id)
      continue
    }
    if (existing) {
      if (strategy === 'skip') {
        plan.conflicts.push({ kind: 'polish', id: p.id, label: p.name, resolution: 'kept-yours' })
        polishIdMap.set(p.id, p.id)
        continue
      }
      plan.conflicts.push({ kind: 'polish', id: p.id, label: p.name, resolution: 'imported-as-copy' })
    }
    const finalId = existing || takenPolishIds.has(p.id) ? createId('pol') : p.id
    takenPolishIds.add(finalId)
    polishIdMap.set(p.id, finalId)
    const twin = localByName.get(`${p.brand}|${p.name}`.toLowerCase())
    if (!existing && twin) plan.possibleDuplicates.push({ label: `${p.brand ? `${p.brand} ` : ''}${p.name}` })
    plan.add.polishes.push({ ...p, id: finalId, isDemo: false, imageId: resolveImage(p.imageId) })
  }

  const mapPolishRef = (id: string) => polishIdMap.get(id) ?? id

  // ---------- combinations ----------
  const takenComboIds = new Set(local.combinations.keys())
  for (const c of backup.combinations) {
    const existing = local.combinations.get(c.id)
    if (existing && sameContent(existing, c)) {
      plan.alreadyPresent.combinations++
      continue
    }
    if (existing && strategy === 'skip') {
      plan.conflicts.push({ kind: 'combination', id: c.id, label: c.name, resolution: 'kept-yours' })
      continue
    }
    if (existing) plan.conflicts.push({ kind: 'combination', id: c.id, label: c.name, resolution: 'imported-as-copy' })
    const finalId = existing || takenComboIds.has(c.id) ? createId('cmb') : c.id
    takenComboIds.add(finalId)
    plan.add.combinations.push({
      ...c,
      id: finalId,
      layers: c.layers.map((l) => ({ ...l, polishId: mapPolishRef(l.polishId) })),
      previewImageId: resolveImage(c.previewImageId),
    })
  }

  // ---------- manicures ----------
  const takenManiIds = new Set(local.manicures.keys())
  for (const m of backup.manicures) {
    const existing = local.manicures.get(m.id)
    if (existing && sameContent(existing, m)) {
      plan.alreadyPresent.manicures++
      continue
    }
    if (existing && strategy === 'skip') {
      plan.conflicts.push({ kind: 'manicure', id: m.id, label: m.name || m.date, resolution: 'kept-yours' })
      continue
    }
    if (existing) plan.conflicts.push({ kind: 'manicure', id: m.id, label: m.name || m.date, resolution: 'imported-as-copy' })
    const finalId = existing || takenManiIds.has(m.id) ? createId('man') : m.id
    takenManiIds.add(finalId)
    plan.add.manicures.push({
      ...m,
      id: finalId,
      polishIds: m.polishIds.map(mapPolishRef),
      imageIds: m.imageIds.map(resolveImage).filter((x): x is string => !!x),
    })
  }

  // ---------- warnings about references and unused photos ----------
  if (plan.photos.missing) {
    const reasons = [...new Set(missingPhotoReasons.values())]
    plan.warnings.push(
      `${plan.photos.missing} photo${plan.photos.missing > 1 ? 's' : ''} can't be restored (${reasons.join('; ')}). Those records will be imported without them.`,
    )
  }
  // photos no record in the backup refers to (records already present/kept legitimately leave theirs unused)
  const referencedInBackup = new Set<string>()
  for (const p of backup.polishes) if (p.imageId) referencedInBackup.add(p.imageId)
  for (const c of backup.combinations) if (c.previewImageId) referencedInBackup.add(c.previewImageId)
  for (const m of backup.manicures) m.imageIds.forEach((id) => referencedInBackup.add(id))
  const orphaned = [...backup.images.keys()].filter((id) => !referencedInBackup.has(id))
  if (orphaned.length) plan.warnings.push(`${orphaned.length} photo${orphaned.length > 1 ? 's are' : ' is'} not used by any record and will be skipped.`)

  const knownPolishIds = new Set([...local.polishes.keys(), ...plan.add.polishes.map((p) => p.id)])
  const danglingSamples = new Set<string>()
  let danglingOther = 0
  const checkRef = (id: string) => {
    if (knownPolishIds.has(id)) return
    if (backup.referencedSampleIds.includes(id) || id.startsWith('demo_')) danglingSamples.add(id)
    else danglingOther++
  }
  plan.add.combinations.forEach((c) => c.layers.forEach((l) => checkRef(l.polishId)))
  plan.add.manicures.forEach((m) => m.polishIds.forEach(checkRef))
  if (danglingSamples.size)
    plan.warnings.push(
      `Some combinations or manicures use ${danglingSamples.size} sample shade${danglingSamples.size > 1 ? 's' : ''} that aren't in your studio. Restore the samples in Settings to see them.`,
    )
  if (danglingOther) plan.warnings.push(`${danglingOther} reference${danglingOther > 1 ? 's' : ''} to polishes not in this backup or your studio will show as missing.`)

  return plan
}

export const planIsEmpty = (p: ImportPlan) =>
  p.add.polishes.length + p.add.combinations.length + p.add.manicures.length + p.add.images.length === 0
