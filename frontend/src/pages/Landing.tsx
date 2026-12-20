import { Link } from 'react-router'
import { getStats, useLive } from '../api'
import { Arrow, CountUp, StatusBadge } from '../components'
import LampScene from '../LampScene'

const SOURCE =
  'https://nhrc.nic.in/media/press-release/nhrc,-india-urges-19-states-and-4-ut-administrations-to-take-preventive-measures-to-protect-homeless-and-vulnerable-people-from-cold-waves-during-the-winter'

const STEPS = [
  ['Say what you have', 'Write it the way you would text a friend, in English or Hinglish.'],
  ['We find a shelter', 'An AI agent reads your message and matches it to a nearby shelter or drop point.'],
  ['A volunteer delivers it', 'They accept the pickup, take it over and mark it delivered.'],
]

export default function Landing() {
  const { data, error } = useLive(getStats)
  const stats = [
    [data?.blankets_delivered, 'blankets delivered'],
    [data?.donations_matched, 'donations matched'],
    [data?.shelters_served, 'shelters served'],
  ] as const

  return (
    <>
      <section className="on-night relative flex min-h-[max(44rem,94svh)] bg-night text-wool">
        <LampScene />
        <div className="relative mx-auto flex w-full max-w-[74.5rem] flex-col px-5 pt-32 pb-80 md:justify-center md:pt-28 md:pb-24">
          <h1 className="focus-in max-w-xl text-[clamp(3.25rem,8vw,6rem)] leading-[1.02]">
            Warmth, <em>matched</em> in minutes.
          </h1>
          <p className="mt-6 max-w-md text-xl text-wool">
            Tell us what you can spare. An AI agent finds a shelter nearby, and a volunteer takes it there.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/donate" className="btn btn-amber">Donate warmth <Arrow /></Link>
            <Link to="/volunteer" className="btn btn-wool">Volunteer <Arrow /></Link>
          </div>
        </div>
      </section>

      <section className="lines px-5 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl">
          <p className="label text-ember">/impact/</p>
          <h2 className="mt-5 max-w-4xl text-4xl sm:text-6xl">
            Cold exposure killed 3,639 people in India between 2019 and 2023.{' '}
            <span className="text-night/65">Many homes have a blanket to spare.</span>
          </h2>
          <a href={SOURCE} target="_blank" rel="noreferrer" className="mt-5 inline-block text-base underline underline-offset-4 hover:text-ember">
            Source: NHRC, citing NCRB
          </a>

          <dl className="mt-14 grid divide-y divide-night/25 border-y border-night/25 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {stats.map(([value, label]) => (
              <div key={label} className="flex flex-col-reverse py-7 sm:px-8 sm:first:pl-0">
                <dt>{label}</dt>
                <dd className="text-7xl leading-none font-medium tracking-tighter sm:text-8xl">
                  {value === undefined ? <span className="text-night/40">–</span> : <CountUp value={value} />}
                </dd>
              </div>
            ))}
          </dl>
          {error && !data && <p role="alert" className="mt-4 rounded-md border border-ember bg-wool px-4 py-3">{error}</p>}
        </div>
      </section>

      <section className="px-3 sm:px-5">
        <div className="on-night mx-auto grid max-w-6xl gap-10 rounded-2xl bg-night p-3 text-wool sm:p-5 lg:grid-cols-2 lg:gap-14">
          <div className="lines flex items-center justify-center rounded-xl bg-sand p-3 text-night sm:p-8">
            <FlowDiagram />
          </div>
          <div className="px-3 pb-8 lg:py-12 lg:pr-10 lg:pl-0">
            <p className="label text-amber">/how-it-works/</p>
            <h2 className="mt-5 text-4xl sm:text-5xl">From your <em>cupboard</em> to a shelter</h2>
            <ol className="mt-8 divide-y divide-wool/20">
              {STEPS.map(([title, body], i) => (
                <li key={title} className="flex gap-6 py-5">
                  <span aria-hidden className="font-serif text-4xl leading-none text-amber italic">{i + 1}</span>
                  <div>
                    <h3 className="text-xl">{title}</h3>
                    <p className="mt-1.5 text-base text-ice">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="lines px-5 pt-20 sm:pt-28">
        <div className="mx-auto max-w-6xl">
          <p className="label text-ember">/what-it-does/</p>
          <h2 className="mt-5 max-w-3xl text-4xl sm:text-6xl">
            No forms to fill. <span className="text-night/65">Just say it, and it gets there.</span>
          </h2>
          <ul className="mt-12 grid gap-5 md:grid-cols-3">
            <Feature title="Reads how you write" body="Hinglish works too. Kambal becomes blankets, and kal subah becomes tomorrow morning.">
              <p className="rounded-md rounded-bl-none bg-wool p-3">
                Mere paas <Mark>15 kambal</Mark> hain, <Mark>Charbagh Lucknow</Mark> mein, <Mark>kal subah</Mark> le jaiye
              </p>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 rounded-md bg-night p-3 text-wool">
                <dt className="text-ice">Items</dt><dd>15 blankets</dd>
                <dt className="text-ice">Area</dt><dd>Charbagh, Lucknow</dd>
                <dt className="text-ice">When</dt><dd>Tomorrow morning</dd>
              </dl>
            </Feature>
            <Feature title="Picks a shelter, says why" body="You see where your donation is going and the reason it was chosen.">
              <div className="rounded-md bg-wool p-4">
                <p className="text-night/75">Going to</p>
                <p className="font-serif text-3xl leading-tight">Nawabi Rain Basera</p>
                <p className="mt-3 border-l-2 border-amber pl-3">It covers Charbagh, the area you are donating from.</p>
              </div>
            </Feature>
            <Feature title="Follows it to the door" body="One volunteer claims each pickup, so two people never make the same trip.">
              <ul className="space-y-2">
                {(['Matched', 'In transit', 'Delivered'] as const).map((status, i) => (
                  <li key={status} className="flex items-center justify-between rounded-md bg-wool p-3">
                    {['Shelter found', 'Pickup accepted', 'Dropped off'][i]} <StatusBadge status={status} />
                  </li>
                ))}
              </ul>
            </Feature>
          </ul>
        </div>
      </section>
    </>
  )
}

function Mark({ children }: { children: string }) {
  return <mark className="rounded-xs bg-amber/45 px-0.5 text-night">{children}</mark>
}

function Feature({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <li className="card flex flex-col p-2.5">
      <div aria-hidden className="halftone flex min-h-68 flex-col justify-center overflow-hidden rounded-lg p-5 text-base leading-snug">
        {children}
      </div>
      <div className="px-3 pt-5 pb-4">
        <h3 className="text-2xl">{title}</h3>
        <p className="mt-2 text-base text-night/80">{body}</p>
      </div>
    </li>
  )
}

/** Decorative: the numbered steps beside it say the same thing in text. */
function FlowDiagram() {
  return (
    <svg viewBox="0 0 360 430" className="w-full max-w-md" aria-hidden fontSize="15" fill="#0b1638">
      <g fill="none" stroke="#1f3a8f" strokeWidth="2">
        <path className="flow-line" d="M96 84v34q0 14 14 14h110q14 0 14 14v12" />
        <path className="flow-line" d="M234 216v22q0 14-14 14H120q-14 0-14 14v14" />
        <path className="flow-line" d="M106 338v22q0 14 14 14h66" />
      </g>

      <rect x="10" y="22" width="212" height="62" rx="8" fill="#fbf6ea" stroke="#0b1638" strokeOpacity=".25" />
      <text x="26" y="48">10 blankets, 5 jackets</text>
      <text x="26" y="69" fillOpacity=".75">Sector 62, Noida</text>

      <rect x="150" y="158" width="168" height="58" rx="8" fill="#0b1638" />
      <path d="M176 173l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#f5a524" />
      <text x="202" y="193" fill="#fbf6ea" fontSize="17">AI agent</text>

      <rect x="20" y="280" width="186" height="58" rx="8" fill="#f5a524" />
      <path d="M36 314v-14l12-9 12 9v14h-8v-9h-8v9z" />
      <text x="72" y="305">Saanjh Shelter</text>
      <text x="72" y="324">Sector 62</text>

      <rect x="186" y="350" width="150" height="48" rx="8" fill="#fbf6ea" stroke="#0b1638" strokeOpacity=".25" />
      <circle cx="208" cy="374" r="8" fill="#065f46" />
      <path d="M204 374l3 3 5-6" fill="none" stroke="#fff" strokeWidth="2" />
      <text x="226" y="379">Delivered</text>

      <Cursor x={196} y={72} name="Donor" width={62} fill="#95450b" />
      <Cursor x={258} y={392} name="Volunteer" width={84} fill="#1f3a8f" />

      <path d="M226 262h112q8 0 8 8v24q0 8-8 8H244l-14 11v-11h-4q-8 0-8-8v-24q0-8 8-8z" fill="#fff" stroke="#0b1638" strokeOpacity=".25" />
      <text x="230" y="288">Kambal mil gaya!</text>
    </svg>
  )
}

function Cursor({ x, y, name, width, fill }: { x: number; y: number; name: string; width: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0l5 17 4-7 8-3z" fill={fill} stroke="#fff" strokeWidth="1.5" />
      <rect x="13" y="13" width={width} height="24" rx="12" fill={fill} />
      <text x={13 + width / 2} y="30" textAnchor="middle" fill="#fff" fontSize="14">{name}</text>
    </g>
  )
}
