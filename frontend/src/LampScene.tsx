import { useEffect, useRef } from 'react'

const PX = 3 // size of one dither dot, in CSS pixels
const COLD = ['0b1638', '13235a', '1f3a8f', '4563bd', '93aaea', 'e6edfd'].map(rgb)
const WARM = ['0b1638', '33264a', '8a4b1f', 'd98516', 'f8bd55', 'fff0c8'].map(rgb)

function rgb(hex: string) {
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

// Ordered 8x8 Bayer thresholds, 0..1
const BAYER = Array.from({ length: 64 }, (_, i) => {
  const x = i % 8
  const y = i >> 3
  let v = 0
  for (let bit = 0; bit < 3; bit++) v = v * 4 + ((((x ^ y) >> bit) & 1) * 2 + ((y >> bit) & 1))
  return (v + 0.5) / 64
})

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

function noise(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = hash(ix, iy) * (1 - sx) + hash(ix + 1, iy) * sx
  const bottom = hash(ix, iy + 1) * (1 - sx) + hash(ix + 1, iy + 1) * sx
  return top * (1 - sy) + bottom * sy
}

/** Paints wind curling around the lamp, dithered down to a few blues and ambers. */
function paintSky(canvas: HTMLCanvasElement, width: number, height: number, lampX: number, lampY: number) {
  const w = (canvas.width = Math.ceil(width / PX))
  const h = (canvas.height = Math.ceil(height / PX))
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(w, h)
  const wide = width > 768

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cx = x * PX
      const cy = y * PX
      const d = Math.hypot(cx - lampX, cy - lampY) * (wide ? 1 : 1.9) // smaller glow on phones, clear of the text
      const glow = Math.exp(-d / 110) + 0.42 * Math.exp(-d / 330)
      const drift = noise(cx / 420, cy / 260) + 0.4 * noise(cx / 150 + 9, cy / 110)
      const wind = 0.5 + 0.5 * Math.sin((cy / 210 + drift * 2.6 + Math.log(d + 80) * 0.7) * 7)
      // Keep the sky quiet behind the headline
      const quiet = wide ? Math.min(1, Math.max(0.35, (cx / width - 0.2) * 2)) : 0.6
      let light = (0.06 + 0.12 * (y / h) + wind * wind * 0.3) * quiet + glow * (0.55 + 0.35 * wind)

      const ground = height - 64 - 22 * Math.sin(cx / 310 + 1) - 10 * Math.sin(cx / 120)
      if (cy > ground) light = 0.5 + 0.35 * glow + 0.5 * Math.exp(-Math.abs(cx - lampX) / 260) - (cy - ground) / 260

      const threshold = BAYER[(y & 7) * 8 + (x & 7)]
      const ramp = Math.exp(-d / 260) * 1.25 > BAYER[((y + 3) & 7) * 8 + ((x + 5) & 7)] ? WARM : COLD
      const colour = ramp[Math.max(0, Math.min(5, Math.floor(light * 5 + threshold)))]
      const i = (y * w + x) * 4
      image.data[i] = colour[0]
      image.data[i + 1] = colour[1]
      image.data[i + 2] = colour[2]
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
}

export default function LampScene() {
  const wrap = useRef<HTMLDivElement>(null)
  const sky = useRef<HTMLCanvasElement>(null)
  const snow = useRef<HTMLCanvasElement>(null)
  const bulb = useRef<SVGCircleElement>(null)

  useEffect(() => {
    const box = wrap.current!
    const ctx = snow.current!.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0
    let height = 0
    let lampX = 0
    let lampY = 0
    let frame = 0
    let last = 0
    let visible = true
    const flakes = Array.from({ length: 130 }, () => ({
      x: Math.random(), y: Math.random(), size: Math.random() < 0.25 ? 3 : 2, speed: 0.5 + Math.random(),
    }))

    function drawSnow(time: number) {
      const dt = Math.min(0.05, (time - last) / 1000)
      last = time
      ctx.clearRect(0, 0, width, height)
      for (const f of flakes) {
        const gust = 50 + 45 * Math.sin(f.y * 7 + time / 1900)
        f.x = (f.x + (gust * f.speed * dt) / width) % 1
        f.y = (f.y + (46 * f.speed * dt) / height) % 1
        const x = f.x * width
        const y = f.y * height
        const near = Math.hypot(x - lampX, y - lampY) < 240
        ctx.fillStyle = near ? 'rgb(255 236 190 / .95)' : 'rgb(214 225 255 / .6)'
        ctx.fillRect(x, y, f.size, f.size)
      }
      if (!still.matches && visible) frame = requestAnimationFrame(drawSnow)
    }
    function restart() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame((time) => {
        last = time
        drawSnow(time)
      })
    }

    const resize = new ResizeObserver(() => {
      const r = box.getBoundingClientRect()
      const b = bulb.current!.getBoundingClientRect()
      width = snow.current!.width = Math.round(r.width)
      height = snow.current!.height = Math.round(r.height)
      lampX = b.x + b.width / 2 - r.x
      lampY = b.y + b.height / 2 - r.y
      paintSky(sky.current!, width, height, lampX, lampY)
      restart()
    })
    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible && width) restart()
    })
    resize.observe(box)
    onScreen.observe(box)
    still.addEventListener('change', restart)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      onScreen.disconnect()
      still.removeEventListener('change', restart)
    }
  }, [])

  return (
    <div ref={wrap} aria-hidden className="absolute inset-0 overflow-hidden">
      <canvas ref={sky} className="absolute inset-0 size-full [image-rendering:pixelated]" />
      <svg
        viewBox="0 0 160 560"
        className="absolute right-2 bottom-5 h-72 md:right-[14%] md:h-[76%]"
        fill="#060c22"
      >
        <path d="M68 12h24l4 14H64zM77 0h6v14h-6zM46 44l18-20h32l18 20zM52 46h56l-12 82H64z" />
        <path d="M60 52h40l-9 70H69z" fill="#ffdf95" />
        <circle ref={bulb} cx="80" cy="90" r="13" fill="#fffaf0" />
        <path d="M78 50h4v76h-4zM60 128h40v8H60zM70 136h20l-5 22h-10zM74 156h12v330H74zM38 176h84v6H38zM66 250h28v7H66zM66 262h28v4H66zM68 470h24l6 50H62zM54 518h52v42H54z" />
        <path d="M38 173c-9 0-9 14 0 14M122 173c9 0 9 14 0 14" fill="none" stroke="#060c22" strokeWidth="5" />
        <path d="M84 158v312M90 474l5 44" stroke="#f5a524" strokeWidth="1.5" opacity=".7" />
      </svg>
      <canvas ref={snow} className="absolute inset-0 size-full" />
    </div>
  )
}
