import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { createDonation } from '../api'
import type { Donation } from '../api'
import { Arrow, Details, StatusBadge } from '../components'

const EXAMPLES = [
  'I have 10 blankets and 5 jackets in Sector 62 Noida, free after 6pm today',
  'Mere paas 15 kambal hain, Charbagh Lucknow mein, kal subah le jaiye',
  '20 food packets and 8 shawls near Lajpat Nagar, Delhi. Pick up before 9pm tonight',
]

export default function Donate() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [donation, setDonation] = useState<Donation>()

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      setDonation(await createDonation(text))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (donation)
    return <Result donation={donation} onReset={() => { setDonation(undefined); setText('') }} />

  return (
    <div className="lines px-5 pt-32 sm:pt-40">
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
        <div>
          <p className="label text-ember">/donate/</p>
          <h1 className="mt-5 text-5xl sm:text-7xl">What can you <em>give?</em></h1>
          <p className="mt-5 max-w-md text-xl">Tell us what you have, your area and city, and when you're free.</p>
        </div>

        <div>
          <form onSubmit={submit} className="halftone rounded-xl p-2.5">
            <div className="rounded-lg bg-wool p-5 sm:p-7">
              <label htmlFor="text" className="font-medium">Your donation</label>
              <textarea
                id="text"
                required
                rows={5}
                maxLength={500}
                value={text}
                disabled={busy}
                onChange={(e) => setText(e.target.value)}
                placeholder={`For example: ${EXAMPLES[0]}`}
                aria-describedby="privacy"
                className="mt-2 block w-full resize-y rounded-md border border-night/60 bg-white p-4 text-xl leading-snug placeholder:text-night/65 disabled:opacity-60"
              />
              <p id="privacy" className="mt-2 text-base text-night/75">
                Your post is public, so leave out phone numbers and your full address.
              </p>

              {error && (
                <p role="alert" className="mt-4 rounded-md border border-ember bg-amber/20 px-4 py-3">{error}</p>
              )}

              <button className="btn btn-night mt-5 w-full sm:w-auto" disabled={busy || !text.trim()}>
                {busy ? 'Finding a shelter…' : 'Find a shelter'} <Arrow />
              </button>
              <p role="status" className={busy ? 'mt-4 text-base' : 'sr-only'}>
                {busy && 'Reading your message and checking nearby shelters. This can take up to 20 seconds.'}
              </p>
              {busy && (
                <svg viewBox="0 0 400 8" preserveAspectRatio="none" className="mt-3 h-2 w-full" aria-hidden>
                  <path className="flow-line" d="M0 4h400" stroke="#95450b" strokeWidth="3" />
                </svg>
              )}
            </div>
          </form>

          {!busy && (
            <div className="mt-8">
              <h2 className="text-xl">Try an example</h2>
              <ul className="mt-3 divide-y divide-night/20 border-y border-night/20">
                {EXAMPLES.map((example) => (
                  <li key={example}>
                    <button
                      type="button"
                      onClick={() => setText(example)}
                      className="min-h-12 w-full cursor-pointer px-2 py-3 text-left text-base leading-snug hover:bg-wool"
                    >
                      {example}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Result({ donation, onReset }: { donation: Donation; onReset: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
    window.scrollTo(0, 0)
  }, [])
  const { shelter } = donation

  return (
    <div className="lines px-5 pt-32 sm:pt-40">
      <div className="mx-auto max-w-5xl">
        <p className="label text-ember">{shelter ? '/matched/' : '/saved/'}</p>
        <h1 ref={heading} tabIndex={-1} className="focus-in mt-5 max-w-3xl text-5xl outline-none sm:text-7xl">
          {shelter ? <>We found your donation <em>a home</em></> : `No drop point near ${donation.city} yet`}
        </h1>

        <article className="halftone mt-10 grid gap-2.5 rounded-xl p-2.5 md:grid-cols-2">
          <div className="rounded-lg bg-wool p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl">Your donation</h2>
              <StatusBadge status={donation.status} />
            </div>
            <Details donation={donation} />
          </div>
          {shelter ? (
            <div className="relative flex flex-col rounded-lg bg-night p-6 text-wool sm:p-8">
              <svg viewBox="0 0 40 40" className="absolute -top-5 left-8 size-10 rotate-90 md:top-8 md:-left-6 md:rotate-0" aria-hidden>
                <rect width="40" height="40" rx="6" fill="#f5a524" />
                <path d="M11 20h17M22 13l7 7-7 7" fill="none" stroke="#0b1638" strokeWidth="2.5" />
              </svg>
              <p className="text-ice">Going to</p>
              <h2 className="mt-2 font-serif text-5xl font-normal">{shelter.name}</h2>
              <p className="mt-2 text-ice">{shelter.type} in {shelter.area}, {shelter.city}</p>
              <p className="mt-8 border-l-2 border-amber pl-4 text-xl leading-snug">{donation.reason}</p>
            </div>
          ) : (
            <p className="rounded-lg bg-night p-6 text-wool sm:p-8">
              We saved your post, but we only have drop points in Delhi, Noida, Gurugram, Lucknow and Chandigarh right now.
            </p>
          )}
        </article>
        <p className="mt-4 text-base text-night/75">
          {donation.parsed_by === 'agent' ? 'Read and matched by our AI agent.' : 'The AI agent didn’t respond, so our backup matcher handled this one.'}
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          {shelter && <Link to="/volunteer" className="btn btn-night">See it on the volunteer board <Arrow /></Link>}
          <button className="btn btn-line" onClick={onReset}>Donate something else</button>
        </div>
      </div>
    </div>
  )
}
