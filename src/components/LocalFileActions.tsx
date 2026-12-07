import { useEffect, useState } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import { readLocalFile, type LocalFileAttachment } from '@/lib/localFiles'

export function LocalFileActions({ attachment }: { attachment: LocalFileAttachment }) {
  const [fileState, setFileState] = useState<{ id: string; url?: string; error?: string }>({ id: '' })
  const currentState = fileState.id === attachment.id ? fileState : null

  useEffect(() => {
    let active = true
    let objectUrl = ''
    readLocalFile(attachment.id).then((record) => {
      if (!record) throw new Error('This attachment is no longer available in browser storage.')
      objectUrl = URL.createObjectURL(record.blob)
      if (active) setFileState({ id: attachment.id, url: objectUrl })
      else URL.revokeObjectURL(objectUrl)
    }).catch((cause: unknown) => {
      if (active) setFileState({
        id: attachment.id,
        error: cause instanceof Error ? cause.message : 'Could not load this attachment.',
      })
    })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [attachment.id])

  if (currentState?.error) return <p role="alert" className="text-xs text-error">{currentState.error}</p>
  if (!currentState?.url) return <p className="text-xs text-ink/45">Loading {attachment.name}…</p>

  return <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
    <a href={currentState.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent-dark"><ExternalLink size={14} /> View {attachment.name}</a>
    <a href={currentState.url} download={attachment.name} className="inline-flex items-center gap-1 text-accent-dark"><Download size={14} /> Download</a>
  </div>
}
