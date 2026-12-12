import { useEffect, useId, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export function QrScanner({ onScan, instructions = 'Allow camera access and hold the patient’s QR code inside the frame. Scanning starts an access request; it does not grant record access.' }: { onScan: (value: string) => void; instructions?: string }) {
  const regionId = `qr-reader-${useId().replace(/:/g, '')}`
  const fileRegionId = `${regionId}-image`
  const onScanRef = useRef(onScan)
  const cameraError = !window.isSecureContext
    ? 'Camera scanning requires HTTPS. Upload a QR image or enter the code manually.'
    : !navigator.mediaDevices?.getUserMedia
      ? 'Camera access is unavailable in this browser. Upload a QR image or enter the code manually.'
      : ''
  const [error, setError] = useState(cameraError)
  const [fileBusy, setFileBusy] = useState(false)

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

    if (cameraError) return () => { active = false }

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
  }, [cameraError, regionId])

  async function scanImage(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setError('')
    setFileBusy(true)
    const imageScanner = new Html5Qrcode(fileRegionId)
    try {
      const value = await imageScanner.scanFile(file)
      onScanRef.current(value)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read a QR code from this image.')
    } finally {
      input.value = ''
      setFileBusy(false)
    }
  }

  return <div>
    <div id={regionId} className="min-h-64 overflow-hidden rounded-xl border border-line bg-surface" aria-label="QR camera preview" />
    {error && <p role="alert" className="mt-3 rounded-lg bg-error/5 p-3 text-sm text-error">{error}</p>}
    <div id={fileRegionId} className="hidden" />
    <label className="mt-3 inline-flex h-10 cursor-pointer items-center rounded-lg border border-line px-3 text-xs font-bold hover:bg-surface">
      {fileBusy ? 'Reading QR image...' : 'Upload QR image'}
      <input type="file" accept="image/*" capture="environment" disabled={fileBusy} onChange={(event) => void scanImage(event)} className="sr-only" />
    </label>
    <p className="mt-3 text-xs leading-5 text-ink/55">{instructions}</p>
  </div>
}
