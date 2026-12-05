/**
 * The home page hero (WebGL, with three.js): the shop photo fills the screen.
 * Wherever the pointer (or a finger) moves, a second photo, the Monday's cup,
 * shows through with a see-through pattern of little coffee beans on it. The
 * trail drifts upwards like steam and fades.
 *
 * Two passes on the graphics card, every frame:
 * 1. "trail": a small greyscale image that remembers where the pointer has
 *    been. Each frame it is copied onto itself slightly faded and moved up,
 *    and a soft brush is painted at the pointer.
 * 2. "picture": the shop photo, or the cup photo with beans where the trail is
 *    bright, with a wobbly edge and a thin green rim.
 *
 * With no pointer (first seconds, phones before a touch) the brush wanders by
 * itself, so everyone sees the effect. It stops drawing when the hero is off
 * screen or the tab is hidden. "Reduce motion": a still photo.
 */
import * as THREE from 'three'

export interface CoffeeRevealOptions {
  photo: string
  photoFocus?: [number, number] // the part kept in view when the photo is cropped (0..1, y up)
  reveal: string
  revealFocus?: [number, number]
  beanOpacity?: number // 0..1
  onReady?: () => void
}

const GREEN = new THREE.Color('#86BC55')
const BEAN = new THREE.Color('#4a2a18')

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

// Small value noise, enough for wobbly edges.
const noise = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
`

const trailFragment = /* glsl */ `
  uniform sampler2D uPrevious;
  uniform vec2 uPointer, uLast;   // this frame and the last, 0..1
  uniform float uAspect, uRadius, uStrength, uTime;
  varying vec2 vUv;
  ${noise}
  // distance from p to the segment a-b, so fast moves leave a continuous line
  float segment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    return length(pa - ba * h);
  }
  void main() {
    // drift up and sway a little, like steam
    vec2 drift = vec2((noise(vUv * 6.0 + uTime * 0.4) - 0.5) * 0.004, -0.0022);
    float previous = texture2D(uPrevious, vUv + drift).r * 0.986;
    vec2 scale = vec2(uAspect, 1.0);
    float d = segment(vUv * scale, uLast * scale, uPointer * scale);
    float brush = smoothstep(uRadius, uRadius * 0.15, d) * uStrength;
    gl_FragColor = vec4(vec3(clamp(max(previous, brush), 0.0, 1.0)), 1.0);
  }
`

const pictureFragment = /* glsl */ `
  uniform sampler2D uPhoto, uSecond, uTrail;
  uniform vec2 uResolution, uPhotoSize, uFocus, uSecondSize, uSecondFocus, uShift;
  uniform vec3 uGreen, uBean;
  uniform float uTime, uDot, uFade, uBeans;
  varying vec2 vUv;
  ${noise}

  // "object-fit: cover" with a focus point, plus a small pointer parallax
  vec2 coverUv(vec2 uv, vec2 size, vec2 focus) {
    float screen = uResolution.x / uResolution.y, photo = size.x / size.y;
    vec2 scale = screen > photo ? vec2(1.0, photo / screen) : vec2(screen / photo, 1.0);
    scale *= 0.96; // room for the parallax
    return (uv - 0.5) * scale + mix(vec2(0.5), focus, 1.0 - scale) + uShift * 0.012;
  }

  // One coffee bean in a square (-0.5..0.5): an oval with an S-shaped crease
  // that stops short of the ends. Returns how much of this pixel is bean, 0..1.
  float bean(vec2 p, float size, float angle, float pixel) {
    if (size <= 0.0) return 0.0;
    float c = cos(angle), s = sin(angle);
    p = mat2(c, s, -s, c) * p / size;
    float aa = pixel / size;
    float body = (length(p / vec2(0.30, 0.43)) - 1.0) * 0.30;
    float inside = smoothstep(aa, -aa, body);
    float crease = abs(p.x - 0.075 * sin(p.y * 7.6)) - 0.032;
    float creaseLength = smoothstep(0.37, 0.29, abs(p.y));
    return inside * (1.0 - smoothstep(aa, -aa, crease) * creaseLength);
  }

  void main() {
    vec3 photo = texture2D(uPhoto, coverUv(vUv, uPhotoSize, uFocus)).rgb;
    vec3 second = texture2D(uSecond, coverUv(vUv, uSecondSize, uSecondFocus)).rgb;

    // a "halftone" of coffee beans: a grid turned 45°, one bean per square,
    // bigger where the cup photo is darker. Each bean reads the photo once,
    // at its centre, so it keeps a clean shape.
    vec2 grid = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / uDot;
    vec2 id = floor(grid);
    vec2 cell = fract(grid) - 0.5;
    vec2 centre = mat2(0.7071, 0.7071, -0.7071, 0.7071) * ((id + 0.5) * uDot) / uResolution;
    vec3 under = texture2D(uSecond, coverUv(centre, uSecondSize, uSecondFocus)).rgb;
    float darkness = 1.0 - dot(under, vec3(0.299, 0.587, 0.114));
    float size = (0.42 + 0.68 * sqrt(clamp(darkness * 1.1, 0.0, 1.0))) * step(0.06, darkness);
    float angle = 0.5 + (hash(id) - 0.5) * 1.8; // each bean turned a little differently
    float ink = bean(cell, size, angle, 1.0 / uDot);
    vec3 print = mix(second, uBean, ink * uBeans); // see-through beans over the cup

    // where the trail is bright, the cup shows; the edge wobbles
    float trail = texture2D(uTrail, vUv).r;
    float t = trail + noise(vUv * 9.0 + uTime * 0.6) * 0.22 - 0.11;
    float inside = smoothstep(0.30, 0.36, t);
    float rim = smoothstep(0.22, 0.30, t) - inside;
    vec3 colour = mix(photo, print, inside);
    colour = mix(colour, uGreen * 1.15, rim * 0.75);

    colour = mix(vec3(0.957, 0.937, 0.902), colour, uFade); // fades in from cream
    gl_FragColor = vec4(colour, 1.0);
  }
`

/** Starts the effect on a <canvas>. Returns a function that stops it, or null without WebGL. */
export function startCoffeeReveal(
  canvas: HTMLCanvasElement,
  options: CoffeeRevealOptions,
): (() => void) | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false })
  } catch {
    return null // no WebGL: the photo behind the canvas stays
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const dpr = Math.min(devicePixelRatio, 2)
  renderer.setPixelRatio(dpr)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.PlaneGeometry(2, 2)

  // --- trail: two small images used in turns ("ping-pong") ---
  const makeTarget = () =>
    new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    })
  let read = makeTarget()
  let write = makeTarget()
  const trailUniforms = {
    uPrevious: { value: read.texture },
    uPointer: { value: new THREE.Vector2(0.5, 0.5) },
    uLast: { value: new THREE.Vector2(0.5, 0.5) },
    uAspect: { value: 1 },
    uRadius: { value: 0.15 },
    uStrength: { value: 0 },
    uTime: { value: 0 },
  }
  const trailMaterial = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: trailFragment,
    uniforms: trailUniforms,
  })
  const trailScene = new THREE.Scene()
  trailScene.add(new THREE.Mesh(quad, trailMaterial))

  // --- picture: both photos must be in before anything is drawn ---
  let loaded = 0
  let ready = false
  const loader = new THREE.TextureLoader()
  const loadPhoto = (url: string, size: THREE.Vector2) => {
    const texture = loader.load(url, (t) => {
      const image = t.image as HTMLImageElement
      size.set(image.width, image.height)
      ready = ++loaded === 2
    })
    texture.colorSpace = THREE.SRGBColorSpace
    texture.minFilter = THREE.LinearFilter
    return texture
  }
  const photoSize = new THREE.Vector2(1, 1)
  const revealSize = new THREE.Vector2(1, 1)
  const photo = loadPhoto(options.photo, photoSize)
  const reveal = loadPhoto(options.reveal, revealSize)
  const pictureUniforms = {
    uPhoto: { value: photo },
    uSecond: { value: reveal },
    uTrail: { value: read.texture },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uPhotoSize: { value: photoSize },
    uSecondSize: { value: revealSize },
    uFocus: { value: new THREE.Vector2(...(options.photoFocus ?? [0.5, 0.5])) },
    uSecondFocus: { value: new THREE.Vector2(...(options.revealFocus ?? [0.5, 0.5])) },
    uBeans: { value: options.beanOpacity ?? 0.35 },
    uShift: { value: new THREE.Vector2() },
    uGreen: { value: GREEN },
    uBean: { value: BEAN },
    uTime: { value: 0 },
    uDot: { value: 16 * dpr },
    uFade: { value: 0 },
  }
  const pictureMaterial = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: pictureFragment,
    uniforms: pictureUniforms,
  })
  const pictureScene = new THREE.Scene()
  pictureScene.add(new THREE.Mesh(quad, pictureMaterial))

  // --- time, and the pointer: the real one, or a wandering one until the visitor moves ---
  let elapsed = 0 // seconds of animation (doesn't run while the hero is off screen)
  let lastFrame = performance.now()
  const pointer = { x: 0.5, y: 0.5, active: false, lastMove: -10, shiftX: 0, shiftY: 0 }
  const onPointer = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = 1 - (event.clientY - rect.top) / rect.height
    if (x < 0 || x > 1 || y < 0 || y > 1) return
    Object.assign(pointer, { x, y, active: true, lastMove: elapsed })
  }
  addEventListener('pointermove', onPointer, { passive: true })
  addEventListener('pointerdown', onPointer, { passive: true })

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setSize(w, h, false)
    pictureUniforms.uResolution.value.set(w * dpr, h * dpr)
    trailUniforms.uAspect.value = w / h
    // the trail is a quarter of the size: soft anyway, and cheap
    read.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    write.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    trailUniforms.uRadius.value = w < 700 ? 0.2 : 0.15
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  resize()

  let visible = true
  let announced = false
  const announce = () => {
    if (announced) return
    announced = true
    options.onReady?.()
  }

  const frame = () => {
    const now = performance.now()
    const dt = Math.min((now - lastFrame) / 1000, 1 / 20) // no jump after a pause
    lastFrame = now
    elapsed += dt
    const t = elapsed
    if (!ready) return

    // idle for 2.5 s: the brush wanders on a slow figure-eight
    const idle = t - pointer.lastMove > 2.5
    const x = idle ? 0.5 + Math.sin(t * 0.55) * 0.28 : pointer.x
    const y = idle ? 0.52 + Math.sin(t * 1.1) * 0.16 : pointer.y
    const last = trailUniforms.uPointer.value.clone()
    const next = new THREE.Vector2(x, y)
    trailUniforms.uLast.value.copy(last.distanceTo(next) > 0.25 ? next : last) // no line across a jump
    trailUniforms.uPointer.value.copy(next)
    trailUniforms.uStrength.value = idle && !pointer.active ? 0.85 : 1
    trailUniforms.uTime.value = t
    trailUniforms.uPrevious.value = read.texture
    renderer.setRenderTarget(write)
    renderer.render(trailScene, camera)
    ;[read, write] = [write, read]

    pointer.shiftX += (x - 0.5 - pointer.shiftX) * Math.min(1, dt * 2)
    pointer.shiftY += (y - 0.5 - pointer.shiftY) * Math.min(1, dt * 2)
    pictureUniforms.uShift.value.set(pointer.shiftX, pointer.shiftY)
    pictureUniforms.uTrail.value = read.texture
    pictureUniforms.uTime.value = t
    pictureUniforms.uFade.value = Math.min(1, pictureUniforms.uFade.value + dt * 1.2)
    renderer.setRenderTarget(null)
    renderer.render(pictureScene, camera)
    announce()
  }

  const run = () =>
    renderer.setAnimationLoop(visible && !document.hidden && !reduceMotion ? frame : null)
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    run()
  })
  intersection.observe(canvas)
  document.addEventListener('visibilitychange', run)

  let stillFrame = 0
  if (reduceMotion) {
    // one still photo, no trail
    const still = () => {
      if (!ready) {
        stillFrame = requestAnimationFrame(still)
        return
      }
      pictureUniforms.uFade.value = 1
      renderer.render(pictureScene, camera)
      announce()
    }
    still()
  }
  run()

  return () => {
    cancelAnimationFrame(stillFrame)
    renderer.setAnimationLoop(null)
    removeEventListener('pointermove', onPointer)
    removeEventListener('pointerdown', onPointer)
    document.removeEventListener('visibilitychange', run)
    resizeObserver.disconnect()
    intersection.disconnect()
    for (const thing of [read, write, photo, reveal, quad, trailMaterial, pictureMaterial])
      thing.dispose()
    renderer.dispose()
  }
}
