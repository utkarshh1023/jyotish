import { useEffect, useRef } from 'react'
import map from '../art/moonmap.webp'
import { onView } from './motion'

const N = typeof window !== 'undefined' && window.innerWidth < 768 ? 420 : 640
/** The near side of the Moon, lit from where the Sun stands tonight. `apart` is the Moon's angle ahead of the Sun, in degrees. */
export default function MoonFace({ apart, label, className }) {
  const ref = useRef(), k = Math.round(apart)
  useEffect(() => {
    let on = true
    const img = new Image()
    img.onload = () => {
      if (!on || !ref.current) return
      const g = ref.current.getContext('2d', { willReadFrequently: true })
      g.drawImage(img, 0, 0, N, N)
      const d = g.getImageData(0, 0, N, N), p = d.data, a = (k * Math.PI) / 180
      // Seen from Earth, a growing Moon is lit on its right side.
      const lx = Math.sin(a), lz = -Math.cos(a), full = (1 - Math.cos(a)) / 2, soft = 0.62 + 0.3 * (1 - full)
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = (y * N + x) * 4, X = ((x + 0.5) / N) * 2 - 1, Y = 1 - ((y + 0.5) / N) * 2, r = X * X + Y * Y
        if (r >= 1) { p[i + 3] = 0; continue }
        const Z = Math.sqrt(1 - r), nx = X - (p[i] / 255 - 0.5) * 0.385, ny = Y - (p[i + 1] / 255 - 0.5) * 0.385, len = Math.hypot(nx, ny, Z)
        const light = Math.max(0, (nx * lx + Z * lz) / len) ** soft, tone = p[i + 2] * light * 1.12, dark = (p[i + 2] / 255) * 9 // earthshine keeps the dark side just visible
        p[i] = tone + dark; p[i + 1] = tone * 0.985 + dark * 1.05; p[i + 2] = tone * 0.94 + dark * 1.8
        p[i + 3] = Math.min(1, (1 - Math.sqrt(r)) * N * 0.5) * 255
      }
      g.putImageData(d, 0, 0)
    }
    const stop = onView(ref.current, () => { img.src = map }, '200px 0px') // half a million pixels are not worked out before anyone looks
    return () => { on = false; stop() }
  }, [k])
  return <canvas ref={ref} width={N} height={N} role="img" aria-label={label} className={className} />
}
