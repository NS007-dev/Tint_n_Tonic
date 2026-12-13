import { useEffect, useId, useState } from 'react'
import { Heart } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { Button } from '../../components/Button'

export interface SaveDetails {
  name: string
  notes: string
  favourite: boolean
  asNew: boolean
}

interface Props {
  open: boolean
  editing: boolean
  initial: { name: string; notes: string; favourite: boolean }
  saving: boolean
  error: string | null
  onClose: () => void
  onSave: (d: SaveDetails) => void
}

export function SaveCombinationDialog({ open, editing, initial, saving, error, onClose, onSave }: Props) {
  const ids = useId()
  const [name, setName] = useState(initial.name)
  const [notes, setNotes] = useState(initial.notes)
  const [favourite, setFavourite] = useState(initial.favourite)
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setName(initial.name)
      setNotes(initial.notes)
      setFavourite(initial.favourite)
      setLocalError(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open])

  const submit = (asNew: boolean) => {
    if (!name.trim()) {
      setLocalError('Give your combination a name.')
      return
    }
    onSave({ name, notes, favourite, asNew })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={saving}
      size="sm"
      title={editing ? 'Save changes' : 'Save combination'}
      description="Saved in this browser with a preview snapshot. Included in your backups."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          {editing && (
            <Button variant="secondary" onClick={() => submit(true)} disabled={saving}>
              Save as new
            </Button>
          )}
          <Button onClick={() => submit(false)} loading={saving}>
            {editing ? 'Save changes' : 'Save'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          submit(false)
        }}
      >
        {(localError || error) && (
          <p role="alert" className="rounded-xl bg-[#f8e1e4] px-3 py-2 text-sm text-[#82222f]">
            {localError || error}
          </p>
        )}
        <div>
          <label htmlFor={`${ids}-name`} className="field-label">
            Name <span className="text-cherry">*</span>
          </label>
          <input id={`${ids}-name`} className="field" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cherry jelly sandwich" />
        </div>
        <div>
          <label htmlFor={`${ids}-notes`} className="field-label">
            Description <span className="font-normal text-ink-faint">(optional)</span>
          </label>
          <textarea
            id={`${ids}-notes`}
            className="field min-h-20 resize-y"
            value={notes}
            maxLength={4000}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What you were going for, how it looked in real life…"
          />
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" className="peer sr-only" checked={favourite} onChange={(e) => setFavourite(e.target.checked)} />
          <span className="inline-flex size-8 items-center justify-center rounded-full ring-1 ring-line-strong peer-checked:bg-ballet-soft peer-checked:text-cherry peer-focus-visible:ring-2 peer-focus-visible:ring-cherry">
            <Heart size={15} fill={favourite ? 'currentColor' : 'none'} />
          </span>
          Favourite (pinned on your dashboard)
        </label>
      </form>
    </Modal>
  )
}
