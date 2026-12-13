import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { ENVS, type EnvPreset } from './presets'
import { SLOT_SIZES, slotPose, solveCamera, toPx, type Plate, type PlateSlot } from './plate'
import { Renderer, roundedRect, useTex, type RenderApi } from './Scene'

const ASSETS = `${import.meta.env.BASE_URL}studio/`
/** Les items sont un peu plus grands que l'objet d'origine pour le recouvrir entièrement. */
const COVER = 1.03

/** Item posé à plat : face photo vers le haut, haut de l'item vers l'arrière de la table (−Z). */
function FlatItem({ slot, canvas, index, plate, cam }: {
  slot: PlateSlot
  canvas?: HTMLCanvasElement
  index: number
  plate: Plate
  cam: ReturnType<typeof solveCamera>
}) {
  const size = SLOT_SIZES[slot.kind]
  const W = plate.image.width, H = plate.image.height
  const pose = useMemo(() => slotPose(toPx(slot.quad, W, H), cam, W, H, size.d), [slot.quad, cam, W, H, size.d])
  const w = size.w * COVER, h = size.h * COVER, d = size.d
  const radius = slot.kind === 'card' ? 0.32 : slot.kind === 'slab' ? 0.18 : 0.12
  const face = useMemo(() => roundedRect(w, h, radius), [w, h, radius])
  useEffect(() => () => face.dispose(), [face])
  const map = useTex(canvas)
  // les emplacements suivants passent par-dessus les précédents (cartes qui se chevauchent)
  const y = index * 0.02
  const edge =
    slot.kind === 'slab'
      ? <meshPhysicalMaterial color="#e9ecef" roughness={0.18} transmission={0.35} thickness={d} ior={1.49} clearcoat={1} clearcoatRoughness={0.05} />
      : slot.kind === 'card'
        ? <meshStandardMaterial color="#cfd3d8" roughness={0.6} />
        : <meshPhysicalMaterial color="#d9dce0" roughness={0.3} metalness={0.6} clearcoat={0.6} />
  return (
    <group position={[pose.x, y, pose.z]} rotation={[0, pose.angle, 0]}>
      <group rotation={[-Math.PI / 2, 0, 0]}>
        {d > 0.1 ? (
          <RoundedBox args={[w, h, d]} radius={Math.min(radius, d / 2.01)} smoothness={3} position={[0, 0, d / 2]}>
            {edge}
          </RoundedBox>
        ) : (
          <mesh position={[0, 0, d / 2]}>
            <boxGeometry args={[w - radius * 0.6, h - radius * 0.6, d]} />
            {edge}
          </mesh>
        )}
        <mesh geometry={face} position={[0, 0, d + 0.006]}>
          <meshPhysicalMaterial
            key={map?.uuid ?? 'vide'}
            map={map}
            color={map ? '#ffffff' : '#c9ccd2'}
            roughness={slot.kind === 'card' ? 0.32 : 0.28}
            metalness={slot.kind === 'booster' ? 0.25 : 0}
            clearcoat={slot.kind === 'card' ? 0.3 : 1}
            clearcoatRoughness={0.06}
          />
        </mesh>
      </group>
    </group>
  )
}

/** Appareil photo figé, recalculé à partir des coins du premier emplacement. */
function FixedCamera({ cam }: { cam: ReturnType<typeof solveCamera> }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  useLayoutEffect(() => {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    cam.matrix.decompose(p, q, s)
    camera.position.copy(p)
    camera.quaternion.copy(q)
    camera.fov = cam.fov
    camera.near = 1
    camera.far = 3000
    camera.aspect = size.width / size.height
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if (import.meta.env.DEV) (window as unknown as { __mockup: unknown }).__mockup = { camera, cam }
  }, [cam, camera, size])
  return null
}

function Exposure({ value }: { value: number }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.toneMappingExposure = value
  }, [gl, value])
  return null
}

export default function MockupScene({ plate, textures, finalRender, samples, dpr, onProgress, onError, onLost, apiRef }: {
  plate: Plate
  textures: Record<number, HTMLCanvasElement | undefined>
  finalRender: boolean
  samples: number
  dpr: number
  onProgress: (n: number, ready: boolean) => void
  onError: () => void
  onLost: () => void
  apiRef: React.RefObject<RenderApi | null>
}) {
  const W = plate.image.width, H = plate.image.height
  const ref0 = plate.slots[0]
  const cam = useMemo(() => {
    const s = SLOT_SIZES[ref0.kind]
    return solveCamera(toPx(ref0.quad, W, H), s.w, s.h, s.d, W, H)
  }, [ref0, W, H])
  const look = plate.look
  const env = ENVS[look.env as EnvPreset] ?? ENVS.softbox
  // à la fermeture de la vue, r3f libère volontairement le contexte WebGL : ce n'est pas une panne
  const alive = useRef(true)
  useLayoutEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  return (
    <Canvas
      dpr={dpr}
      gl={{ alpha: true, preserveDrawingBuffer: true, antialias: true }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.setClearColor(0x000000, 0)
        scene.background = null
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          if (alive.current) onLost()
        })
      }}
      camera={{ fov: cam.fov, near: 1, far: 3000 }}
    >
      <FixedCamera cam={cam} />
      <Exposure value={look.exposure} />
      <Suspense fallback={null}>
        <Environment
          files={`${ASSETS}hdri/${env.file}.hdr`}
          environmentIntensity={look.envIntensity * (env.gain ?? 1)}
          environmentRotation={[0, (look.envRotation * Math.PI) / 180, 0]}
          resolution={256}
        />
      </Suspense>
      {plate.slots.map((slot, i) => (
        <FlatItem key={i} slot={slot} index={i} canvas={textures[i]} plate={plate} cam={cam} />
      ))}
      <Renderer finalRender={finalRender} samples={samples} fStop={22} onProgress={onProgress} onError={onError} apiRef={apiRef} />
      {!finalRender && <RasterLoop />}
    </Canvas>
  )
}

/** Aperçu : rendu simple à chaque image (le moteur de rendu final prend le relais ensuite). */
function RasterLoop() {
  useFrame(({ gl, scene, camera }) => gl.render(scene, camera), 1)
  return null
}
