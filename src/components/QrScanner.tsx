import { useEffect, useId, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export function QrScanner({ onScan, instructions = 'Allow camera access and hold the patient’s QR code inside the frame. Scanning starts an access request; it does not grant record access.' }: { onScan: (value: string) => void; instructions?: string }) {
  const regionId = `qr-reader-${useId().replace(/:/g, '')}`
  const onScanRef = useRef(onScan)
  const [error, setError] = useState('')

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    let active = true
    let reported = false
    let started = false
    let stopping = false
    const scanner = new Html5Qrcode(regionId)
    const stopScanner = () => {
      if (!started || stopping || !scanner.isScanning) return
      stopping = true
      void scanner.stop().catch((cause: unknown) => {
        console.error('Could not stop the QR scanner.', cause)
      }).finally(() => {
        stopping = false
      })
    }

    scanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 240, height: 240 } },
      (value) => {
        if (!active || reported) return
        reported = true
        onScanRef.current(value)
      },
      () => undefined,
    ).then(() => {
      started = true
      if (!active) stopScanner()
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Camera access is unavailable.')
    })

    return () => {
      active = false
      stopScanner()
    }
  }, [regionId])

  return <div>
    <div id={regionId} className="min-h-64 overflow-hidden rounded-xl border border-line bg-surface" aria-label="QR camera preview" />
    {error && <p role="alert" className="mt-3 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}
    <p className="mt-3 text-xs leading-5 text-ink/55">{instructions}</p>
  </div>
}
