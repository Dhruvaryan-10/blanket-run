import { useState } from 'react'
import { listDonations, updateStatus, useLive } from '../api'
import type { Donation, Status } from '../api'
import { Arrow, Details, StatusBadge } from '../components'

const TABS: { status: Status; label: string; empty: string }[] = [
  { status: 'Matched', label: 'To pick up', empty: 'Nothing is waiting for pickup. New donations show up here on their own.' },
  { status: 'In transit', label: 'On the way', empty: 'Nothing is on the way. Accept a pickup to get started.' },
  { status: 'Delivered', label: 'Delivered', empty: 'No deliveries yet. The first one will show up here.' },
]
const ACTIONS: Partial<Record<Status, { label: string; next: Status; done: string }>> = {
  Matched: { label: 'Accept pickup', next: 'In transit', done: 'Pickup accepted. Find it under On the way.' },
  'In transit': { label: 'Mark delivered', next: 'Delivered', done: 'Marked delivered. Thank you for keeping someone warm.' },
}
const posted = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export default function Volunteer() {
  const { data, error, refresh } = useLive(listDonations)
  const [status, setStatus] = useState<Status>('Matched')
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState({ text: '', failed: false })

  async function act(donation: Donation) {
    const action = ACTIONS[donation.status]!
    setBusyId(donation.id)
    setNotice({ text: '', failed: false })
    try {
      await updateStatus(donation.id, action.next)
      setNotice({ text: action.done, failed: false })
    } catch (e) {
      setNotice({ text: (e as Error).message, failed: true })
    }
    await refresh()
    setBusyId('')
  }

  const tab = TABS.find((t) => t.status === status)!
  const shown = data?.filter((d) => d.status === status)

  return (
    <div className="lines px-5 pt-32 sm:pt-40">
     <div className="mx-auto max-w-6xl">
      <p className="label text-ember">/volunteer/</p>
      <h1 className="mt-5 text-5xl sm:text-7xl">Tonight’s <em>pickups</em></h1>
      <p className="mt-5 max-w-lg text-xl">Pick a donation near you, collect it and drop it at the shelter shown.</p>

      <div role="group" aria-label="Filter donations" className="mt-10 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.status}
            aria-pressed={t.status === status}
            onClick={() => setStatus(t.status)}
            className={`min-h-11 cursor-pointer rounded-md border px-4 text-base font-medium ${t.status === status ? 'border-night bg-night text-wool' : 'border-night/50 hover:bg-wool'}`}
          >
            {t.label}{data && ` (${data.filter((d) => d.status === t.status).length})`}
          </button>
        ))}
      </div>

      <p role="status" className={notice.text ? `mt-5 rounded-md border px-4 py-3 ${notice.failed ? 'border-ember bg-wool' : 'border-emerald-800 bg-emerald-100'}` : 'sr-only'}>
        {notice.text}
      </p>
      {error && (
        <div role="alert" className="mt-5 flex flex-wrap items-center gap-4 rounded-md border border-ember bg-wool px-4 py-3">
          {error}
          <button className="btn btn-night" onClick={refresh}>Try again</button>
        </div>
      )}

      {!data && !error && (
        <div role="status" className="mt-6 grid gap-5 md:grid-cols-2">
          <span className="sr-only">Loading donations</span>
          {[1, 2].map((i) => <div key={i} className="h-96 animate-pulse rounded-xl bg-wool motion-reduce:animate-none" />)}
        </div>
      )}
      {shown?.length === 0 && <p className="card mt-6 p-8">{tab.empty}</p>}

      <ul className="mt-6 grid gap-5 md:grid-cols-2">
        {shown?.map((donation) => {
          const action = ACTIONS[donation.status]
          return (
            <li key={donation.id} className="card flex flex-col p-2.5">
             <div className="flex-1 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <StatusBadge status={donation.status} />
                <time dateTime={donation.created_at} className="text-base text-night/75">
                  Posted {posted.format(new Date(donation.created_at))}
                </time>
              </div>
              <Details donation={donation} />
              <Progress status={donation.status} />
             </div>
             <div className="halftone flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-lg p-5 text-wool">
              <div>
                <p className="text-base text-ice">Deliver to</p>
                <h2 className="mt-1 font-serif text-3xl font-normal">{donation.shelter?.name}</h2>
                <p className="text-base text-ice">{donation.shelter?.area}, {donation.shelter?.city}</p>
              </div>
              {action && (
                <button className="btn btn-amber w-full sm:w-auto" disabled={busyId !== ''} onClick={() => act(donation)}>
                  {busyId === donation.id ? 'Saving…' : action.label} <Arrow />
                </button>
              )}
             </div>
            </li>
          )
        })}
      </ul>
     </div>
    </div>
  )
}

/** How far along the pickup is; the status badge says the same in words. */
function Progress({ status }: { status: Status }) {
  const reached = TABS.findIndex((t) => t.status === status)
  return (
    <div aria-hidden className="mt-6 grid grid-cols-3 gap-1.5">
      {TABS.map((t, i) => <span key={t.status} className={`h-1.5 rounded-xs ${i <= reached ? 'bg-ember' : 'bg-night/15'}`} />)}
    </div>
  )
}
