import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { PhysicalCamera, WebGLPathTracer } from 'three-gpu-pathtracer'
import { fabricNoise } from './imaging'
import { RIGS, aspectRatio, kelvin, type Backdrop, type Dims, type Face, type StudioState } from './presets'

export type Textures = Partial<Record<Face, HTMLCanvasElement>> & { content?: HTMLCanvasElement; label?: HTMLCanvasElement }

export type RenderApi = {
  /** Image PNG de la vue actuelle (rendu final si terminé, sinon aperçu haute définition). */
  snapshot: (longSide: number) => Promise<Blob>
}

/* ------------------------------------------------------------------ */
/* Matériaux                                                           */
/* ------------------------------------------------------------------ */

function useTex(c?: HTMLCanvasElement, repeat?: number) {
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
    <mesh position={[0, dims.h / 2, 0]} material={mats}>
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
        <mesh key={k} material={magnet} position={[sx * (W / 2 - inset), lidY + t / 2 - 0.06, sz * (D / 2 - inset)]}>
          <cylinderGeometry args={[0.32, 0.32, 0.14, 24]} />
        </mesh>
      ))}
    </group>
  )
}

function Slab({ dims, tex, mode }: { dims: Dims; tex: Textures; mode: 'photo' | 'carte' }) {
  const content = useTex(tex.content)
  const label = useTex(tex.label)
  const shell = useMemo(() => acrylic(dims.d), [dims.d])
  useEffect(() => () => shell.dispose(), [shell])
  const lw = dims.w * 0.88
  const lh = lw * (300 / 1024)
  const cardW = 6.3, cardH = 8.8
  return (
    <group position={[0, dims.h / 2, 0]}>
      <RoundedBox args={[dims.w, dims.h, dims.d]} radius={0.16} smoothness={4} material={shell} />
      {mode === 'photo' ? (
        <mesh>
          <planeGeometry args={[dims.w * 0.9, dims.h * 0.93]} />
          <meshPhysicalMaterial map={content} color={content ? '#ffffff' : '#dddddd'} roughness={0.35} side={THREE.DoubleSide} />
        </mesh>
      ) : (
        <>
          <mesh position={[0, dims.h / 2 - 0.45 - lh / 2, 0]}>
            <planeGeometry args={[lw, lh]} />
            <meshPhysicalMaterial map={label} roughness={0.5} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, dims.h / 2 - 0.45 - lh - 0.35 - cardH / 2, 0]}>
            <planeGeometry args={[cardW, cardH]} />
            <meshPhysicalMaterial map={content} color={content ? '#ffffff' : '#dddddd'} roughness={0.28} metalness={0.05} side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
    </group>
  )
}

/** Fond courbe de studio (sol → arrondi → mur), comme un cyclo ou une boîte lumineuse. */
function Sweep({ size, backdrop }: { size: number; backdrop: Backdrop }) {
  const geom = useMemo(() => {
    const S = size
    // Très grand : la caméra ne doit jamais pouvoir sortir du fond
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
        uv.push(i / xs, lens[j] / width)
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
  }, [size])
  useEffect(() => () => geom.dispose(), [geom])
  const noiseCanvas = useMemo(() => (backdrop.fabric ? fabricNoise() : undefined), [backdrop.fabric])
  const noise = useTex(noiseCanvas, 60)
  return (
    <mesh geometry={geom}>
      <meshPhysicalMaterial
        key={backdrop.fabric ? 'f' : 'p'}
        color={backdrop.color}
        roughness={backdrop.fabric ? 1 : 0.85}
        roughnessMap={noise}
        bumpMap={noise}
        bumpScale={backdrop.fabric ? 0.6 : 0}
        sheen={backdrop.fabric ? 1 : 0}
        sheenColor={backdrop.fabric ? '#5a5a5a' : '#000000'}
        sheenRoughness={0.55}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/* Éclairage                                                           */
/* ------------------------------------------------------------------ */

function Lights({ light }: { light: StudioState['light'] }) {
  const white = kelvin(light.kelvin)
  const amb = Math.round(light.ambient * 150)
  // Un seul environnement, mis à jour en continu : le recréer à chaque réglage
  // épuisait la carte graphique (écran noir).
  return (
    <Environment resolution={256} frames={Infinity}>
      <color attach="background" args={[`rgb(${amb},${amb},${amb})`]} />
      <group rotation={[0, (light.rotation * Math.PI) / 180, 0]}>
        {RIGS[light.preset].map((s, k) => {
          const len = Math.hypot(...s.pos)
          const pos = s.pos.map((v) => (v / len) * 10) as [number, number, number]
          return (
            <Lightformer
              key={k}
              form={s.form}
              intensity={s.intensity * light.intensity * 2.2}
              color={s.color ?? white}
              scale={[s.scale[0], s.scale[1], 1]}
              position={pos}
              target={[0, 0, 0]}
            />
          )
        })}
      </group>
    </Environment>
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

function Renderer({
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
    gl.render(scene, camera)
  }, 1)

  useEffect(() => {
    apiRef.current = {
      snapshot: async (longSide) => {
        const canvas = gl.domElement
        if (!finalRender) {
          // Aperçu : on refait une image à la taille demandée
          const prev = gl.getPixelRatio()
          const css = gl.domElement.getBoundingClientRect()
          gl.setPixelRatio(longSide / Math.max(css.width, css.height))
          gl.setSize(css.width, css.height, false)
          gl.render(scene, camera)
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
          gl.setPixelRatio(prev)
          gl.setSize(css.width, css.height, false)
          gl.render(scene, camera)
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
  const center = outer.h / 2
  const slabTilt = -0.1

  return (
    <Canvas
      dpr={dpr}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          onLost()
        })
      }}
      camera={{ fov: 30, position: [0, 10, 60] }}
    >
      <ToneExposure exposure={state.exposure} />
      <color attach="background" args={[state.backdrop.color]} />
      <Lights light={state.light} />
      <Sweep size={size} backdrop={state.backdrop} />

      <group rotation={[0, (state.rotation * Math.PI) / 180, 0]}>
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

      <ContactShadows userData={{ rasterOnly: true }} position={[0, 0.02, 0]} scale={size * 3} far={size} blur={2.4} opacity={0.55} resolution={512} />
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
      <Renderer finalRender={finalRender} samples={samples} fStop={state.fStop} onProgress={onProgress} onError={onError} apiRef={apiRef} />
    </Canvas>
  )
}

function ToneExposure({ exposure }: { exposure: number }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  if (import.meta.env.DEV) (window as unknown as { __studio: unknown }).__studio = { camera, controls }
  useEffect(() => {
    gl.toneMappingExposure = exposure
  }, [gl, exposure])
  return null
}
