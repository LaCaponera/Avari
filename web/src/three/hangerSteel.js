// AVARI steel hanger, built in code with Three.js (no external model file).
// A wide suit hanger in brushed steel with a chrome hook and a felt hang tag
// on a cord, lit by a studio environment and casting a soft shadow on the wall
// behind it. Every proportion is a named number below, so the shape stays
// editable. Units: the hanger is 1 unit wide; the origin is the top of the
// neck block, where the hook starts.
import {
  ACESFilmicToneMapping,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const COLORS = {
  steel: '#cdc8c1',
  chrome: '#eeece8',
  felt: '#6b1a22',
  feltEdge: '#4a1016',
  card: '#f6eee6',
  ink: '#1e1c1a',
  red: '#6c1316',
  cord: '#5a141a',
}

export const DIM = {
  tipY: -0.235, // how far the shoulders drop from the neck
  armHeight: 0.072, // arm thickness seen from the front, at the neck
  shoulderHeight: 0.105, // ...and at the shoulder pads
  armDepth: 0.042, // front-to-back thickness at the neck
  shoulderDepth: 0.13, // ...and at the shoulder pads (the flare)
  neck: { w: 0.075, h: 0.06, d: 0.06 },
  hookStem: 0.075,
  hookRadius: 0.068,
  hookTube: 0.0105,
  hookArc: Math.PI * 1.32,
  tag: { w: 0.095, h: 0.215, d: 0.005, anchorX: 0.115, cord: 0.075 },
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Centerline of the arms, seen from the front: the neck at (0, 0), the tips low
// on each side.
function armCurve() {
  const half = [
    [0, -0.028],
    [0.09, -0.05],
    [0.21, -0.105],
    [0.33, -0.16],
    [0.43, -0.205],
    [0.5, DIM.tipY],
  ]
  const pts = [
    ...half
      .slice(1)
      .reverse()
      .map(([x, y]) => [-x, y]),
    ...half,
  ]
  return new CatmullRomCurve3(
    pts.map(([x, y]) => new Vector3(x, y, 0)),
    false,
    'centripetal',
  )
}

// Sweeps a rounded-rectangle (superellipse) section along the arm curve. The
// section grows toward the shoulders and closes into round caps at the tips.
function armsGeometry() {
  const curve = armCurve()
  const SEG = 260
  const RING = 40
  const P = 3.2 // superellipse exponent: 2 = ellipse, higher = boxier
  const pos = []
  const idx = []
  const tangent = new Vector3()
  const up = new Vector3()
  const z = new Vector3(0, 0, 1)
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG
    const p = curve.getPoint(t)
    curve.getTangent(t, tangent)
    up.crossVectors(z, tangent).normalize() // in-plane normal, points "up"
    const s = Math.abs(t - 0.5) * 2 // 0 at the neck, 1 at a tip
    // Slightly slimmer mid-arm, then a long, smooth flare into the shoulder pad.
    const waist = 1 - 0.12 * Math.sin(Math.PI * smooth(0.12, 0.7, s))
    let h = (DIM.armHeight + (DIM.shoulderHeight - DIM.armHeight) * smooth(0.55, 0.97, s)) * waist
    let d = (DIM.armDepth + (DIM.shoulderDepth - DIM.armDepth) * smooth(0.35, 0.97, s) ** 1.4) * waist
    // Round caps at both tips.
    const cap = s > 0.95 ? Math.sqrt(Math.max(0, 1 - ((s - 0.95) / 0.05) ** 2)) : 1
    h *= cap
    d *= Math.max(cap, 0.0001)
    for (let j = 0; j < RING; j++) {
      const a = (j / RING) * Math.PI * 2
      const c = Math.cos(a)
      const sn = Math.sin(a)
      const sx = Math.sign(c) * Math.abs(c) ** (2 / P)
      const sy = Math.sign(sn) * Math.abs(sn) ** (2 / P)
      // The top edge sits on the curve; the arm hangs below it a little.
      const off = (h / 2) * sx - h * 0.1
      pos.push(p.x + up.x * off, p.y + up.y * off, (d / 2) * sy)
    }
  }
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < RING; j++) {
      const a = i * RING + j
      const b = i * RING + ((j + 1) % RING)
      const c = (i + 1) * RING + j
      const e = (i + 1) * RING + ((j + 1) % RING)
      idx.push(a, c, b, b, c, e)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Fine horizontal streaks: the brushed finish, used as a roughness map.
function brushedTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 64
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#8a8a8a'
  ctx.fillRect(0, 0, c.width, c.height)
  for (let i = 0; i < 900; i++) {
    const y = Math.random() * c.height
    const v = 110 + Math.random() * 70
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`
    ctx.fillRect(Math.random() * c.width, y, 40 + Math.random() * 300, 1)
  }
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

async function tagFaces(piece) {
  const W = 380
  const H = Math.round((W * DIM.tag.h) / DIM.tag.w)
  const make = () => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    return c
  }
  try {
    await Promise.all([document.fonts.load('600 40px Switzer'), document.fonts.load('400 40px Gambetta')])
  } catch {
    /* system fonts are fine */
  }
  const hole = (ctx) => {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(W / 2, H * 0.085, W * 0.085, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  // Front: felt red with a stitched edge.
  const front = make()
  let ctx = front.getContext('2d')
  roundRect(ctx, 0, 0, W, H, 22)
  ctx.fillStyle = COLORS.felt
  ctx.fill()
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.05)`
    ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2)
  }
  ctx.setLineDash([12, 9])
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(246,238,230,0.32)'
  roundRect(ctx, 16, 16, W - 32, H - 32, 14)
  ctx.stroke()
  hole(ctx)

  // Back: a cream card with the lead piece.
  const back = make()
  ctx = back.getContext('2d')
  roundRect(ctx, 0, 0, W, H, 22)
  ctx.fillStyle = COLORS.card
  ctx.fill()
  ctx.fillStyle = COLORS.ink
  ctx.textAlign = 'center'
  if (piece) {
    ctx.font = '600 66px Switzer, sans-serif'
    ctx.fillText(piece.ref, W / 2, H * 0.32, W * 0.86)
    ctx.fillStyle = COLORS.red
    ctx.fillRect(W * 0.2, H * 0.37, W * 0.6, 5)
    ctx.fillStyle = '#5c5752'
    ctx.font = '500 44px Switzer, sans-serif'
    ctx.fillText(piece.brand || piece.garment, W / 2, H * 0.5, W * 0.86)
    ctx.fillText(`Talla ${piece.size}`, W / 2, H * 0.6, W * 0.86)
    ctx.fillStyle = COLORS.ink
    ctx.font = '400 96px Gambetta, serif'
    ctx.fillText(piece.priceLabel, W / 2, H * 0.82, W * 0.9)
  } else {
    ctx.font = '400 72px Gambetta, serif'
    ctx.fillText('AVARI', W / 2, H * 0.55)
  }
  hole(ctx)
  const tex = (c) => {
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  return { front: tex(front), back: tex(back) }
}

export async function buildSteelHanger(piece) {
  const root = new Group() // pivot: top of the neck
  const body = new Group()
  root.add(body)

  const brushed = brushedTexture()
  brushed.repeat.set(3, 1)
  const steel = new MeshPhysicalMaterial({
    color: COLORS.steel,
    metalness: 1,
    roughness: 0.34,
    roughnessMap: brushed,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
  })
  const chrome = new MeshPhysicalMaterial({ color: COLORS.chrome, metalness: 1, roughness: 0.07 })

  const arms = new Mesh(armsGeometry(), steel)
  arms.castShadow = true
  body.add(arms)

  const { w, h, d } = DIM.neck
  const neck = new Mesh(new RoundedBoxGeometry(w, h, d, 4, 0.012), steel)
  neck.position.set(0, -h / 2 + 0.006, 0)
  neck.castShadow = true
  body.add(neck)

  // Hook: a stem up from the neck, then a curl that opens on the left.
  const stem = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0, DIM.hookStem, 0)]), 8, DIM.hookTube, 16), chrome)
  stem.castShadow = true
  body.add(stem)
  const curl = new Mesh(new TorusGeometry(DIM.hookRadius, DIM.hookTube, 16, 80, DIM.hookArc), chrome)
  curl.rotation.z = -Math.PI // starts at the stem top and curls over to the left
  curl.position.set(DIM.hookRadius, DIM.hookStem, 0)
  curl.castShadow = true
  body.add(curl)
  const tipAngle = -Math.PI + DIM.hookArc
  const ball = new Mesh(new SphereGeometry(DIM.hookTube * 1.55, 16, 12), chrome)
  ball.position.set(DIM.hookRadius + Math.cos(tipAngle) * DIM.hookRadius, DIM.hookStem + Math.sin(tipAngle) * DIM.hookRadius, 0)
  body.add(ball)
  const collar = new Mesh(new TorusGeometry(DIM.hookTube * 1.6, DIM.hookTube * 0.6, 10, 24), chrome)
  collar.rotation.x = Math.PI / 2
  collar.position.y = 0.004
  body.add(collar)

  // Hang tag on a cord, tied around the right arm near the neck.
  const T = DIM.tag
  const armAt = armCurve().getPoint(0.5 + T.anchorX)
  const tagPivot = new Group()
  tagPivot.position.set(T.anchorX, armAt.y - DIM.armHeight * 0.55, DIM.armDepth / 2 + 0.006)
  body.add(tagPivot)
  const cordMat = new MeshStandardMaterial({ color: COLORS.cord, roughness: 0.8 })
  const cord = new Mesh(
    new TubeGeometry(
      new CatmullRomCurve3([new Vector3(-0.006, 0.018, -0.01), new Vector3(0, 0, 0), new Vector3(0.002, -T.cord * 0.5, 0.001), new Vector3(0, -T.cord, 0)]),
      24,
      0.0022,
      8,
    ),
    cordMat,
  )
  cord.castShadow = true
  tagPivot.add(cord)

  const tag = new Group() // flips around its vertical axis
  tag.position.y = -T.cord
  tagPivot.add(tag)
  const { front, back } = await tagFaces(piece)
  const core = new Mesh(
    new RoundedBoxGeometry(T.w * 0.985, T.h * 0.985, T.d, 3, T.d * 0.45),
    new MeshStandardMaterial({ color: COLORS.feltEdge, roughness: 0.9 }),
  )
  core.position.y = -T.h / 2 + T.h * 0.085
  core.castShadow = true
  tag.add(core)
  const faceGeo = new PlaneGeometry(T.w, T.h)
  // Printed faces: unlit so the AVARI red and the type stay exact.
  const frontFace = new Mesh(faceGeo, new MeshBasicMaterial({ map: front, toneMapped: false, transparent: true, alphaTest: 0.5 }))
  frontFace.position.set(0, core.position.y, T.d / 2 + 0.0004)
  tag.add(frontFace)
  const backFace = new Mesh(faceGeo, new MeshBasicMaterial({ map: back, toneMapped: false, transparent: true, alphaTest: 0.5 }))
  backFace.position.set(0, core.position.y, -T.d / 2 - 0.0004)
  backFace.rotation.y = Math.PI
  tag.add(backFace)
  const grommet = new Mesh(new TorusGeometry(T.w * 0.105, T.w * 0.03, 12, 32), chrome)
  grommet.position.set(0, 0, 0)
  tag.add(grommet)

  return { root, body, tagPivot, tag, materials: { steel, chrome }, textures: { brushed, front, back } }
}

// Pose for the scroll story. p: 0..1 across the pinned section. t: seconds.
export const STORY = {
  enter: [0.0, 0.12], // drops in from above and settles
  turn: [0.14, 0.46], // one full turn
  closeup: [0.44, 0.62], // camera moves to the tag; it swings and flips
  flip: [0.5, 0.62],
  back: [0.7, 0.86], // camera pulls back to the whole hanger
}

const span = ([a, b], p) => smooth(a, b, p)

export function poseAt(parts, p, t, pointerX = 0) {
  const enter = span(STORY.enter, p)
  const turn = span(STORY.turn, p)
  const flip = span(STORY.flip, p)
  const swingIn = span([0.44, 0.56], p) * (1 - span([0.6, 0.74], p))
  const idle = Math.sin(t * 0.8) * 0.02

  parts.root.position.y = (1 - enter) * 0.45
  parts.root.rotation.z = (1 - enter) * 0.25 + idle
  parts.body.rotation.y = -Math.PI * 2 * turn + (1 - enter) * 0.6 + pointerX * 0.12 + Math.sin(t * 0.4) * 0.04
  // The tag swings forward on its cord while the camera comes close, and turns over.
  parts.tagPivot.rotation.x = -0.35 * swingIn * Math.sin(p * 60)
  parts.tagPivot.rotation.z = 0.18 * Math.sin(Math.PI * span([0.42, 0.66], p)) + Math.sin(t * 1.3) * 0.03
  parts.tag.rotation.y = Math.PI * flip
}

// Camera framing: from the whole hanger to a close-up of the tag and back.
// Wide: the hanger fills ~75% of the width on desktop, the upper part of the
// screen on phones; the story text sits in the free wall space below it.
export function cameraAt(p, aspect) {
  const close = span(STORY.closeup, p) * (1 - span(STORY.back, p))
  const portrait = aspect < 0.8
  const wide = portrait ? { x: 0, y: -0.62, z: Math.min(6.2, 1.16 / aspect / (2 * Math.tan((13 * Math.PI) / 180))) } : { x: 0, y: -0.1, z: 2.3 }
  const tight = { x: DIM.tag.anchorX + 0.005, y: -0.25, z: portrait ? 1.05 : 0.7, lookY: -0.25 }
  const mix = (a, b) => a + (b - a) * close
  return { x: mix(wide.x, tight.x), y: mix(wide.y, tight.y), z: mix(wide.z, tight.z), lookY: mix(wide.y, tight.lookY) }
}

export async function createSteelStage({ host, piece, onReady }) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.02).texture
  scene.environment = envTex
  scene.environmentIntensity = 0.9

  const hemi = new HemisphereLight(new Color('#fff8ef'), new Color('#d9cfc2'), 0.4)
  scene.add(hemi)
  const key = new DirectionalLight(new Color('#fff4e6'), 1.6)
  key.position.set(-0.8, 1.4, 2.6)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -1
  key.shadow.camera.right = 1
  key.shadow.camera.top = 1
  key.shadow.camera.bottom = -1
  key.shadow.radius = 8
  key.shadow.blurSamples = 16
  key.shadow.bias = -0.0004
  scene.add(key)

  // The wall: invisible, it only receives the hanger's soft shadow.
  const wall = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.09, side: DoubleSide }))
  wall.position.z = -0.24
  wall.receiveShadow = true
  scene.add(wall)

  const parts = await buildSteelHanger(piece)
  parts.root.position.y = 0
  scene.add(parts.root)

  const camera = new PerspectiveCamera(26, 1, 0.05, 50)
  let w = 1
  let h = 1

  function resize() {
    const box = host.getBoundingClientRect()
    w = Math.max(1, box.width)
    h = Math.max(1, box.height)
    const mobile = w < 760
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }

  let progress = 0
  let pointerX = 0
  function render(time = 0) {
    const t = time / 1000
    poseAt(parts, progress, t, pointerX)
    const cam = cameraAt(progress, w / h)
    // On wide screens the hanger sits right of center; text lives on the left.
    // On wide screens the hanger sits right of center; the story text owns the left column.
    const close = span(STORY.closeup, progress) * (1 - span(STORY.back, progress))
    const shift = w / h > 1.15 ? 0.33 * (1 - close) : 0
    camera.position.set(cam.x - shift, cam.y, cam.z)
    camera.lookAt(cam.x - shift, cam.lookY, 0)
    renderer.render(scene, camera)
  }

  host.appendChild(canvas)
  resize()
  render(0)
  onReady?.()

  return {
    canvas,
    resize,
    render,
    setProgress: (p) => (progress = p),
    setPointer: (x) => (pointerX = x),
    dispose() {
      renderer.dispose()
      pmrem.dispose()
      envTex.dispose()
      Object.values(parts.textures).forEach((t) => t.dispose())
      scene.traverse((o) => {
        o.geometry?.dispose()
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
        mats.forEach((m) => m.dispose())
      })
      canvas.remove()
    },
  }
}
