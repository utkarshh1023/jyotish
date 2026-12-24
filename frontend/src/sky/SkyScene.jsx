import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line, OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { NAKSHATRAS, PLANETS, SIGNS, name as label } from '../lib/jyotish'
import { grahas, orbits } from './positions'

// Night adds light to a dark ground. By day the same marks are drawn in ink, because added light cannot show on a pale one.
const NIGHT = { line: '#d6b36a', tag: '#efe3c6', name: '#d9d4ee', picked: '#fff', onPicked: '#1a1330', parts: ['#141b3d', '#251a5e'], part: 0.7, belt: '#cbb994', orbit: 0.3, ambient: 0.45, wheel: 1.1, lamp: 62 }
const DAY = { line: '#8a5206', tag: '#161a45', name: '#161a45', picked: '#161a45', onPicked: '#fff', parts: ['#ffffff', '#ccd8f6'], part: 0.72, belt: '#8a6a4c', orbit: 0.42, ambient: 1.5, wheel: 2, lamp: 48, day: true }
const Look = createContext(NIGHT)
const useLook = () => useContext(Look)
const rad = (d) => (d * Math.PI) / 180
const at = (lon, r, y = 0) => [Math.cos(rad(lon)) * r, y, -Math.sin(rad(lon)) * r]

const LOOK = {
  Sun: { r: 0.95, a: '#ffd98a', b: '#f08a2c' }, Mercury: { r: 0.17, a: '#a9a6a0', b: '#5f5a57', craters: 1 }, Venus: { r: 0.29, a: '#f1dcae', b: '#c79a5b', bands: 5 }, Earth: { r: 0.31, a: '#2f6fbf', b: '#e9f2f7', land: '#4f8a4c' },
  Moon: { r: 0.2, a: '#dcdbd6', b: '#8e8d8a', craters: 1 }, Mars: { r: 0.23, a: '#d4694a', b: '#7d3222', craters: 0.6 }, Jupiter: { r: 0.66, a: '#e6cda6', b: '#a5734c', bands: 13 }, Saturn: { r: 0.55, a: '#ead9ab', b: '#b99b66', bands: 9 },
  Rahu: { r: 0.24, a: '#4b3a86', b: '#19123a' }, Ketu: { r: 0.24, a: '#7a5a4a', b: '#2b1c17' },
}

/** Seamless value noise, painted once per planet. No image downloads. */
function surface(look, seed) {
  const w = 256, h = 128
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d'), img = g.createImageData(w, h)
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s) }
  const noise = (x, y, period) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), p = (n) => ((n % period) + period) % period
    return (hash(p(xi), yi) * (1 - s) + hash(p(xi + 1), yi) * s) * (1 - t) + (hash(p(xi), yi + 1) * (1 - s) + hash(p(xi + 1), yi + 1) * s) * t
  }
  const A = new THREE.Color(look.a), B = new THREE.Color(look.b), L = look.land && new THREE.Color(look.land), out = new THREE.Color()
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0, amp = 0.55, f = 6
    for (let o = 0; o < 4; o++) { n += amp * noise((x / w) * f, (y / h) * f, f); amp /= 2; f *= 2 }
    if (look.bands) out.lerpColors(A, B, 0.5 + 0.5 * Math.sin((y / h) * Math.PI * look.bands + n * 2.4))
    else if (L) { out.copy(n > 0.54 ? L : A); const pole = Math.abs(y / h - 0.5) * 2; if (pole > 0.86 || noise((x / w) * 9 + 3, (y / h) * 9, 9) > 0.8) out.lerp(B, 0.8) }
    else out.lerpColors(A, B, look.craters ? Math.min(1, Math.max(0, (n - 0.35) * 2 * look.craters + 0.15)) : n)
    const i = (y * w + x) * 4
    img.data[i] = out.r ** (1 / 2.2) * 255; img.data[i + 1] = out.g ** (1 / 2.2) * 255; img.data[i + 2] = out.b ** (1 / 2.2) * 255; img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  return t
}

function radial(stops) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  stops.forEach(([o, col]) => r.addColorStop(o, col))
  g.fillStyle = r
  g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

function Tag({ text, position, size = 0.42, color, opacity = 1 }) {
  const [map, ratio] = useMemo(() => {
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = '500 56px "Anek Devanagari Variable", sans-serif'
    g.font = font
    c.width = Math.ceil(g.measureText(text).width) + 24
    c.height = 84
    g.font = font
    g.textBaseline = 'middle'
    g.fillStyle = color
    g.fillText(text, 12, 44)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return [t, c.width / c.height]
  }, [text, color])
  useEffect(() => () => map.dispose(), [map])
  return <sprite position={position} scale={[size * ratio, size, 1]}><spriteMaterial map={map} transparent opacity={opacity} depthWrite={false} /></sprite>
}

const SUN = {
  vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
  fragmentShader: `uniform float t; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    float h(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float n(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
      return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
    void main(){ vec3 p = normalize(vP)*2.6; float w = fbm(p+vec3(0.,t*.06,0.)); float f = fbm(p*1.7+w*2.2-vec3(t*.05));
      vec3 c = mix(vec3(.72,.17,.02), vec3(1.,.55,.12), smoothstep(.25,.6,f)); c = mix(c, vec3(1.,.93,.66), smoothstep(.55,.82,f));
      float rim = 1.-max(dot(vN,vV),0.); c += vec3(1.,.5,.15)*pow(rim,2.2)*.75; gl_FragColor = vec4(pow(min(c, vec3(1.)), vec3(.9)), 1.); }`,
}
function SunBody({ r }) {
  const mat = useRef()
  const uniforms = useMemo(() => ({ t: { value: 0 } }), [])
  useFrame((_, dt) => { if (mat.current) mat.current.uniforms.t.value += Math.min(dt, 0.1) })
  return <mesh><sphereGeometry args={[r, 48, 32]} /><shaderMaterial ref={mat} uniforms={uniforms} {...SUN} /></mesh>
}

const AIR = { Earth: '#7db8ff', Venus: '#ffe2a8', Jupiter: '#f0c998', Saturn: '#f0dfb0', Mars: '#ff9a78' }
/** Thin glow at the limb, the way an atmosphere scatters light. */
function Air({ r, color }) {
  const uniforms = useMemo(() => ({ c: { value: new THREE.Color(color) } }), [color])
  return <mesh scale={1.14}><sphereGeometry args={[r, 32, 24]} /><shaderMaterial uniforms={uniforms} transparent depthWrite={false} side={THREE.BackSide} blending={THREE.AdditiveBlending}
    vertexShader="varying vec3 vN; varying vec3 vV; void main(){ vec4 m = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix*m; }"
    fragmentShader="uniform vec3 c; varying vec3 vN; varying vec3 vV; void main(){ float a = pow(max(0.,dot(-vN,vV))*1.9,3.); gl_FragColor = vec4(c, a*.55); }" /></mesh>
}

function Belt({ from, to, count }) {
  const ref = useRef(), { belt } = useLook()
  const points = useMemo(() => {
    const a = new Float32Array(count * 3)
    let seed = 7
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    for (let i = 0; i < count; i++) { const r = from + (to - from) * (rnd() + rnd()) / 2, k = rnd() * Math.PI * 2; a.set([Math.cos(k) * r, (rnd() - 0.5) * 0.18, Math.sin(k) * r], i * 3) }
    return a
  }, [from, to, count])
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * 0.012 })
  return <points ref={ref}><bufferGeometry><bufferAttribute attach="attributes-position" args={[points, 3]} /></bufferGeometry><pointsMaterial color={belt} size={0.035} transparent opacity={0.65} depthWrite={false} /></points>
}

function Globe({ name, position, scale = 1, spin = 0.15, onPick, active, title }) {
  const ref = useRef(), sky = useLook()
  const [hover, setHover] = useState(false)
  const look = LOOK[name], map = useMemo(() => surface(look, name.length * 3.7 + look.r), [look, name])
  useEffect(() => () => map.dispose(), [map])
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * spin })
  const on = hover || active
  return (
    <group position={position} scale={scale * (on ? 1.18 : 1)}
      onClick={onPick && ((e) => { e.stopPropagation(); onPick(name) })}
      onPointerOver={onPick && ((e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer' })}
      onPointerOut={onPick && (() => { setHover(false); document.body.style.cursor = '' })}>
      {name === 'Sun' ? <SunBody r={look.r} /> : <mesh ref={ref} rotation={[0.2, 0, 0.1]}>
        <sphereGeometry args={[look.r, 40, 28]} />
        <meshStandardMaterial map={map} roughness={0.9} emissive={on ? '#d6b36a' : '#000'} emissiveIntensity={on ? 0.25 : 0} />
      </mesh>}
      {AIR[name] && !sky.day && <Air r={look.r} color={AIR[name]} />}
      {name === 'Saturn' && <mesh rotation={[Math.PI / 2.3, 0.25, 0]}><ringGeometry args={[look.r * 1.35, look.r * 2.15, 64]} /><meshBasicMaterial color="#d9c591" side={THREE.DoubleSide} transparent opacity={0.55} /></mesh>}
      {onPick && <mesh visible={false}><sphereGeometry args={[Math.max(look.r * 1.6, 0.5), 8, 8]} /></mesh>}
      {title && <Tag text={title} position={[0, look.r + 0.4 / scale, 0]} size={0.46 / scale} color={on ? sky.picked : sky.name} />}
    </group>
  )
}

function Glow({ color, scale, opacity = 1, position }) {
  const { day } = useLook()
  const map = useMemo(() => radial([[0, color], [0.25, color.replace(/[\d.]+\)$/, '0.35)')], [1, day ? color.replace(/[\d.]+\)$/, '0)') : 'rgba(0,0,0,0)']]), [color, day])
  return <sprite scale={scale} position={position}><spriteMaterial map={map} blending={day ? THREE.NormalBlending : THREE.AdditiveBlending} transparent opacity={opacity} depthWrite={false} /></sprite>
}

const circle = (r, n = 160) => Array.from({ length: n + 1 }, (_, i) => at((i * 360) / n, r))

const RADIUS = [2.1, 3, 4, 5.1, 7, 9]
const YEAR = 365.25 * 864e5

/** The solar system with every planet at its true longitude. A change of date is played as motion through the days between. */
function Orbits({ date, onPick, active, lang, showNames, still }) {
  const sky = useLook()
  const list = useMemo(() => orbits(date), [date])
  const refs = useRef([]), shown = useRef(null), run = useRef(null)
  const place = (when) => orbits(new Date(when)).forEach((p, i) => refs.current[i]?.position.set(...at(p.longitude, RADIUS[i])))
  useEffect(() => {
    const to = date.getTime()
    if (still) { shown.current = to; place(to); return }
    // The first view arrives through the last ten months; later changes travel at most four years, so nothing blurs.
    let from = shown.current ?? to - YEAR * 0.85
    if (Math.abs(to - from) > YEAR * 4) from = to - Math.sign(to - from) * YEAR * 4
    run.current = { from, to, k: 0 }
  }, [date, still])
  useFrame((_, dt) => {
    const r = run.current
    if (!r) return
    r.k = Math.min(1, r.k + Math.min(dt, 0.05) / 3.2)
    const ease = 1 - (1 - r.k) ** 3
    shown.current = r.from + (r.to - r.from) * ease
    place(shown.current)
    if (r.k === 1) run.current = null
  })
  return (
    <group>
      <Globe name="Sun" onPick={onPick} active={active === 'Sun'} />
      <Glow color="rgba(255,176,84,0.95)" scale={7.5} />
      <Glow color="rgba(255,140,60,0.5)" scale={13} opacity={0.35} />
      <pointLight intensity={sky.lamp} decay={1.55} color="#ffe6bd" />
      <Belt from={5.65} to={6.3} count={900} />
      {list.map((p, i) => (
        <group key={p.name}>
          <Line points={circle(RADIUS[i])} color={sky.line} lineWidth={1} transparent opacity={sky.orbit} />
          <group ref={(g) => { refs.current[i] = g }}>
            <Globe name={p.name} position={[0, 0, 0]} onPick={p.name === 'Earth' ? undefined : onPick} active={active === p.name}
              title={showNames ? (p.name === 'Earth' ? (lang === 'hi' ? 'पृथ्वी' : 'Earth') : label(PLANETS[p.name], lang)) : undefined} />
          </group>
        </group>
      ))}
    </group>
  )
}

/** Earth at the centre, the sidereal zodiac around it, and the nine grahas in the signs they occupy. */
function Wheel({ date, mode, selected, onSelect, lang, firstSign = 0 }) {
  const sky = useLook()
  const list = useMemo(() => grahas(date), [date])
  const parts = mode === 'nakshatras' ? 27 : 12, step = 360 / parts, inner = 5.2, outer = 6.7
  const names = mode === 'nakshatras' ? NAKSHATRAS.map((n) => label(n, lang)) : mode === 'houses' ? Array.from({ length: 12 }, (_, i) => String(((i - firstSign + 12) % 12) + 1)) : SIGNS.map((s) => label(s, lang))
  const picked = mode === 'houses' && selected != null ? (selected + firstSign) % 12 : selected
  return (
    <group>
      <ambientLight intensity={sky.wheel} />
      <directionalLight position={[4, 8, 3]} intensity={2.2} color="#ffeccc" />
      <Globe name="Earth" />
      {[inner, outer].map((r) => <Line key={r} points={circle(r)} color={sky.line} lineWidth={1.2} transparent opacity={0.6} />)}
      {names.map((n, i) => {
        const on = mode !== 'planets' && picked === i
        return (
          <group key={i}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} onClick={(e) => { e.stopPropagation(); onSelect(mode === 'houses' ? (i - firstSign + 12) % 12 : i) }}>
              <ringGeometry args={[inner, outer, 12, 1, rad(i * step), rad(step)]} />
              <meshBasicMaterial toneMapped={!sky.day} color={on ? sky.line : sky.parts[i % 2]} side={THREE.DoubleSide} transparent opacity={on ? 0.85 : sky.part} />
            </mesh>
            <Line points={[at(i * step, inner), at(i * step, outer)]} color={sky.line} lineWidth={1} transparent opacity={0.5} />
            {(parts === 12 || on || i % 3 === 0) && <Tag text={n} position={at((i + 0.5) * step, parts === 12 ? 5.95 : 7.4, 0.25)} size={parts === 12 ? 0.6 : 0.52} color={on && parts === 12 ? sky.onPicked : sky.tag} />}
          </group>
        )
      })}
      {list.map((p, i) => {
        const r = 1.6 + (i % 5) * 0.72
        const on = mode === 'planets' && selected === p.name
        return (
          <group key={p.name}>
            {(mode === 'planets' || on) && <Line points={[at(p.longitude, 0.4), at(p.longitude, inner)]} color={on ? sky.picked : PLANETS[p.name].color} lineWidth={on ? 2 : 1} transparent opacity={on ? 0.9 : 0.3} />}
            <Globe name={p.name} position={at(p.longitude, r)} scale={p.name === 'Sun' ? 0.36 : p.name === 'Jupiter' || p.name === 'Saturn' ? 0.6 : 1.1} active={on} onPick={mode === 'planets' ? onSelect : undefined} title={mode === 'planets' ? label(PLANETS[p.name], lang) : undefined} />
          </group>
        )
      })}
    </group>
  )
}

function Parallax({ enabled, children }) {
  const ref = useRef()
  useFrame(({ pointer }, dt) => {
    if (!enabled || !ref.current) return
    const k = Math.min(1, dt * 2)
    ref.current.rotation.y += (pointer.x * 0.12 - ref.current.rotation.y) * k
    ref.current.rotation.x += (-pointer.y * 0.06 - ref.current.rotation.x) * k
  })
  return <group ref={ref}>{children}</group>
}

function Frame({ hero }) {
  const { camera, size, invalidate } = useThree()
  useEffect(() => {
    const narrow = size.width / size.height < 1
    if (hero) camera.position.set(0, narrow ? 11 : 6.4, narrow ? 17 : 15)
    else camera.position.set(0, narrow ? 17 : 14.5, narrow ? 14 : 11)
    camera.lookAt(0, 0, 0)
    // On wide screens the headline sits on the left, so the system is framed to the right of it.
    if (hero && !narrow) camera.setViewOffset(size.width, size.height, -size.width * 0.23, 0, size.width, size.height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size, hero, invalidate])
  return null
}

export default function SkyScene({ mode = 'orbits', date, selected, onSelect = () => {}, lang = 'en', hero = false, still = false, firstSign, showNames = false, light = false }) {
  const box = useRef()
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(box.current)
    return () => { io.disconnect(); document.body.style.cursor = '' }
  }, [])
  const small = window.innerWidth < 768, sky = light ? DAY : NIGHT
  return (
    <div ref={box} className="h-full w-full">
      <Canvas dpr={[1, small ? 1.5 : 1.75]} camera={{ fov: 42, near: 0.1, far: 200 }} frameloop={!visible ? 'never' : still ? 'demand' : 'always'} gl={{ antialias: !small, powerPreference: 'low-power' }} aria-hidden="true">
        <Frame hero={hero} />
        <Look.Provider value={sky}>
        {!light && <>
          <Stars radius={60} depth={40} count={small ? 1500 : 5200} factor={3.4} saturation={0.4} fade speed={still ? 0 : 0.6} />
          <Glow color="rgba(109,70,200,0.55)" scale={60} position={[-26, 6, -45]} opacity={0.55} />
          <Glow color="rgba(40,80,190,0.5)" scale={52} position={[28, -10, -48]} opacity={0.5} />
          <Glow color="rgba(200,130,120,0.4)" scale={26} position={[12, 16, -50]} opacity={0.35} />
        </>}
        <Parallax enabled={hero && !still}>
          {mode === 'orbits' ? <><ambientLight intensity={sky.ambient} /><Orbits date={date} onPick={hero ? undefined : onSelect} active={selected} lang={lang} showNames={showNames} still={still} /></>
            : <Wheel date={date} mode={mode} selected={selected} onSelect={onSelect} lang={lang} firstSign={firstSign} />}
        </Parallax>
        </Look.Provider>
        {!hero && <OrbitControls enablePan={false} enableZoom={false} minPolarAngle={0.2} maxPolarAngle={1.25} autoRotate={!still && selected == null} autoRotateSpeed={0.35} />}
      </Canvas>
    </div>
  )
}
