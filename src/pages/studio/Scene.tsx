import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls, RoundedBox, SoftShadows, useGLTF, useTexture } from '@react-three/drei'
import { DepthOfField, EffectComposer, N8AO, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { PhysicalCamera, WebGLPathTracer } from 'three-gpu-pathtracer'
import { ENVS, PALETTES, RIGS, aspectRatio, kelvin, type Dims, type Face, type PodiumMat, type StudioState } from './presets'

const ASSETS = `${import.meta.env.BASE_URL}studio/`

export type Textures = Partial<Record<Face, HTMLCanvasElement>> & { content?: HTMLCanvasElement; label?: HTMLCanvasElement }

export type RenderApi = {
  /** Image PNG de la vue actuelle (rendu final si terminé, sinon aperçu haute définition). */
  snapshot: (longSide: number) => Promise<Blob>
}

/* ------------------------------------------------------------------ */
/* Matériaux                                                           */
/* ------------------------------------------------------------------ */

export function useTex(c?: HTMLCanvasElement, repeat?: number) {
  const tex = useMemo(() => {
    if (!c) return null
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(repeat, repeat)
      t.colorSpace = THREE.NoColorSpace
    }
    return t
  }, [c, repeat])
  useEffect(() => () => tex?.dispose(), [tex])
  return tex
}

/** Acrylique / plastique de slab : transparent, réfractant, arêtes légèrement teintées. */
function acrylic(thickness: number) {
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    transmission: 1,
    thickness,
    roughness: 0.03,
    ior: 1.49,
    attenuationColor: new THREE.Color('#dff7f0'),
    attenuationDistance: 40,
    specularIntensity: 1,
    envMapIntensity: 1.2,
  })
}

/* ------------------------------------------------------------------ */
/* Objets                                                              */
/* ------------------------------------------------------------------ */

function ProductBox({ dims, tex, film }: { dims: Dims; tex: Textures; film: boolean }) {
  const right = useTex(tex.right), left = useTex(tex.left), top = useTex(tex.top), front = useTex(tex.front), back = useTex(tex.back)
  const mats = useMemo(() => {
    const m = (map: THREE.Texture | null, color = '#ffffff') =>
      new THREE.MeshPhysicalMaterial({
        map,
        color: map ? '#ffffff' : color,
        roughness: film ? 0.32 : 0.62,
        clearcoat: film ? 1 : 0,
        clearcoatRoughness: 0.1,
      })
    return [m(right, '#c9c9c9'), m(left, '#c9c9c9'), m(top, '#d8d8d8'), m(back, '#bbbbbb'), m(front, '#e2e2e2'), m(back, '#bbbbbb')]
  }, [right, left, top, front, back, film])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  return (
    <mesh position={[0, dims.h / 2, 0]} material={mats} castShadow receiveShadow>
      <boxGeometry args={[dims.w, dims.h, dims.d]} />
    </mesh>
  )
}

/** Boîtier acrylique aimanté (parois de 5 mm, couvercle posé dessus, aimants dans les coins). */
export const CASE = { gap: 0.2, wall: 0.5, base: 0.8 }
function AcrylicCase({ dims }: { dims: Dims }) {
  const { gap, wall: t, base } = CASE
  const iw = dims.w + gap * 2, ih = dims.h + gap, id = dims.d + gap * 2
  const mat = useMemo(() => acrylic(t), [t])
  const magnet = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ecebe6', metalness: 0.55, roughness: 0.3 }), [])
  useEffect(() => () => { mat.dispose(); magnet.dispose() }, [mat, magnet])
  const W = iw + t * 2, D = id + t * 2
  const lidY = base + ih + t / 2
  const r = 0.06
  const inset = 0.75
  const spots: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
  if (W > 16) spots.push([0, -1], [0, 1])
  return (
    <group>
      <RoundedBox args={[W, base, D]} radius={r} smoothness={2} position={[0, base / 2, 0]} material={mat} />
      <RoundedBox args={[W, ih, t]} radius={r} smoothness={2} position={[0, base + ih / 2, id / 2 + t / 2]} material={mat} />
      <RoundedBox args={[W, ih, t]} radius={r} smoothness={2} position={[0, base + ih / 2, -id / 2 - t / 2]} material={mat} />
      <RoundedBox args={[t, ih, id]} radius={r} smoothness={2} position={[iw / 2 + t / 2, base + ih / 2, 0]} material={mat} />
      <RoundedBox args={[t, ih, id]} radius={r} smoothness={2} position={[-iw / 2 - t / 2, base + ih / 2, 0]} material={mat} />
      <RoundedBox args={[W, t, D]} radius={r} smoothness={2} position={[0, lidY, 0]} material={mat} />
      {spots.map(([sx, sz], k) => (
        <mesh key={k} material={magnet} castShadow position={[sx * (W / 2 - inset), lidY + t / 2 - 0.06, sz * (D / 2 - inset)]}>
          <cylinderGeometry args={[0.32, 0.32, 0.14, 24]} />
        </mesh>
      ))}
    </group>
  )
}

/** Rectangle aux coins arrondis, UV de 0 à 1 (pour plaquer une photo sans ses coins). */
export function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape()
  const x = -w / 2, y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y)
  const g = new THREE.ShapeGeometry(s, 8)
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5)
  return g
}

function Slab({ dims, tex, mode }: { dims: Dims; tex: Textures; mode: 'photo' | 'carte' }) {
  const content = useTex(tex.content)
  const label = useTex(tex.label)
  const shell = useMemo(() => acrylic(dims.d), [dims.d])
  useEffect(() => () => shell.dispose(), [shell])
  const face = useMemo(() => roundedRect(dims.w, dims.h, 0.16), [dims.w, dims.h])
  useEffect(() => () => face.dispose(), [face])
  const lw = dims.w * 0.88
  const lh = lw * (300 / 1024)
  const cardW = 6.3, cardH = 8.8
  if (mode === 'photo') {
    // La photo montre déjà le slab avec son boîtier : on en fait une plaque épaisse (pas de second boîtier)
    return (
      <group position={[0, dims.h / 2, 0]}>
        <RoundedBox args={[dims.w, dims.h, dims.d]} radius={0.16} smoothness={4} castShadow receiveShadow>
          <meshPhysicalMaterial color="#e9ecef" roughness={0.18} transmission={0.35} thickness={dims.d} ior={1.49} clearcoat={1} clearcoatRoughness={0.05} />
        </RoundedBox>
        <mesh geometry={face} position={[0, 0, dims.d / 2 + 0.01]}>
          {/* key : nouvelle matière quand la photo arrive (sinon la texture n'est pas prise en compte) */}
          <meshPhysicalMaterial key={content?.uuid ?? 'vide'} map={content} color={content ? '#ffffff' : '#dddddd'} roughness={0.3} clearcoat={1} clearcoatRoughness={0.04} />
        </mesh>
        <mesh geometry={face} position={[0, 0, -dims.d / 2 - 0.01]} rotation={[0, Math.PI, 0]}>
          <meshPhysicalMaterial color="#d9dde2" roughness={0.25} clearcoat={1} clearcoatRoughness={0.05} />
        </mesh>
      </group>
    )
  }
  return (
    <group position={[0, dims.h / 2, 0]}>
      <RoundedBox args={[dims.w, dims.h, dims.d]} radius={0.16} smoothness={4} material={shell} />
      <mesh castShadow position={[0, dims.h / 2 - 0.45 - lh / 2, 0]}>
        <planeGeometry args={[lw, lh]} />
        <meshPhysicalMaterial map={label} roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh castShadow position={[0, dims.h / 2 - 0.45 - lh - 0.35 - cardH / 2, 0]}>
        <planeGeometry args={[cardW, cardH]} />
        <meshPhysicalMaterial map={content} color={content ? '#ffffff' : '#dddddd'} roughness={0.28} metalness={0.05} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}


/* ------------------------------------------------------------------ */
/* Matières scannées (Poly Haven, CC0)                                 */
/* ------------------------------------------------------------------ */

type Surface = { map?: THREE.Texture; roughnessMap: THREE.Texture; normalMap: THREE.Texture }

/** Charge une matière (couleur facultative, rugosité, relief) et la répète `repeat` fois. */
function useSurface(name: string, repeat: number, withColor: boolean): Surface {
  const urls = useMemo(() => {
    const u: Record<string, string> = { roughnessMap: `${ASSETS}tex/${name}/rough.webp`, normalMap: `${ASSETS}tex/${name}/nor.webp` }
    if (withColor) u.map = `${ASSETS}tex/${name}/diff.webp`
    return u
  }, [name, withColor])
  const loaded = useTexture(urls) as unknown as Record<string, THREE.Texture>
  return useMemo(() => {
    const out: Record<string, THREE.Texture> = {}
    for (const [k, t] of Object.entries(loaded)) {
      const c = t.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(repeat, repeat)
      c.anisotropy = 8
      c.colorSpace = k === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace
      c.needsUpdate = true
      out[k] = c
    }
    return out as unknown as Surface
  }, [loaded, repeat])
}

/* ------------------------------------------------------------------ */
/* Décors                                                              */
/* ------------------------------------------------------------------ */

/** Fond courbe (sol → arrondi → mur), très grand pour que la caméra n'en sorte jamais. */
function sweepGeometry(S: number) {
  const width = S * 60, front = S * 30, back = S * 0.9, R = S * 3, wall = S * 30
  const prof: [number, number][] = [] // (z, y)
  for (let i = 0; i <= 10; i++) prof.push([front - (front + back) * (i / 10), 0])
  for (let i = 1; i <= 24; i++) {
    const a = (i / 24) * (Math.PI / 2)
    prof.push([-back - Math.sin(a) * R, R - Math.cos(a) * R])
  }
  for (let i = 1; i <= 10; i++) prof.push([-back - R, R + (wall - R) * (i / 10)])
  const xs = 24
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  let len = 0
  const lens = prof.map((p, i) => (i ? (len += Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1])) : 0))
  prof.forEach(([z, y], j) => {
    for (let i = 0; i <= xs; i++) {
      pos.push(-width / 2 + (width * i) / xs, y, z)
      uv.push((i / xs) * (width / S), lens[j] / S)
    }
  })
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < xs; i++) {
    const a = j * (xs + 1) + i, b = a + 1, c = a + xs + 1, d = c + 1
    idx.push(a, b, c, b, d, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function Sweep({ size, color, fabric }: { size: number; color: string; fabric: boolean }) {
  const geom = useMemo(() => sweepGeometry(size), [size])
  useEffect(() => () => geom.dispose(), [geom])
  // Papier : léger grain de plâtre ; tissu : vrai velours scanné (relief + reflet satiné)
  const paper = useSurface('white_plaster_rough_01', 1.2, false)
  const velvet = useSurface('velour_velvet', 3, false)
  const surf = fabric ? velvet : paper
  return (
    <mesh geometry={geom} receiveShadow>
      <meshPhysicalMaterial
        key={fabric ? 'f' : 'p'}
        color={color}
        roughness={fabric ? 1 : 0.92}
        roughnessMap={surf.roughnessMap}
        normalMap={surf.normalMap}
        normalScale={fabric ? new THREE.Vector2(0.8, 0.8) : new THREE.Vector2(0.12, 0.12)}
        sheen={fabric ? 1 : 0}
        sheenColor={fabric ? '#6a6a6a' : '#000000'}
        sheenRoughness={0.5}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

/** Hauteur du socle principal (le produit est posé dessus). */
export const podiumHeight = (size: number) => Math.min(12, Math.max(3, size * 0.28))

function PodiumMaterial({ mat, color }: { mat: PodiumMat; color: string }) {
  const plaster = useSurface('white_plaster_rough_01', 0.6, false)
  const terrazzo = useSurface('terrazzo_tiles', 0.5, true)
  const marble = useSurface('marble_01', 0.35, true)
  // key : une matière neuve à chaque changement (sinon les propriétés retirées repassent au noir)
  if (mat === 'terrazzo') return <meshPhysicalMaterial key="t" {...terrazzo} roughness={0.55} clearcoat={0.3} clearcoatRoughness={0.4} />
  if (mat === 'marbre') return <meshPhysicalMaterial key="m" {...marble} color="#fff8ee" roughness={0.35} clearcoat={0.5} clearcoatRoughness={0.12} />
  return <meshPhysicalMaterial key="p" color={color} roughness={0.9} roughnessMap={plaster.roughnessMap} normalMap={plaster.normalMap} normalScale={new THREE.Vector2(0.35, 0.35)} />
}

function PodiumsDecor({ size, footprint, palette, mat }: { size: number; footprint: number; palette: number; mat: PodiumMat }) {
  const p = PALETTES[palette] ?? PALETTES[0]
  const h = podiumHeight(size)
  const r = footprint * 0.5 * 1.3 + 1.5
  const plaster = useSurface('white_plaster_rough_01', 0.6, false)
  const soft = (color: string) => (
    <meshPhysicalMaterial color={color} roughness={0.9} roughnessMap={plaster.roughnessMap} normalMap={plaster.normalMap} normalScale={new THREE.Vector2(0.35, 0.35)} />
  )
  return (
    <group>
      <Sweep size={Math.max(size, r * 2.4)} color={p.bg} fabric={false} />
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, h, 96]} />
        <PodiumMaterial mat={mat} color={p.main} />
      </mesh>
      <mesh position={[-r * 1.85, h * 1.3, -r * 1.3]} castShadow receiveShadow>
        <cylinderGeometry args={[r * 0.55, r * 0.55, h * 2.6, 64]} />
        {soft(p.second)}
      </mesh>
      <RoundedBox args={[r * 0.8, h * 0.65, r * 0.8]} radius={Math.min(1, r * 0.05)} smoothness={3} position={[r * 1.75, h * 0.325, -r * 0.45]} rotation={[0, 0.35, 0]} castShadow receiveShadow>
        {soft(p.main)}
      </RoundedBox>
      <mesh position={[r * 1.2, r * 0.26, r * 0.95]} castShadow receiveShadow>
        <sphereGeometry args={[r * 0.26, 48, 32]} />
        {soft(p.second)}
      </mesh>
    </group>
  )
}

/** Objet 3D réel (en mètres) → centimètres, avec ombres. */
function Prop({ name, position, rotation = 0, scale = 1 }: { name: string; position: [number, number, number]; rotation?: number; scale?: number }) {
  const { scene } = useGLTF(`${ASSETS}models/${name}.glb`)
  const obj = useMemo(() => {
    const c = scene.clone(true)
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    return c
  }, [scene])
  return <primitive object={obj} position={position} rotation={[0, rotation, 0]} scale={100 * scale} />
}

function CosyDecor({ size, w, d, props }: { size: number; w: number; d: number; props: boolean }) {
  const wood = useSurface('wood_table_001', 1, true)
  const wall = useSurface('plastered_wall_04', 1.5, true)
  const tableW = Math.max(160, size * 10), tableD = Math.max(70, d + 50)
  const wallZ = -Math.max(d / 2 + 30, size * 1.4)
  ;[wood.map, wood.roughnessMap, wood.normalMap].forEach((t) => t?.repeat.set(tableW / 120, tableD / 120))
  const sx = w / 2
  return (
    <group>
      <mesh position={[0, -2, wallZ / 2 + tableD / 4]} receiveShadow castShadow>
        <boxGeometry args={[tableW, 4, tableD - wallZ]} />
        <meshPhysicalMaterial {...wood} roughness={0.7} clearcoat={0.25} clearcoatRoughness={0.35} />
      </mesh>
      <mesh position={[0, size * 4, wallZ]} receiveShadow>
        <planeGeometry args={[tableW * 2, size * 8 + 40]} />
        <meshPhysicalMaterial {...wall} color="#efe4d4" roughness={0.95} />
      </mesh>
      {props && (
        <>
          {/* Plante et vase en arrière-plan (flous), livres contre le mur, bougeoir devant à droite */}
          <Prop name="potted_plant_04" position={[-sx - 6, 0, -d / 2 - 16]} rotation={0.6} />
          <Prop name="ceramic_vase_01" position={[sx + 4, 0, -d / 2 - 12]} rotation={1.2} scale={0.6} />
          <Prop name="book_encyclopedia_set_01" position={[sx + 16, 0, wallZ + 12]} rotation={-0.25} />
          <Prop name="wooden_candlestick" position={[sx + 6, 0, d / 2 + 5]} rotation={0.4} scale={0.9} />
        </>
      )}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Éclairage                                                           */
/* ------------------------------------------------------------------ */

function Lights({ light, exposure, size, centerY }: { light: StudioState['light']; exposure: number; size: number; centerY: number }) {
  const white = kelvin(light.kelvin)
  const rot = (light.rotation * Math.PI) / 180
  // Lumière principale (ombre douce), tournée avec l'ambiance
  const dir = new THREE.Vector3(-0.55, 0.85, 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).normalize()
  const key = useRef<THREE.DirectionalLight>(null)
  useEffect(() => {
    if (!key.current) return
    key.current.target.position.set(0, centerY, 0)
    key.current.target.updateMatrixWorld()
  }, [centerY])
  const ext = size * 2.6
  return (
    <>
      <Environment
        files={`${ASSETS}hdri/${ENVS[light.env].file}.hdr`}
        environmentIntensity={light.envIntensity * exposure * (ENVS[light.env].gain ?? 1)}
        environmentRotation={[0, rot, 0]}
        resolution={256}
        frames={Infinity}
      >
        {RIGS[light.accent].map((s, k) => {
          const len = Math.hypot(...s.pos)
          const pos = s.pos.map((v) => (v / len) * 10) as [number, number, number]
          return (
            <Lightformer
              key={light.accent + k}
              form={s.form}
              intensity={s.intensity * light.accentIntensity * 0.9}
              color={s.color ?? white}
              scale={[s.scale[0], s.scale[1], 1]}
              position={pos}
              target={[0, 0, 0]}
            />
          )
        })}
      </Environment>
      {light.key > 0 && (
        <directionalLight
          ref={key}
          position={dir.multiplyScalar(size * 6).add(new THREE.Vector3(0, centerY, 0)).toArray()}
          intensity={light.key * exposure * 2.2}
          color={white}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={size * 0.002}
          shadow-camera-left={-ext}
          shadow-camera-right={ext}
          shadow-camera-top={ext}
          shadow-camera-bottom={-ext}
          shadow-camera-near={1}
          shadow-camera-far={size * 14}
        />
      )}
    </>
  )
}

/** Effets de l'aperçu : occlusion (ombres dans les recoins), flou d'arrière-plan, grain, vignettage. */
function Effects({ enabled, size, centerY, fStop }: { enabled: boolean; size: number; centerY: number; fStop: number }) {
  return (
    <EffectComposer enabled={enabled} multisampling={4} renderPriority={1}>
      <N8AO aoRadius={size * 0.12} distanceFalloff={1} intensity={2} quality="medium" halfRes />
      {/* Mise au point sur le produit ; la zone nette s'élargit quand on ferme le diaphragme */}
      <DepthOfField target={[0, centerY, 0]} focusRange={size * 0.9 * Math.pow(fStop / 2.8, 0.7)} bokehScale={Math.min(4, Math.max(0.5, 8 / fStop))} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <Vignette offset={0.35} darkness={0.3} />
      <Noise opacity={0.02} />
    </EffectComposer>
  )
}

/* ------------------------------------------------------------------ */
/* Caméra + rendu final                                                */
/* ------------------------------------------------------------------ */

const fovFor = (focal: number) => (2 * Math.atan(24 / (2 * focal)) * 180) / Math.PI

function CameraRig({ focal, radius, center, resetKey, aspect }: { focal: number; radius: number; center: number; resetKey: string; aspect: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  const prevFocal = useRef(focal)

  // Cadrage initial (et à chaque changement de produit)
  useLayoutEffect(() => {
    camera.fov = fovFor(focal)
    // Le produit (sphère englobante) doit tenir dans le cadre, en largeur comme en hauteur
    const v = (camera.fov * Math.PI) / 360
    const h = Math.atan(Math.tan(v) * aspect)
    const dist = (radius * 1.18) / Math.sin(Math.min(v, h))
    const dir = new THREE.Vector3(0.3, 0.3, 1).normalize()
    camera.position.copy(dir.multiplyScalar(dist).add(new THREE.Vector3(0, center, 0)))
    camera.near = 0.5
    camera.far = radius * 400
    camera.updateProjectionMatrix()
    if (controls) {
      controls.target.set(0, center, 0)
      controls.update()
    }
    prevFocal.current = focal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, controls, aspect])

  // Changer de focale garde le produit à la même taille (on recule ou on avance)
  useEffect(() => {
    if (prevFocal.current === focal) return
    const target = controls?.target ?? new THREE.Vector3(0, center, 0)
    const off = camera.position.clone().sub(target).multiplyScalar(focal / prevFocal.current)
    camera.position.copy(target).add(off)
    camera.fov = fovFor(focal)
    camera.updateProjectionMatrix()
    controls?.update()
    prevFocal.current = focal
  }, [focal, camera, controls, center])
  return null
}

export function Renderer({
  finalRender, samples, fStop, onProgress, onError, apiRef,
}: {
  onError: () => void
  finalRender: boolean
  samples: number
  fStop: number
  onProgress: (n: number, ready: boolean) => void
  apiRef: React.RefObject<RenderApi | null>
}) {
  const { gl, scene, camera, controls } = useThree()
  const pt = useRef<WebGLPathTracer | null>(null)
  const ready = useRef(false)
  const last = useRef(-1)

  useEffect(() => {
    if (!finalRender) return
    let cancelled = false
    const tracer = new WebGLPathTracer(gl)
    tracer.renderDelay = 0
    tracer.fadeDuration = 0
    tracer.minSamples = 1
    tracer.bounces = 8
    tracer.transmissiveBounces = 12
    tracer.filterGlossyFactor = 0.4
    tracer.tiles.set(2, 2)
    const cam = new PhysicalCamera()
    cam.copy(camera as THREE.PerspectiveCamera)
    const target = (controls as unknown as { target?: THREE.Vector3 } | null)?.target ?? new THREE.Vector3()
    cam.focusDistance = camera.position.distanceTo(target)
    cam.fStop = fStop
    cam.apertureBlades = 7
    cam.updateProjectionMatrix()
    const hidden: THREE.Object3D[] = []
    scene.traverse((o) => { if (o.userData.rasterOnly && o.visible) { o.visible = false; hidden.push(o) } })
    ready.current = false
    last.current = -1
    pt.current = tracer
    onProgress(0, false)
    // Préparation au tour suivant (laisse l'interface afficher « Préparation… »)
    const id = setTimeout(() => {
      if (cancelled) return
      try {
        tracer.setScene(scene, cam)
        ready.current = true
      } catch (e) {
        console.error('Rendu final impossible', e)
        onError()
      }
    }, 50)
    return () => {
      cancelled = true
      clearTimeout(id)
      hidden.forEach((o) => (o.visible = true))
      tracer.dispose()
      pt.current = null
      ready.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finalRender])

  // L'aperçu est dessiné par les effets ; ici on ne s'occupe que du rendu final
  useFrame(() => {
    const tracer = pt.current
    if (finalRender && tracer) {
      if (!ready.current) {
        gl.render(scene, camera)
        return
      }
      if (tracer.samples < samples) {
        tracer.renderSample()
        const n = Math.floor(tracer.samples)
        if (n !== last.current) {
          last.current = n
          onProgress(n, true)
        }
      }
      return
    }
    if (finalRender) gl.render(scene, camera)
  }, 2)

  useEffect(() => {
    apiRef.current = {
      snapshot: async (longSide) => {
        const canvas = gl.domElement
        if (!finalRender) {
          // Aperçu : on agrandit le rendu le temps de deux images (avec les effets), puis on capture
          const prev = gl.getPixelRatio()
          const css = gl.domElement.getBoundingClientRect()
          gl.setPixelRatio(longSide / Math.max(css.width, css.height))
          gl.setSize(css.width, css.height, false)
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
          gl.setPixelRatio(prev)
          gl.setSize(css.width, css.height, false)
          if (!blob) throw new Error('export')
          return blob
        }
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
        if (!blob) throw new Error('export')
        return blob
      },
    }
  }, [gl, scene, camera, finalRender, apiRef])
  return null
}

/* ------------------------------------------------------------------ */
/* Scène complète                                                      */
/* ------------------------------------------------------------------ */

export default function StudioScene({
  state, tex, finalRender, samples, dpr, onProgress, onError, onLost, apiRef, resetKey,
}: {
  onLost: () => void
  onError: () => void
  state: StudioState
  tex: Textures
  finalRender: boolean
  samples: number
  dpr: number
  onProgress: (n: number, ready: boolean) => void
  apiRef: React.RefObject<RenderApi | null>
  resetKey: string
}) {
  const box = state.shape === 'box'
  const lift = box && state.acrylic ? CASE.base : 0
  const outer = box
    ? state.acrylic
      ? { w: state.dims.w + 2 * (CASE.gap + CASE.wall), h: state.dims.h + CASE.gap + CASE.base + CASE.wall, d: state.dims.d + 2 * (CASE.gap + CASE.wall) }
      : state.dims
    : state.pose === 'aplat'
      ? { w: state.dims.w, h: state.dims.d, d: state.dims.h }
      : state.dims
  const size = Math.max(outer.w, outer.h, outer.d)
  const footprint = Math.hypot(outer.w, outer.d)
  const base = state.decor === 'podiums' ? podiumHeight(size) : 0
  const center = base + outer.h / 2
  const slabTilt = -0.1
  // à la fermeture de la vue, r3f libère volontairement le contexte WebGL : ce n'est pas une panne
  const alive = useRef(true)
  useLayoutEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const bg = state.decor === 'podiums' ? (PALETTES[state.palette] ?? PALETTES[0]).bg : state.decor === 'cosy' ? '#3a2e25' : state.backdrop.color

  return (
    <Canvas
      dpr={dpr}
      shadows
      gl={{ preserveDrawingBuffer: true, antialias: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.toneMappingExposure = 1
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          if (alive.current) onLost()
        })
      }}
      camera={{ fov: 30, position: [0, 10, 60] }}
    >
      <DevHook />
      <SoftShadows size={22} samples={14} focus={0.4} />
      <color attach="background" args={[bg]} />
      <Suspense fallback={null}>
        <Lights light={state.light} exposure={state.exposure} size={size} centerY={center} />
      </Suspense>
      <Suspense fallback={null}>
        {state.decor === 'studio' && <Sweep size={size} color={state.backdrop.color} fabric={state.backdrop.fabric} />}
        {state.decor === 'podiums' && <PodiumsDecor size={size} footprint={footprint} palette={state.palette} mat={state.podiumMat} />}
        {state.decor === 'cosy' && <CosyDecor size={size} w={outer.w} d={outer.d} props={state.props} />}
      </Suspense>

      <group position={[0, base, 0]} rotation={[0, (state.rotation * Math.PI) / 180, 0]}>
        {box ? (
          <>
            <group position={[0, lift, 0]}>
              <ProductBox dims={state.dims} tex={tex} film={state.film} />
            </group>
            {state.acrylic && <AcrylicCase dims={state.dims} />}
          </>
        ) : state.pose === 'aplat' ? (
          <group position={[0, state.dims.d / 2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <group position={[0, -state.dims.h / 2, 0]}>
              <Slab dims={state.dims} tex={tex} mode={state.slabMode} />
            </group>
          </group>
        ) : (
          <group rotation={[slabTilt, 0, 0]}>
            <Slab dims={state.dims} tex={tex} mode={state.slabMode} />
          </group>
        )}
      </group>

      <OrbitControls
        makeDefault
        enabled={!finalRender}
        enablePan={false}
        minPolarAngle={0.1}
        maxPolarAngle={Math.PI / 2 - 0.02}
        minDistance={size * 0.8}
        maxDistance={size * 6 * Math.max(1, state.focal / 45)}
        minAzimuthAngle={-Math.PI * 0.45}
        maxAzimuthAngle={Math.PI * 0.45}
        target={[0, center, 0]}
      />
      <CameraRig focal={state.focal} radius={Math.hypot(outer.w, outer.h, outer.d) / 2} center={center} resetKey={resetKey} aspect={aspectRatio(state.aspect)} />
      <Effects enabled={!finalRender} size={size} centerY={center} fStop={state.fStop} />
      <Renderer finalRender={finalRender} samples={samples} fStop={state.fStop} onProgress={onProgress} onError={onError} apiRef={apiRef} />
    </Canvas>
  )
}

function DevHook() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  if (import.meta.env.DEV) (window as unknown as { __studio: unknown }).__studio = { camera, controls }
  return null
}
