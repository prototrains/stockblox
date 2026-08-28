import { useId, useState, type FormEvent } from "react"

import { FOLDER_LIMITS } from "@shared/folders"
import { Button } from "@web/components/ui/button"
import { ColorPicker } from "@web/components/ui/color-picker"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@web/components/ui/dialog"
import { Field } from "@web/components/ui/field"
import { Input } from "@web/components/ui/input"
import type { FolderInput, FolderMeta } from "@web/features/folders/queries"

const DEFAULT_FOLDER_COLOR = "#64748b"

interface FolderFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  submitLabel: string
  folder?: FolderMeta
  pending: boolean
  onSubmit: (values: FolderInput) => void
}

export function FolderFormDialog({
  open,
  onOpenChange,
  title,
  ...form
}: FolderFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <FolderForm {...form} />
      </DialogContent>
    </Dialog>
  )
}

type FolderFormProps = Omit<
  FolderFormDialogProps,
  "open" | "onOpenChange" | "title"
>

function FolderForm({
  submitLabel,
  folder,
  pending,
  onSubmit,
}: FolderFormProps) {
  const nameFieldId = useId()
  const colorFieldId = useId()
  const [name, setName] = useState(folder?.name ?? "")
  const [color, setColor] = useState(folder?.color ?? DEFAULT_FOLDER_COLOR)
  const trimmedName = name.trim()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (trimmedName.length === 0) return
    onSubmit({ name: trimmedName, color })
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <Field id={nameFieldId} label="Name">
        <Input
          id={nameFieldId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          maxLength={FOLDER_LIMITS.nameLength}
          required
        />
      </Field>
      <Field id={colorFieldId} label="Color">
        <ColorPicker id={colorFieldId} value={color} onValueChange={setColor} />
      </Field>
      <Button
        type="submit"
        size="sm"
        disabled={trimmedName.length === 0}
        loading={pending}
      >
        {submitLabel}
      </Button>
    </form>
  )
}
