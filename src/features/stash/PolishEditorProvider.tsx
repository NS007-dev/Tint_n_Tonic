import { createContext, useCallback, useContext, useId, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import type { Polish } from '../../data/types'
import { useStudioData } from '../../data/StudioDataProvider'
import { saveImage, deleteImage } from '../../data/imageRepo'
import { useFeedback } from '../../components/Feedback'
import { Modal } from '../../components/Modal'
import { Button } from '../../components/Button'
import { PolishForm, initialValues, toPolishInput, type PolishFormValues } from './PolishForm'

/**
 * Global add/edit polish dialog, so "Quick add" works from any screen.
 */

interface EditorApi {
  openNew: () => void
  openEdit: (polish: Polish) => void
}

const Ctx = createContext<EditorApi | null>(null)

export function PolishEditorProvider({ children }: { children: ReactNode }) {
  const { polishes, addPolish, editPolish } = useStudioData()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const formId = useId()

  const [editing, setEditing] = useState<Polish | null>(null)
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<PolishFormValues>(() => initialValues())
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const openNew = useCallback(() => {
    setEditing(null)
    setValues(initialValues())
    setError(null)
    setOpen(true)
  }, [])

  const openEdit = useCallback((polish: Polish) => {
    setEditing(polish)
    setValues(initialValues(polish))
    setError(null)
    setOpen(true)
  }, [])

  const brandSuggestions = useMemo(
    () => [...new Set(polishes.map((p) => p.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [polishes],
  )

  const close = () => !saving && setOpen(false)

  const submit = async () => {
    if (!values.name.trim()) {
      setError('Every polish needs a shade name.')
      return
    }
    setSaving(true)
    setError(null)
    let newImageId: string | undefined
    try {
      if (values.photo.kind === 'new') {
        const { blob, width, height } = values.photo.image
        newImageId = await saveImage(blob, width, height)
      }
      const imageId = values.photo.kind === 'new' ? newImageId : values.photo.kind === 'existing' ? values.photo.id : undefined
      const input = toPolishInput(values, imageId)
      if (editing) {
        await editPolish(editing.id, input)
        toast(`Saved changes to ${input.name.trim()}`)
      } else {
        const created = await addPolish(input)
        toast(`${created.name} added to your stash`)
        navigate(`/stash/${created.id}`)
      }
      setOpen(false)
    } catch (err) {
      if (newImageId) await deleteImage(newImageId).catch(() => {})
      setError(err instanceof Error ? err.message : 'Something went wrong while saving.')
    } finally {
      setSaving(false)
    }
  }

  const api = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit])

  return (
    <Ctx.Provider value={api}>
      {children}
      <Modal
        open={open}
        onClose={close}
        locked={saving}
        size="lg"
        title={editing ? `Edit ${editing.name}` : 'Add a polish'}
        description={editing ? undefined : 'A new bottle for your stash. Only the shade name is required.'}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form={formId} loading={saving}>
              {editing ? 'Save changes' : 'Add to stash'}
            </Button>
          </>
        }
      >
        <PolishForm
          formId={formId}
          values={values}
          onChange={setValues}
          onSubmit={() => void submit()}
          brandSuggestions={brandSuggestions}
          error={error}
        />
      </Modal>
    </Ctx.Provider>
  )
}

export function usePolishEditor(): EditorApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('usePolishEditor must be used inside <PolishEditorProvider>')
  return v
}
