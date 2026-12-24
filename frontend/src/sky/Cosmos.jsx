/* eslint-disable react-hooks/immutability -- uniforms and buffers are changed every frame on purpose; React never renders them */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { PLANETS, name as label } from '../lib/jyotish'
import { grahas, lagna } from './positions'
import { FIGURES, GLYPHS } from './zodiac'
import goldMap from '../art/matcap.webp'

const D = Math.PI / 180
const at = (lon, r, y = 0) => [Math.cos(lon * D) * r, y, -Math.sin(lon * D) * r]
const clamp = (x) => Math.min(1, Math.max(0, x))
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
const ORB = 6.2 // radius of the celestial sphere
const HALF = 2 // half the side of the Kundli

// At night light is added to a dark ground; by day the same marks are drawn in ink, because added light cannot show on a pale one.
const NIGHT = { line: '#d6b36a', star: '#ffffff', figure: '#a78bfa', tag: '#efe3c6', glyph: '#d6b36a', link: '#a78bfa', dust: '#bfb2ff', amb: 0.1, blend: THREE.AdditiveBlending }
const DAY = { line: '#855a0c', star: '#1f1b5e', figure: '#5a35c4', tag: '#14183a', glyph: '#855a0c', link: '#5a35c4', dust: '#8a6a4c', amb: 0.62, blend: THREE.NormalBlending, day: true }

const NOISE = `
float hash(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<OCT;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }`

/** kind: 0 rock, 1 gas bands, 2 star, 3 shadow node */
const BODY = {
  Sun: { r: 0.52, kind: 2, a: '#ffb347', b: '#ff6a1a', c: '#fff1c2', air: '#ffb765' }, Moon: { r: 0.27, kind: 0, a: '#dedcd6', b: '#6f6e73', c: '#f6f4ee', air: '#aab4d8' }, Mars: { r: 0.23, kind: 0, a: '#d8653f', b: '#6d2617', c: '#f0b08a', air: '#ff8a66' },
  Mercury: { r: 0.17, kind: 0, a: '#b9a88e', b: '#4e463f', c: '#e8dcc6', air: '#cbbfa6' }, Jupiter: { r: 0.52, kind: 1, bands: 15, a: '#ecd6b2', b: '#a5663c', c: '#fff4de', air: '#f3c893' }, Venus: { r: 0.3, kind: 1, bands: 4, a: '#f4dfae', b: '#cf9a56', c: '#fffbe9', air: '#ffe2a0' },
  Saturn: { r: 0.4, kind: 1, bands: 9, a: '#ead6a3', b: '#b08d57', c: '#fff3d2', air: '#f2dda4', ring: true }, Rahu: { r: 0.2, kind: 3, a: '#4a2fa0', b: '#0d0820', c: '#a78bfa', air: '#8f6bff' }, Ketu: { r: 0.2, kind: 3, a: '#8a4a2c', b: '#170a06', c: '#ffb27a', air: '#ff8c4f' },
}
const PLANET_V = 'varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP = normalize(position); vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }'
const PLANET_F = `${NOISE}
uniform vec3 a; uniform vec3 b; uniform vec3 c; uniform vec3 air; uniform vec3 sun; uniform float kind; uniform float bands; uniform float seed; uniform float t; uniform float amb; uniform float hot;
varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main(){
  vec3 p = vP + seed; vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(sun - vW);
  float rim = 1. - max(dot(N,V), 0.); vec3 col;
  if (kind < .5) { float n = fbm(p*2.6); float m = fbm(p*7. + n*2.); float crater = smoothstep(.62,.66,noise(p*6.5)) * .5; col = mix(b, a, smoothstep(.28,.66,n*.65+m*.4)); col = mix(col, c, smoothstep(.62,.8,m)*.6); col *= 1. - crater*.45; }
  else if (kind < 1.5) { float w = fbm(vec3(p.x*2., p.y*7., p.z*2.) + vec3(t*.012,0.,0.)); float v = .5+.5*sin(vP.y*bands + w*3.4); col = mix(b, a, v); col = mix(col, c, smoothstep(.55,.85,fbm(vec3(p.x*3.,p.y*18.,p.z*3.)))*.55); float s = length((vP - normalize(vec3(.75,-.32,.55)))*vec3(1.,1.9,1.)); col = mix(col, b*.85, smoothstep(.3,.18,s)*step(12.,bands)); }
  else if (kind < 2.5) { vec3 q = p*2.6; float w = fbm(q + vec3(0.,t*.06,0.)); float f = fbm(q*1.7 + w*2.2 - vec3(t*.05)); col = mix(vec3(.74,.18,.02), a, smoothstep(.25,.55,f)); col = mix(col, c, smoothstep(.5,.8,f)); col += b*pow(rim,2.2)*.9; gl_FragColor = vec4(min(col,vec3(1.)),1.); return; }
  else { float n = fbm(p*3. + t*.05); col = mix(b, a, n) + c*pow(rim,2.)*.8; gl_FragColor = vec4(col,1.); return; }
  float d = dot(N,L); float light = smoothstep(-.12, .95, d);
  col = col*(amb + light*1.12) + air*pow(rim,3.)*(.12 + smoothstep(-.3,.5,d))*.85 + c*hot*.22;
  gl_FragColor = vec4(min(col, vec3(1.)), 1.);
}`

const ball = new THREE.SphereGeometry(1, 48, 32), smallBall = new THREE.SphereGeometry(1, 24, 16)

function paint(draw) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  draw(c.getContext('2d'))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
function Halo({ color, scale, opacity = 1, look, ...rest }) {
  const map = useMemo(() => paint((g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64), c = new THREE.Color(color), rgb = `${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0}`; r.addColorStop(0, `rgba(${rgb},.95)`); r.addColorStop(0.22, `rgba(${rgb},.36)`); r.addColorStop(0.55, `rgba(${rgb},.08)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 128, 128) }), [color])
  useEffect(() => () => map.dispose(), [map])
  return <sprite scale={scale} {...rest}><spriteMaterial map={map} blending={look.blend} transparent opacity={opacity} depthWrite={false} /></sprite>
}

function Ring({ r, amb }) {
  const uniforms = useMemo(() => ({ amb: { value: amb } }), [amb])
  return <mesh rotation={[Math.PI / 2.35, 0.32, 0]} scale={r}><ringGeometry args={[1.35, 2.3, 96, 1]} /><shaderMaterial uniforms={uniforms} transparent side={THREE.DoubleSide} depthWrite={false}
    vertexShader="varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }"
    fragmentShader="uniform float amb; varying vec2 q; float h(float x){ return fract(sin(x*91.7)*4375.); } void main(){ float d = (length(q)-1.35)/.95; float k = floor(d*46.); float a = mix(h(k),h(k+1.),fract(d*46.))*.6+.35; a *= smoothstep(0.,.06,d)*smoothstep(1.,.93,d)*(1.-smoothstep(.02,0.,abs(d-.68)-.018)*.9); gl_FragColor = vec4(mix(vec3(.93,.83,.62),vec3(.68,.55,.38),h(k+9.)), a*(.72+amb*.3)); }" /></mesh>
}

function Tag({ text, size, color, y, tag }) {
  const [w, map] = useMemo(() => {
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = '500 44px "Anek Devanagari Variable", sans-serif'
    g.font = font; c.width = Math.ceil(g.measureText(text).width) + 20; c.height = 64
    g.font = font; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, 10, 34)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return [c.width / c.height, t]
  }, [text, color])
  useEffect(() => () => map.dispose(), [map])
  return <sprite ref={tag} position={[0, y, 0]} scale={[size * w, size, 1]} userData={{ w }}><spriteMaterial map={map} transparent depthWrite={false} depthTest={false} /></sprite>
}

const ORDER = { Moon: 3.05, Mercury: 3.5, Venus: 3.95, Sun: 4.4, Mars: 4.75, Jupiter: 5.2, Rahu: 5.45, Ketu: 5.45, Saturn: 5.75 }
/** Where each house sits on the North Indian chart, from -1 to 1. */
const HOUSE = [[0, 0.5], [-0.5, 0.78], [-0.78, 0.5], [-0.5, 0], [-0.78, -0.5], [-0.5, -0.78], [0, -0.5], [0.5, -0.78], [0.78, -0.5], [0.5, 0], [0.78, 0.5], [0.5, 0.78]]

/** The nine grahas: at their true sidereal longitudes on the ecliptic, and, as the story advances, inside their houses. */
function Grahas({ date, story, lang, look, onPick, picked, small, still }) {
  const now = useMemo(() => {
    const asc = Math.floor(lagna(date, 28.6139, 77.209) / 30), count = Array(12).fill(0)
    const list = grahas(date).map((g) => { const house = (Math.floor(g.longitude / 30) - asc + 12) % 12; return { ...g, house, n: count[house]++ } })
    return list.map((g) => { const [x, y] = HOUSE[g.house], k = count[g.house], a = (g.n / k) * Math.PI * 2 + 0.6, spread = k > 1 ? 0.2 + k * 0.025 : 0; return { ...g, chart: new THREE.Vector3(x * HALF + Math.cos(a) * spread, y * HALF + Math.sin(a) * spread, 0.35) } })
  }, [date])
  const groups = useRef([]), bodies = useRef([]), tags = useRef([]), lon = useRef(null), links = useRef(), beam = useRef()
  const mats = useMemo(() => now.map((g, i) => { const b = BODY[g.name], col = (x) => ({ value: new THREE.Color().setStyle(x, THREE.LinearSRGBColorSpace) }); return new THREE.ShaderMaterial({ defines: { OCT: small ? 3 : 5 }, vertexShader: PLANET_V, fragmentShader: PLANET_F, uniforms: { a: col(b.a), b: col(b.b), c: col(b.c), air: col(b.air), sun: { value: new THREE.Vector3() }, kind: { value: b.kind }, bands: { value: b.bands || 0 }, seed: { value: i * 3.7 }, t: { value: 0 }, amb: { value: look.amb }, hot: { value: 0 } } }) }), [look, small]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  const pairs = useMemo(() => { const l = []; for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) if ((i * 5 + j * 3) % 7 < 4) l.push([i, j]); return l }, [])
  const linkArray = useMemo(() => new Float32Array(pairs.length * 6), [pairs]), pulse = useMemo(() => new Float32Array(pairs.length * 3), [pairs])
  const v = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock, camera, size }, dt) => {
    const p = story.current, map = smooth(0.4, 0.62, p), web = smooth(0.74, 0.94, p), step = still ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 1.7)
    lon.current ??= now.map((g) => (still ? g.longitude : g.longitude - 70)) // the first view glides into place
    now.forEach((g, i) => {
      const go = groups.current[i]; if (!go) return
      const gap = ((g.longitude - lon.current[i] + 540) % 360) - 180
      lon.current[i] += gap * step
      const [x, , z] = at(lon.current[i], ORDER[g.name])
      go.position.set(x, 0, z).lerp(g.chart, map)
      const size = (BODY[g.name].r + (0.1 + BODY[g.name].r * 0.13 - BODY[g.name].r) * map) * (picked === g.name ? 1.25 : 1)
      bodies.current[i].scale.setScalar(size)
      if (!still) bodies.current[i].rotation.y += dt * 0.12
      mats[i].uniforms.t.value = clock.elapsedTime
      mats[i].uniforms.amb.value = look.amb + map * 0.14
      mats[i].uniforms.hot.value += ((picked === g.name ? 1 : 0) - mats[i].uniforms.hot.value) * 0.15
      if (tags.current[i]) { tags.current[i].position.y = size + 0.24 - map * 0.1; const tag = tags.current[i], h = 0.3 - map * 0.12; tag.scale.set(h * tag.userData.w, h, 1) }
    })
    groups.current[0]?.getWorldPosition(v) // the Sun lights the others until they are laid on the chart, then a lamp in front does
    mats.forEach((m) => m.uniforms.sun.value.copy(v).lerp(new THREE.Vector3(3, 5, 9), map))
    // Names: the nearest graha keeps its name, and any other that would print over it, or over the headline, waits.
    const placed = [], open = 1 - map
    now.map((g, i) => { groups.current[i].getWorldPosition(v); const far = v.distanceTo(camera.position); v.project(camera); return { i, far, x: v.x * size.width * 0.5, y: v.y * size.height * 0.5, left: v.x } }).sort((a, b) => (picked === now[b.i].name) - (picked === now[a.i].name) || a.far - b.far).forEach((a) => {
      const free = open < 0.5 || (placed.every((b) => Math.abs(a.x - b.x) > 84 || Math.abs(a.y - b.y) > 46) && (size.width < size.height || a.left > 0.02))
      if (free) placed.push(a)
      const m = tags.current[a.i]?.material; if (m) m.opacity += ((free ? 0.95 : 0) - m.opacity) * (still ? 1 : 0.12)
    })
    if (links.current) {
      links.current.visible = beam.current.visible = web > 0.01
      if (web > 0.01) {
        pairs.forEach(([i, j], k) => { const a = groups.current[i].position, b = groups.current[j].position, s = (clock.elapsedTime * 0.35 + k * 0.137) % 1; linkArray.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6); pulse.set([a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s, a.z + (b.z - a.z) * s], k * 3) })
        links.current.geometry.attributes.position.needsUpdate = beam.current.geometry.attributes.position.needsUpdate = true
        links.current.material.opacity = web * 0.42; beam.current.material.opacity = web
      }
    }
  })
  return (
    <group>
      {now.map((g, i) => (
        <group key={g.name} ref={(x) => { groups.current[i] = x }}>
          <group ref={(x) => { bodies.current[i] = x }}>
            <mesh geometry={small ? smallBall : ball} material={mats[i]} />
            {BODY[g.name].ring && <Ring r={1} amb={look.amb} />}
            {g.name === 'Sun' && <><Halo color="#ff9d45" scale={6.6} opacity={0.75} look={look} /><Halo color="#ff7a2e" scale={12} opacity={0.26} look={look} /></>}
            {g.name !== 'Sun' && !look.day && <Halo color={BODY[g.name].air} scale={3.5} opacity={0.3} look={look} />}
            {onPick && <mesh geometry={smallBall} visible={false} scale={Math.max(1.5, 0.5 / BODY[g.name].r)} onClick={(e) => { e.stopPropagation(); onPick(g.name) }} onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }} onPointerOut={() => { document.body.style.cursor = '' }} />}
          </group>
          <Tag tag={(x) => { tags.current[i] = x }} text={label(PLANETS[g.name], lang)} size={0.3} color={look.tag} y={0.6} />
        </group>
      ))}
      <lineSegments ref={links} frustumCulled={false} visible={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[linkArray, 3]} /></bufferGeometry><lineBasicMaterial color={look.link} transparent opacity={0} blending={look.blend} depthWrite={false} toneMapped={false} /></lineSegments>
      <points ref={beam} frustumCulled={false} visible={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[pulse, 3]} /></bufferGeometry><pointsMaterial color={look.star} size={0.09} transparent opacity={0} blending={look.blend} depthWrite={false} toneMapped={false} /></points>
    </group>
  )
}

/** Polished gold for the price of one texture lookup: a rendered gold ball, sampled by the direction a surface faces. */
function useGold(options) {
  const mat = useMemo(() => { const map = new THREE.TextureLoader().load(goldMap); map.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshMatcapMaterial({ matcap: map, color: new THREE.Color(1.75, 1.5, 1.12), toneMapped: false, ...options }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { mat.matcap.dispose(); mat.dispose() }, [mat])
  return mat
}
const FRAME = [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]
const INNER = [[-1, 1, 1, -1], [-1, -1, 1, 1], [0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1]]
const rails = (list) => (mesh) => {
  if (!mesh) return
  const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0)
  list.forEach(([x1, y1, x2, y2], i) => { const a = new THREE.Vector3(x1, y1, 0).multiplyScalar(HALF), b = new THREE.Vector3(x2, y2, 0).multiplyScalar(HALF), d = b.clone().sub(a); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(up, d.clone().normalize()); o.scale.set(1, d.length(), 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) })
  mesh.instanceMatrix.needsUpdate = true
}
const drawFrame = rails(FRAME), drawInner = rails(INNER)
const corners = (mesh) => { if (!mesh) return; const o = new THREE.Object3D(); [[-1, 1], [1, 1], [1, -1], [-1, -1], [0, 1], [1, 0], [0, -1], [-1, 0], [0, 0]].forEach(([x, y], i) => { o.position.set(x * HALF, y * HALF, 0); o.scale.setScalar(i < 4 ? 0.115 : 0.07); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) }); mesh.instanceMatrix.needsUpdate = true }
/** The North Indian Kundli in solid gold. It sways, never edge-on, and faces front when the story turns it into a map. */
function Lattice({ story, still }) {
  const all = useRef(), gold = useGold()
  useFrame(({ clock }) => {
    const flat = smooth(0.36, 0.6, story.current), t = still ? 0 : clock.elapsedTime
    all.current.rotation.set((-0.1 + Math.sin(t * 0.23) * 0.09) * (1 - flat), (-0.5 + Math.sin(t * 0.17) * 0.34) * (1 - flat), 0)
  })
  return (
    <group ref={all}>
      <instancedMesh ref={drawFrame} args={[null, null, FRAME.length]} material={gold} frustumCulled={false}><cylinderGeometry args={[0.05, 0.05, 1, 14]} /></instancedMesh>
      <instancedMesh ref={drawInner} args={[null, null, INNER.length]} material={gold} frustumCulled={false}><cylinderGeometry args={[0.024, 0.024, 1, 10]} /></instancedMesh>
      <instancedMesh ref={corners} args={[null, null, 9]} material={gold} frustumCulled={false}><sphereGeometry args={[1, 20, 14]} /></instancedMesh>
    </group>
  )
}

/** The ecliptic as a gold ring of 108 divisions, four padas to each of the 27 nakshatras. */
function Band({ story, small }) {
  const gold = useGold({ transparent: true })
  const ticks = (mesh) => {
    if (!mesh) return
    const o = new THREE.Object3D()
    for (let i = 0; i < 108; i++) { const big = i % 9 === 0; o.position.set(...at((i * 10) / 3, ORB)); o.scale.set(big ? 0.03 : 0.013, big ? 0.6 : 0.2, big ? 0.03 : 0.013); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) }
    mesh.instanceMatrix.needsUpdate = true
  }
  useFrame(() => { gold.opacity = 1 - smooth(0.4, 0.6, story.current); gold.visible = gold.opacity > 0.01 })
  return <group>{[0.32, -0.32].map((y) => <mesh key={y} material={gold} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[ORB, 0.026, small ? 6 : 8, small ? 120 : 220]} /></mesh>)}<instancedMesh ref={ticks} args={[null, null, 108]} material={gold} frustumCulled={false}><boxGeometry /></instancedMesh></group>
}

/** The celestial sphere: real zodiac stars and figures, the ecliptic band, and the twelve sign glyphs floating outside it. */
function Sphere({ story, look, still, small }) {
  const ref = useRef(), glyphs = useRef()
  const { stars, sizes, figures, grid } = useMemo(() => {
    const stars = [], sizes = [], figures = [], grid = []
    FIGURES.forEach((f) => { f.stars.forEach((s) => { stars.push(...s.xyz.map((x) => x * ORB)); sizes.push(Math.max(2.4, 8.6 - s.mag * 1.5)) }); f.lines.forEach((k) => figures.push(...f.stars[k].xyz.map((x) => x * ORB))) })
    const arc = (fn, n) => { for (let i = 0; i < n; i++) grid.push(...fn(i / n), ...fn((i + 1) / n)) }
    for (let i = 0; i < 12; i++) arc((k) => { const la = (k - 0.5) * Math.PI; return [Math.cos(la) * Math.cos(i * 30 * D) * ORB, Math.sin(la) * ORB, -Math.cos(la) * Math.sin(i * 30 * D) * ORB] }, 48)
    for (const la of [-60, -30, 30, 60]) arc((k) => at(k * 360, Math.cos(la * D) * ORB, Math.sin(la * D) * ORB), 96)
    return { stars: new Float32Array(stars), sizes: new Float32Array(sizes), figures: new Float32Array(figures), grid: new Float32Array(grid) }
  }, [])
  const starMat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: look.blend, uniforms: { t: { value: 0 }, o: { value: 1 }, c: { value: new THREE.Color().setStyle(look.star, THREE.LinearSRGBColorSpace) }, px: { value: Math.min(2, window.devicePixelRatio) } },
    vertexShader: 'attribute float size; uniform float px; uniform float t; varying float k; void main(){ vec4 m = modelViewMatrix*vec4(position,1.); k = .82+.18*sin(t*1.6+position.x*9.); gl_PointSize = size*px*(15./-m.z)*1.15; gl_Position = projectionMatrix*m; }',
    fragmentShader: 'uniform vec3 c; uniform float o; varying float k; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = smoothstep(.34,.2,d) + pow(max(0.,1.-d),3.)*.55; gl_FragColor = vec4(c, a*o*k); }' }), [look])
  useEffect(() => () => starMat.dispose(), [starMat])
  const fig = useRef(), gr = useRef(), v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock, camera, size }) => {
    const p = story.current, wide = size.width > size.height, fade = 1 - smooth(0.42, 0.62, p) * 0.78, near = smooth(0.1, 0.3, p) * (1 - smooth(0.42, 0.6, p))
    starMat.uniforms.t.value = clock.elapsedTime; starMat.uniforms.o.value = fade
    fig.current.opacity = (look.day ? 0.6 : 0.5 + near * 0.45) * fade; gr.current.opacity = (look.day ? 0.13 : 0.085) * fade
    glyphs.current.children.forEach((s, i) => { s.getWorldPosition(v).project(camera); s.material.opacity = 0.9 * fade * (1 - smooth(0.4, 0.55, p)) * (wide ? smooth(-0.02, 0.14, v.x) : 1); if (!still) s.position.y = 0.95 + Math.sin(clock.elapsedTime * 0.7 + i * 1.7) * 0.12 })
  })
  const line = (args, ref, color) => <lineSegments frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[args, 3]} /></bufferGeometry><lineBasicMaterial ref={ref} color={color} transparent opacity={0.4} blending={look.blend} depthWrite={false} toneMapped={false} /></lineSegments>
  return (
    <group ref={ref}>
      <points frustumCulled={false} material={starMat}><bufferGeometry><bufferAttribute attach="attributes-position" args={[stars, 3]} /><bufferAttribute attach="attributes-size" args={[sizes, 1]} /></bufferGeometry></points>
      {line(figures, fig, look.figure)}{line(grid, gr, look.line)}<Band story={story} small={small} />
      <group ref={glyphs}>{GLYPHS.map((d, i) => <Glyph key={i} d={d} color={look.glyph} position={at(i * 30 + 15, ORB + 0.35, 0.95)} />)}</group>
    </group>
  )
}
function Glyph({ d, color, position }) {
  const map = useMemo(() => paint((g) => { g.scale(5.33, 5.33); g.strokeStyle = color; g.lineWidth = 1.5; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(d)) }), [d, color])
  useEffect(() => () => map.dispose(), [map])
  return <sprite position={position} scale={0.62}><spriteMaterial map={map} transparent depthWrite={false} toneMapped={false} /></sprite>
}

/** Painted once into a texture, then only looked up: a nebula for the price of one image. */
function Nebula() {
  const gl = useThree((s) => s.gl)
  const target = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(1024, 512, { depthBuffer: false })
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const mat = new THREE.ShaderMaterial({ defines: { OCT: 6 }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: `${NOISE} varying vec2 q; void main(){ float lo = q.x*6.28318, la = (q.y-.5)*3.14159; vec3 d = vec3(cos(la)*cos(lo), sin(la), cos(la)*sin(lo)); float w = fbm(d*1.7+3.); float n = fbm(d*2.4+w*1.9); float m = fbm(d*4.6-w*1.4+9.); float lane = smoothstep(.62,.1,abs(d.y*.9+d.x*.35+(w-.5)*.9)); vec3 c = vec3(.031,.039,.078); c += vec3(.36,.20,.86)*pow(smoothstep(.36,.86,n),1.6)*lane*.62; c += vec3(.10,.24,.62)*pow(smoothstep(.40,.86,m),1.5)*.36; c += vec3(.84,.55,.34)*pow(smoothstep(.55,.9,n*.6+m*.5),2.)*lane*.5; c *= 1.-smoothstep(.5,.72,fbm(d*5.+21.))*.45; gl_FragColor = vec4(c,1.); }` })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); scene.add(quad)
    gl.setRenderTarget(rt); gl.render(scene, cam); gl.setRenderTarget(null)
    mat.dispose(); quad.geometry.dispose()
    rt.texture.wrapS = THREE.RepeatWrapping
    return rt
  }, [gl])
  useEffect(() => () => target.dispose(), [target])
  const uniforms = useMemo(() => ({ m: { value: target.texture } }), [target])
  return <mesh renderOrder={-10} frustumCulled={false}><sphereGeometry args={[95, 32, 20]} /><shaderMaterial uniforms={uniforms} side={THREE.BackSide} depthWrite={false} depthTest={false} vertexShader="varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }" fragmentShader="uniform sampler2D m; varying vec2 q; void main(){ gl_FragColor = vec4(texture2D(m,q).rgb,1.); }" /></mesh>
}

function Field({ count, from, to, size, color, look, drift = 0, still }) {
  const ref = useRef()
  const pts = useMemo(() => { const a = new Float32Array(count * 3); let s = count; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }; for (let i = 0; i < count; i++) { const z = r() * 2 - 1, k = r() * 6.283, q = Math.sqrt(1 - z * z), d = from + (to - from) * r(); a.set([q * Math.cos(k) * d, z * d, q * Math.sin(k) * d], i * 3) } return a }, [count, from, to])
  useFrame((_, dt) => { if (!still && drift) ref.current.rotation.y += dt * drift })
  return <points ref={ref}><bufferGeometry><bufferAttribute attach="attributes-position" args={[pts, 3]} /></bufferGeometry><pointsMaterial color={color} size={size} sizeAttenuation transparent opacity={0.85} blending={look.blend} depthWrite={false} toneMapped={false} /></points>
}

/** Earth's lit edge below the opening view. */
function Horizon() {
  const uniforms = useMemo(() => ({ c: { value: new THREE.Color('#7f5cf0') }, d: { value: new THREE.Color('#ffd9a0') } }), [])
  return <group position={[6, -34.6, -8]}>
    <mesh><sphereGeometry args={[27.5, 96, 48]} /><shaderMaterial uniforms={uniforms} vertexShader="varying vec3 vN; varying vec3 vV; void main(){ vec4 m = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix*m; }" fragmentShader="uniform vec3 c; uniform vec3 d; varying vec3 vN; varying vec3 vV; void main(){ float r = 1.-max(dot(vN,vV),0.); float warm = smoothstep(.0,.75,vN.x+.25); vec3 k = mix(c,d,warm*.6); gl_FragColor = vec4(vec3(.012,.016,.04)+k*pow(r,5.)*.95,1.); }" /></mesh>
    <mesh scale={1.035}><sphereGeometry args={[27.5, 96, 48]} /><shaderMaterial uniforms={uniforms} transparent depthWrite={false} side={THREE.BackSide} blending={THREE.AdditiveBlending} vertexShader="varying vec3 vN; varying vec3 vV; void main(){ vec4 m = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix*m; }" fragmentShader="uniform vec3 c; uniform vec3 d; varying vec3 vN; varying vec3 vV; void main(){ float a = pow(clamp(dot(-vN,vV)*3.6,0.,1.),2.2); gl_FragColor = vec4(mix(c,d,smoothstep(0.,.8,vN.x+.2)*.5), a*.62); }" /></mesh>
  </group>
}

// Camera stops: opening view, among the constellations, straight on to the Kundli, then close and low for the web of links.
const STOPS = [[0, [0, 3.6, 16.6]], [0.32, [-5.4, 2.6, 7.6]], [0.65, [0, 0, 7.4]], [1, [2.6, -1.3, 7]]]
function Rig({ story, still, ready }) {
  const { camera, size, invalidate } = useThree()
  const mouse = useRef([0, 0]), eased = useRef([0, 0]), intro = useRef(still ? 1 : 0), shown = useRef(null)
  useEffect(() => {
    if (still || !window.matchMedia('(pointer: fine)').matches) return
    const move = (e) => { mouse.current = [e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5] }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [still])
  useEffect(() => { shown.current = null; invalidate() }, [size, invalidate])
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05), p = story.current
    if (intro.current === 0) ready?.()
    intro.current = Math.min(1, intro.current + d / 3.2)
    const open = (1 - (1 - intro.current) ** 3)
    eased.current = eased.current.map((x, i) => x + (mouse.current[i] - x) * Math.min(1, d * 2.2))
    let i = 0
    while (i < STOPS.length - 2 && p > STOPS[i + 1][0]) i++
    const [a, A] = STOPS[i], [b, B] = STOPS[i + 1], k = smooth(a, b, p), tall = size.width / size.height < 1, squat = tall ? 1 : Math.max(1, (1.6 * size.height) / size.width) // a squarish window needs the sky further back, clear of the headline
    const far = (tall ? 1.62 + 0.42 * smooth(0.4, 0.62, p) : 1) * (1 + (1 - open) * 0.9)
    camera.position.set(...A.map((x, j) => (x + (B[j] - x) * k) * far * squat))
    camera.position.x += eased.current[0] * 2.6; camera.position.y -= eased.current[1] * 1.7
    camera.lookAt(0, 0, 0)
    camera.rotateZ((1 - open) * 0.35)
    const key = `${size.width}x${size.height}`
    if (shown.current !== key) { // keep the sphere clear of the words: right of them on wide screens, above them on phones
      shown.current = key
      if (tall) camera.setViewOffset(size.width, size.height, 0, size.height * 0.235, size.width, size.height)
      else camera.setViewOffset(size.width, size.height, -size.width * (squat > 1 ? 0.265 : 0.24), 0, size.width, size.height)
    }
  })
  return null
}

export default function Cosmos({ date, lang, story, light, still, onPick, picked, onReady }) {
  const box = useRef()
  const small = window.innerWidth < 768 || (navigator.hardwareConcurrency || 8) <= 4
  const [on, setOn] = useState(true), [dpr, setDpr] = useState(small ? 1.25 : 1.6)
  const look = light ? DAY : NIGHT
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting))
    io.observe(box.current)
    return () => { io.disconnect(); document.body.style.cursor = '' }
  }, [])
  return (
    <div ref={box} className="size-full">
      <Canvas dpr={Math.min(dpr, window.devicePixelRatio)} camera={{ fov: 42, near: 0.1, far: 220, position: [0, 6, 30] }} frameloop={!on ? 'never' : still ? 'demand' : 'always'} gl={{ antialias: !small, powerPreference: 'high-performance', stencil: false }} style={{ touchAction: 'pan-y' }} aria-hidden="true">
        {!still && <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.8, d - 0.25))} />}
        <Rig story={story} still={still} ready={onReady} />
        {!light && <><Nebula /><Field count={small ? 900 : 3200} from={45} to={85} size={small ? 0.34 : 0.27} color="#e9e6ff" look={look} drift={0.004} still={still} /><Horizon /></>}
        <Field count={small ? 90 : 320} from={3} to={13} size={0.035} color={look.dust} look={look} drift={0.02} still={still} />
        <Sphere story={story} look={look} still={still} small={small} />
        <Lattice story={story} still={still} />
        <Halo color={light ? '#ffd58a' : '#7a55ea'} scale={light ? 5 : 7} opacity={0.4} look={look} />
        <Grahas date={date} story={story} lang={lang} look={look} onPick={onPick} picked={picked} small={small} still={still} />
      </Canvas>
    </div>
  )
}
