import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Combination, Manicure, Polish, PolishInput } from './types'
import * as polishRepo from './polishRepo'
import { listCombinations, listManicures } from './journalRepo'
import { restoreDemoData, seedDemoDataIfNeeded } from './demoData'

type Status = 'loading' | 'ready' | 'error'

interface StudioData {
  status: Status
  error: string | null
  polishes: Polish[]
  combinations: Combination[]
  manicures: Manicure[]
  getPolish: (id: string) => Polish | undefined
  addPolish: (input: PolishInput) => Promise<Polish>
  editPolish: (id: string, input: PolishInput) => Promise<Polish>
  removePolish: (id: string) => Promise<void>
  toggleFavourite: (id: string) => Promise<void>
  removeDemoPolishes: () => Promise<number>
  restoreDemoPolishes: () => Promise<void>
  reload: () => Promise<void>
}

const Ctx = createContext<StudioData | null>(null)

export function StudioDataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)
  const [polishes, setPolishes] = useState<Polish[]>([])
  const [combinations, setCombinations] = useState<Combination[]>([])
  const [manicures, setManicures] = useState<Manicure[]>([])

  const reload = useCallback(async () => {
    try {
      await seedDemoDataIfNeeded()
      const [p, c, m] = await Promise.all([polishRepo.listPolishes(), listCombinations(), listManicures()])
      setPolishes(p)
      setCombinations(c)
      setManicures(m)
      setError(null)
      setStatus('ready')
    } catch (err) {
      console.error(err)
      setError(
        err instanceof Error
          ? err.message
          : 'Your studio could not be opened. Private browsing modes sometimes block storage.',
      )
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const getPolish = useCallback((id: string) => polishes.find((p) => p.id === id), [polishes])

  const addPolish = useCallback(async (input: PolishInput) => {
    const created = await polishRepo.createPolish(input)
    setPolishes((prev) => [created, ...prev])
    return created
  }, [])

  const editPolish = useCallback(async (id: string, input: PolishInput) => {
    const updated = await polishRepo.updatePolish(id, input)
    setPolishes((prev) => prev.map((p) => (p.id === id ? updated : p)))
    return updated
  }, [])

  const removePolish = useCallback(async (id: string) => {
    await polishRepo.deletePolish(id)
    setPolishes((prev) => prev.filter((p) => p.id !== id))
  }, [])

  const toggleFavourite = useCallback(
    async (id: string) => {
      const current = polishes.find((p) => p.id === id)
      if (!current) return
      const updated = await polishRepo.setFavourite(id, !current.favourite)
      setPolishes((prev) => prev.map((p) => (p.id === id ? updated : p)))
    },
    [polishes],
  )

  const removeDemoPolishes = useCallback(async () => {
    const n = await polishRepo.deleteDemoPolishes()
    setPolishes((prev) => prev.filter((p) => !p.isDemo))
    return n
  }, [])

  const restoreDemoPolishes = useCallback(async () => {
    await restoreDemoData()
    setPolishes(await polishRepo.listPolishes())
  }, [])

  const value = useMemo<StudioData>(
    () => ({
      status,
      error,
      polishes,
      combinations,
      manicures,
      getPolish,
      addPolish,
      editPolish,
      removePolish,
      toggleFavourite,
      removeDemoPolishes,
      restoreDemoPolishes,
      reload,
    }),
    [status, error, polishes, combinations, manicures, getPolish, addPolish, editPolish, removePolish, toggleFavourite, removeDemoPolishes, restoreDemoPolishes, reload],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStudioData(): StudioData {
  const v = useContext(Ctx)
  if (!v) throw new Error('useStudioData must be used inside <StudioDataProvider>')
  return v
}
