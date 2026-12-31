<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{ progress: number, repaired: boolean }>()
const surface = ref<HTMLCanvasElement>()
let ctx: CanvasRenderingContext2D | null = null
let observer: ResizeObserver | undefined
const tau = Math.PI * 2
const { sin, cos } = Math

// Design coordinates span 600 × 1066. Two cubic edges describe each fold.
// Reuse buffers for the ribbon strips as the playhead moves.
const left = new Float32Array(8)
const right = new Float32Array(8)
const strip = new Float32Array(8)
const stops = new Float32Array(41)
for (let i = 0; i < stops.length; i++) stops[i] = (1 - cos(Math.PI * i / 40)) * 0.5

function glow(c: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = g
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

function silk(c: CanvasRenderingContext2D, a: string, b: string, d: string, power: number) {
  const paint = c.createLinearGradient(0, 0, 600, 0)
  paint.addColorStop(0, a)
  paint.addColorStop(0.47, b)
  paint.addColorStop(1, d)
  c.fillStyle = c.strokeStyle = paint
  strip.set(left)
  for (let i = 1; i < stops.length; i++) {
    const t = stops[i]
    c.beginPath()
    c.moveTo(strip[0], strip[1])
    c.bezierCurveTo(strip[2], strip[3], strip[4], strip[5], strip[6], strip[7])
    for (let j = 0; j < 8; j++) strip[j] = left[j] + (right[j] - left[j]) * t
    c.lineTo(strip[6], strip[7])
    c.bezierCurveTo(strip[4], strip[5], strip[2], strip[3], strip[0], strip[1])
    c.closePath()
    c.globalAlpha = power * (0.07 + 0.56 * (1 - t) ** 4 + 0.21 * t ** 5)
    c.fill()
    if (i % 3 === 0 || i === 1) {
      c.globalAlpha = power * (i === 1 ? 0.78 : 0.15)
      c.lineWidth = i === 1 ? 1.8 : 0.8
      c.stroke()
    }
  }
  c.globalAlpha = 1
}

function render() {
  if (!ctx) return
  const c = ctx
  // A pre-fix take ends a fraction of a turn too early. The repaired take
  // uses only whole harmonics so position and velocity match at the seam.
  const p = (props.repaired ? props.progress % 1 : props.progress * 0.78) * tau
  const u = sin(p), v = cos(p), w = sin(2 * p + 0.5)
  c.globalCompositeOperation = 'source-over'
  const bg = c.createLinearGradient(50, 0, 550, 1066)
  bg.addColorStop(0, '#090e36')
  bg.addColorStop(0.45, '#111550')
  bg.addColorStop(1, '#090922')
  c.fillStyle = bg
  c.fillRect(0, 0, 600, 1066)
  c.globalCompositeOperation = 'lighter'
  glow(c, 110 + u * 140, 190 + v * 85, 445, '#1747d799')
  glow(c, 535 - v * 75, 350 + u * 140, 400, '#773dfb98')
  glow(c, 50 + v * 50, 700 + u * 80, 410, '#532cdee0')
  glow(c, 400 - u * 55, 890 - v * 80, 365, '#0748bcc0')
  glow(c, 510 + v * 140, 572 - u * 110, 235, '#0065afad')

  left.set([-80, 92 + 65*u, 300 + 65*v, 50 - 90*v, 287, 642 + 90*u, 710, 382 + 75*v])
  right.set([-80, 465 - 70*v, 262, 712 + 95*u, 250 - 90*u, 80 + 55*w, 710, 70 - 135*u])
  silk(c, '#34dbff', '#5b64f6', '#f580d9', 0.7)

  left.set([-90, 615 + u*95, 295, 588 - 160*v, 319 + 95*u, 23 + 95*w, 720, 207 + 60*v])
  right.set([-90, 279 + 35*v, 245 + u*120, 174 + 150*u, 458, 731 + 64*v, 720, 445 - 110*u])
  silk(c, '#8a4dff', '#50b0ff', '#ffc5ec', 0.67)

  left.set([-85, 808 - v*90, 49 + u*120, 320 + v*90, 472 + 80*v, 685 - 120*w, 705, 182 + u*110])
  right.set([-85, 908 + v*55, 397 + 70*w, 926 + u*80, 230 + u*120, 266 - v*70, 705, 557 - u*85])
  silk(c, '#fd9ada', '#9893ff', '#40f7ff', 0.95)

  left.set([-80, 633 - v*120, 230 - u*85, 1270 + u*70, 360 + v*90, 515 + v*90, 702, 690 + w*110])
  right.set([-80, 749 + u*150, 349, 298 - v*55, 170 + w*100, 1050 + u*90, 702, 926 - u*110])
  silk(c, '#ff88e4', '#846aff', '#61dafa', 0.75)

  left.set([-85, 1080 - 130*v, 215 + 100*u, 1160, 274 - 65*v, 675 + 80*w, 686, 635 - 120*u])
  right.set([-85, 1260 + 95*u, 412 + 60*v, 722 - 130*v, 214, 588 + 90*u, 686, 785 - 60*w])
  silk(c, '#465ada', '#6463ff', '#4ee7ff', 0.43)
}

function resize() {
  const el = surface.value
  if (!el || !ctx) return
  const pixelScale = Math.min(2, window.devicePixelRatio || 1)
  el.width = Math.max(1, Math.min(900, Math.round(el.clientWidth * pixelScale)))
  el.height = Math.max(1, Math.min(1600, Math.round(el.clientHeight * pixelScale)))
  ctx.setTransform(el.width / 600, 0, 0, el.height / 1066, 0, 0)
  render()
}

watch([() => props.progress, () => props.repaired], render)
onMounted(() => {
  const el = surface.value
  if (!el) return
  ctx = el.getContext('2d', { alpha: false })
  resize()
  observer = new ResizeObserver(resize)
  observer.observe(el)
})
onBeforeUnmount(() => { observer?.disconnect(); ctx = null })
</script>

<template>
  <canvas ref="surface" aria-label="蓝紫流光循环动效" style="width:100%;height:100%;display:block"></canvas>
</template>
