import { useEffect, useRef, useState } from 'react'
import type { Donation, Status } from './api'

const BADGES: Record<Status, string> = {
  Posted: 'bg-sand text-night',
  Matched: 'bg-amber text-night',
  'In transit': 'bg-cobalt text-white',
  Delivered: 'bg-emerald-800 text-white',
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`label rounded-sm px-2.5 py-1 whitespace-nowrap ${BADGES[status]}`}>{status}</span>
}

export function Arrow() {
  return (
    <span className="arrow" aria-hidden>
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M2 9h13M10 4l5 5-5 5" />
      </svg>
    </span>
  )
}

/** Counts up to the value the first time it is on screen, and again whenever it changes. */
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const current = useRef(0)
  const [shown, setShown] = useState(0)

  useEffect(() => {
    const from = current.current
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900
    let frame = 0
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      const start = performance.now()
      const step = (now: number) => {
        const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1
        current.current = Math.round(from + (value - from) * (1 - (1 - t) ** 3))
        setShown(current.current)
        if (t < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    })
    observer.observe(ref.current!)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [value])

  return <span ref={ref}>{shown.toLocaleString('en-IN')}</span>
}

export function Details({ donation }: { donation: Donation }) {
  return (
    <>
      <ul className="mt-5 flex flex-wrap gap-x-7 gap-y-2">
        {donation.items?.map((item) => (
          <li key={item.name} className="flex items-baseline gap-2 text-xl">
            <span className="font-serif text-5xl leading-none">{item.quantity}</span> {item.name}
          </li>
        ))}
      </ul>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 border-t border-night/15 pt-4 text-base">
        <dt className="text-night/75">Pick up from</dt>
        <dd className="font-medium">{[donation.area, donation.city].filter(Boolean).join(', ')}</dd>
        <dt className="text-night/75">Available</dt>
        <dd className="font-medium">{donation.availability}</dd>
      </dl>
    </>
  )
}
