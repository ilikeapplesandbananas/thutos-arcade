import { useEffect, useId, useRef, type ReactNode } from 'react'

export const iconPaths = {
  controller: 'M7 7h10c2 0 3.2 1.5 3.6 3.3l1 4.2c.7 3.1-2.5 4.8-4.5 2.8L15.5 16h-7l-1.6 1.3c-2 2-5.2.3-4.5-2.8l1-4.2C3.8 8.5 5 7 7 7ZM8 10v4m-2-2h4m5.5-1h.01m3 2h.01',
  sound: 'M3 9v6h4l5 4V5L7 9H3Zm12.5-.5a5 5 0 0 1 0 7m2.5-10a9 9 0 0 1 0 13',
  mute: 'M3 9v6h4l5 4V5L7 9H3Zm13 0 5 6m0-6-5 6',
  play: 'm9 5 11 7-11 7z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  back: 'M20 12H5m6 6-6-6 6-6',
  down: 'M12 4v15m-6-6 6 6 6-6',
  grid: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  close: 'm6 6 12 12M18 6 6 18',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3h.01',
  replay: 'M4 11a8 8 0 1 1 2 6M4 5v6h6',
  zap: 'm13 2-9 12h7l-1 8 10-12h-7z',
  trophy: 'M8 21h8m-4-4v4m-5-16h10v4a5 5 0 0 1-10 0V5Zm0 2H4v1a3 3 0 0 0 3 3m10-4h3v1a3 3 0 0 1-3 3',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  plus: 'M12 5v14M5 12h14',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5 5 5-5m-5 5V3',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m14-7-5-5-5 5m5-5v12',
  trash: 'M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2',
} as const

export function Icon({ name, size = 20 }: { name: keyof typeof iconPaths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name]} />
    </svg>
  )
}

export const primary =
  'inline-flex min-h-11 sm:min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink px-4 sm:px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#33315d] active:scale-[0.98]'
export const secondary =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 sm:px-4 py-2 text-sm font-bold text-ink transition hover:border-[#a9a5c7] hover:bg-[#f1effa] active:scale-[0.98]'
export const iconButton = `${secondary} w-11 shrink-0 !p-0`
export const mono = 'font-mono text-[11px] sm:text-xs font-bold uppercase tracking-[.1em] sm:tracking-[.12em]'

export function Modal({
  title,
  children,
  onClose,
  badge,
  wide = false,
}: {
  title: string
  children: ReactNode
  onClose?: () => void
  badge?: string
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  const widthClass = wide ? 'w-[min(38rem,calc(100%-1.25rem))]' : 'w-[min(32rem,calc(100%-1.25rem))]'

  return (
    <dialog
      ref={ref}
      aria-labelledby={label}
      onCancel={event => {
        event.preventDefault()
        onClose?.()
      }}
      onClick={event => {
        if (onClose && event.target === ref.current) onClose()
      }}
      className={`fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] ${widthClass} overflow-y-auto overscroll-contain rounded-2xl border border-line bg-paper p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-ink shadow-2xl backdrop:bg-[#17152d]/65 sm:rounded-3xl sm:p-7`}
    >
      <div className="mb-4 flex items-start justify-between gap-3 sm:mb-5">
        <div className="min-w-0">
          {badge && <p className={`${mono} mb-1.5 text-[#5045b5]`}>{badge}</p>}
          <h2 id={label} className="font-display text-2xl leading-tight font-bold tracking-[-.04em] sm:text-3xl">
            {title}
          </h2>
        </div>
        {onClose && (
          <button type="button" className={iconButton} onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        )}
      </div>
      {children}
    </dialog>
  )
}
