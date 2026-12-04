// AVARI scroll signature: a charcoal hanger with a red hang tag, hanging from
// the hero rail. Built from code (Three.js primitives) so it stays editable:
// every proportion below is a named number. Blender was not available, so this
// module IS the editable source; tools/export-hanger.mjs exports it to
// web/public/three/hanger.glb and the static fallback image.
//
// Units: the hanger is 1 unit wide, the hook top sits on the rail at y = 0.
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export const COLORS = {
  ink: '#1e1c1a',
  steel: '#77716a',
  brushed: '#b8b3ab', // steel finish: arms
  chrome: '#d9d6d0', // steel finish: hook and bar
  red: '#6c1316',
  cream: '#f6eee6',
}

const DIM = {
  hookRadius: 0.04,
  hookTube: 0.0085,
  hookCenterY: -0.03, // the hook top clears the rail line by a hair
  hookArc: Math.PI * 1.22,
  neckBottom: -0.155,
  shoulderTube: 0.021,
  tipY: -0.37,
  bar: 0.0075,
  tagW: 0.3,
  tagH: 0.43,
  tagDepth: 0.005,
  tagAnchorX: 0.27, // where the string is tied on the right arm
  stringLen: 0.09,
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function shoulderCurve() {
  const pts = [
    [-0.5, DIM.tipY],
    [-0.36, -0.3],
    [-0.18, -0.212],
    [0, -0.165],
    [0.18, -0.212],
    [0.36, -0.3],
    [0.5, DIM.tipY],
  ]
  return new CatmullRomCurve3(pts.map(([x, y]) => new Vector3(x, y, 0)))
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

async function tagTextures(piece) {
  const W = 360
  const H = 516 // same ratio as tagW:tagH
  const make = () => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    return c
  }
  try {
    await Promise.all([document.fonts.load('600 40px Switzer'), document.fonts.load('400 40px Gambetta')])
  } catch {
    /* system fallback fonts are fine */
  }
  const hole = (ctx, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(W / 2, 40, 13, 0, Math.PI * 2)
    ctx.fill()
  }

  // Front: AVARI red with the cream wordmark.
  const front = make()
  let ctx = front.getContext('2d')
  ctx.fillStyle = COLORS.red
  ctx.fillRect(0, 0, W, H)
  hole(ctx, '#3d0b0d')
  const mark = await loadImage('/brand/avari-wordmark-cream.png')
  if (mark) {
    const mw = W * 0.74
    const mh = (mw * mark.height) / mark.width
    ctx.drawImage(mark, (W - mw) / 2, H * 0.47 - mh / 2, mw, mh)
  }

  // Back: cream, with the real reference of the first piece of the drop.
  const back = make()
  ctx = back.getContext('2d')
  ctx.fillStyle = COLORS.cream
  ctx.fillRect(0, 0, W, H)
  hole(ctx, '#c9bfb2')
  ctx.fillStyle = COLORS.ink
  ctx.textAlign = 'center'
  if (piece) {
    // Only what reads at hanger size: the reference, the size and the price.
    ctx.font = '600 80px Switzer, sans-serif'
    ctx.fillText(piece.ref, W / 2, 178, W * 0.9)
    ctx.fillStyle = COLORS.red
    ctx.fillRect(W * 0.16, 214, W * 0.68, 5)
    ctx.fillStyle = COLORS.ink
    ctx.font = '500 52px Switzer, sans-serif'
    ctx.fillText(`Talla ${piece.size}`, W / 2, 304, W * 0.9)
    ctx.font = '600 76px Switzer, sans-serif'
    ctx.fillText(piece.priceLabel, W / 2, 420, W * 0.9)
  } else {
    ctx.font = '400 56px Gambetta, serif'
    ctx.fillText('Último', W / 2, 250)
    ctx.fillText('drop', W / 2, 312)
  }

  const toTexture = (canvas) => {
    const t = new CanvasTexture(canvas)
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  return { front: toTexture(front), back: toTexture(back) }
}

const tagFace = (map) =>
  new MeshBasicMaterial({ map, toneMapped: false })

// finish: 'lacquer' (charcoal arms, the original) or 'steel' (brushed steel
// arms, used by the home page feature section).
export async function buildHanger(piece, { finish = 'lacquer' } = {}) {
  const root = new Group() // pivot = hook top, on the rail
  const body = new Group()
  root.add(body)

  const lacquer =
    finish === 'steel'
      ? new MeshStandardMaterial({ color: COLORS.brushed, roughness: 0.24, metalness: 1 })
      : new MeshStandardMaterial({ color: COLORS.ink, roughness: 0.32, metalness: 0.05 })
  const steel = new MeshStandardMaterial({ color: finish === 'steel' ? COLORS.chrome : COLORS.steel, roughness: finish === 'steel' ? 0.12 : 0.28, metalness: 1 })
  const redSide = new MeshBasicMaterial({ color: '#4a0d0f', toneMapped: false })

  // Hook: rises from the neck, curls over the rail and opens on the far side.
  // The arc starts at the neck (angle 0) and runs counter-clockwise.
  const hook = new Mesh(new TorusGeometry(DIM.hookRadius, DIM.hookTube, 12, 48, DIM.hookArc), steel)
  hook.position.set(-DIM.hookRadius, DIM.hookCenterY, 0)
  body.add(hook)
  const hookEnd = new Mesh(new SphereGeometry(DIM.hookTube, 12, 8), steel)
  hookEnd.position.set(-DIM.hookRadius + Math.cos(DIM.hookArc) * DIM.hookRadius, DIM.hookCenterY + Math.sin(DIM.hookArc) * DIM.hookRadius, 0)
  body.add(hookEnd)
  const neck = new Mesh(new CylinderGeometry(DIM.hookTube, DIM.hookTube, DIM.hookCenterY - DIM.neckBottom, 12), steel)
  neck.position.y = (DIM.hookCenterY + DIM.neckBottom) / 2
  body.add(neck)

  // Shoulders, flattened front to back like a wooden suit hanger.
  const shoulders = new Mesh(new TubeGeometry(shoulderCurve(), 96, DIM.shoulderTube, 16, false), lacquer)
  shoulders.scale.z = 1.6
  body.add(shoulders)
  for (const x of [-0.5, 0.5]) {
    const cap = new Mesh(new SphereGeometry(DIM.shoulderTube, 16, 12), lacquer)
    cap.position.set(x, DIM.tipY, 0)
    cap.scale.z = 1.6
    body.add(cap)
  }
  const bar = new Mesh(new CylinderGeometry(DIM.bar, DIM.bar, 0.98, 12), steel)
  bar.rotation.z = Math.PI / 2
  bar.position.y = DIM.tipY
  body.add(bar)

  // Hang tag on a string, tied to the right arm.
  const tagPivot = new Group()
  const anchorY = shoulderCurve().getPoint(DIM.tagAnchorX + 0.5).y // x runs -0.5..0.5 as t runs 0..1
  tagPivot.position.set(DIM.tagAnchorX, anchorY - DIM.shoulderTube, 0.01)
  body.add(tagPivot)
  const string = new Mesh(new CylinderGeometry(0.0022, 0.0022, DIM.stringLen, 6), new MeshStandardMaterial({ color: COLORS.cream, roughness: 1 }))
  string.position.y = -DIM.stringLen / 2
  tagPivot.add(string)
  const { front, back } = await tagTextures(piece)
  const tag = new Mesh(new BoxGeometry(DIM.tagW, DIM.tagH, DIM.tagDepth), [
    redSide,
    redSide,
    redSide,
    redSide,
    // Printed faces are unlit so AVARI red stays exact under tone mapping.
    tagFace(front),
    tagFace(back),
  ])
  // The string meets the tag at its punched hole.
  tag.position.y = -DIM.stringLen - DIM.tagH / 2 + DIM.tagH * (40 / 516)
  tagPivot.add(tag)

  return { root, body, tagPivot, tag }
}

// Pose for a scroll progress p in [0, 1] (0: hero at rest, 1: hero scrolled away).
// Reverses exactly when p goes back down.
export function applyPose(parts, p, t, pointerX = 0) {
  // The whole story finishes before the hero's bottom edge reaches the tag.
  const turn = smooth(0.03, 0.34, p) // the hanger turns to show its depth
  const flip = smooth(0.08, 0.3, p) // the tag shows its back: the real piece
  const leave = smooth(0.36, 0.6, p) // the drop arrives: slide along the rail, shrink
  const idle = Math.sin(t * 0.9) * 0.035 * (1 - leave * 0.5)

  parts.body.rotation.y = -0.85 * turn + pointerX * 0.18 + Math.sin(t * 0.45) * 0.06
  parts.root.rotation.z = idle
  parts.tagPivot.rotation.y = Math.PI * flip
  parts.tagPivot.rotation.z = 0.28 * Math.sin(Math.PI * smooth(0.03, 0.45, p)) - idle * 0.6
  return leave
}

// Pose for the home feature section: p runs 0..1 while the section is pinned.
// The hanger makes one full turn (it ends facing front again) and the tag
// flips on the way, so the piece's ref, size and price face the viewer.
export function applyFeaturePose(parts, p, t, pointerX = 0) {
  const turn = smooth(0.02, 0.62, p)
  const flip = smooth(0.18, 0.42, p)
  const idle = Math.sin(t * 0.9) * 0.03
  parts.body.rotation.y = -Math.PI * 2 * turn + pointerX * 0.15 + Math.sin(t * 0.45) * 0.05
  parts.root.rotation.z = idle
  parts.tagPivot.rotation.y = Math.PI * flip
  parts.tagPivot.rotation.z = 0.22 * Math.sin(Math.PI * smooth(0.0, 0.5, p)) - idle * 0.6
  return 0
}

// Creates the live stage inside `host` (a positioned element). `probe` is an
// element whose box gives the anchor (left), rail (top) and hanger width.
export async function createStage({ host, probe, piece, onReady, mode = 'hero', finish = 'lacquer' }) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.setClearColor(0x000000, 0)
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  const key = new DirectionalLight(new Color('#fff6ea'), 1.4)
  key.position.set(-2, 3, 4)
  scene.add(key)

  const parts = await buildHanger(piece, { finish })
  scene.add(parts.root)

  const FOV = 18
  const camera = new PerspectiveCamera(FOV, 1, 10, 100000)
  const layout = { w: 1, h: 1, x: 0, y: 0, size: 100 }

  function resize() {
    const box = host.getBoundingClientRect()
    const pb = probe.getBoundingClientRect()
    layout.w = Math.max(1, box.width)
    layout.h = Math.max(1, box.height)
    layout.x = pb.left - box.left
    layout.y = pb.top - box.top
    layout.size = pb.width
    const mobile = layout.w < 640
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5))
    renderer.setSize(layout.w, layout.h, false)
    // 1 world unit = 1 CSS pixel on the z = 0 plane; origin at the top-left.
    const dist = layout.h / 2 / Math.tan((FOV * Math.PI) / 360)
    camera.aspect = layout.w / layout.h
    camera.position.set(layout.w / 2, -layout.h / 2, dist)
    camera.near = dist / 10
    camera.far = dist * 10
    camera.updateProjectionMatrix()
  }

  let progress = 0
  let pointerX = 0
  function render(t) {
    const leave = mode === 'feature' ? applyFeaturePose(parts, progress, t, pointerX) : applyPose(parts, progress, t, pointerX)
    const s = layout.size * (1 - 0.4 * leave)
    parts.root.scale.setScalar(s)
    parts.root.position.set(layout.x + leave * layout.w * (layout.w < 640 ? 0.04 : 0.08), -layout.y, 0)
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
      scene.traverse((o) => {
        o.geometry?.dispose()
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
        mats.forEach((m) => {
          m.map?.dispose()
          m.dispose()
        })
      })
      canvas.remove()
    },
  }
}
