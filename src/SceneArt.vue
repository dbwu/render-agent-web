<script setup lang="ts">
import { computed, useId } from 'vue'

const props = defineProps<{
  kind: 'fold' | 'event' | 'space'
  shot: number
  progress: number
  repaired: boolean
}>()
const id = useId()
const paint = (name: string) => `url(#${id}-${name})`
const t = computed(() => Math.max(0, Math.min(1, props.progress)))
const tau = Math.PI * 2

// The paper opens around its centre line. The second view is an oblique projection.
const flap = computed(() => Math.cos((1 - Math.cos(Math.PI * t.value)) * 1.29 + .56))
const paperView = computed(() => props.shot === 0
  ? `translate(480 ${252 + 17 * t.value}) scale(${1 + t.value * .05})`
  : `translate(474 270) scale(${1.22 + .12 * t.value}) matrix(1 -.18 .42 .62 0 0)`)

const palettes = [
  ['#271056', '#9a3dff', '#ff4588', '#ffbb65'],
  ['#12143e', '#265dff', '#20d9ff', '#a5fffa'],
  ['#461133', '#b82a6e', '#ff7441', '#ffe384'],
  ['#210c56', '#712aff', '#f01cdb', '#50f5ff']
]
const colors = computed(() => palettes[props.shot % palettes.length])
const concertView = computed(() => {
  const x = t.value
  return [
    `translate(480 275) scale(${1 + .12*x})`,
    `translate(${350 + 150*x} 270) scale(1.56)`,
    `translate(${588 - 70*x} 285) rotate(-6) scale(1.34)`,
    `translate(480 263) scale(${1.27 - .22*x})`
  ][props.shot % 4] + ' translate(-480 -270)'
})
// Precompute the venue extras so scrubbing a frame reproduces the same silhouettes.
const noise = (i: number) => Math.abs(Math.sin(823.4 * i + 45.2) * 1428) % 1
const crowd = Array.from({length: 47}, (_, i) => ({
  x: i * 26 - 120, y: 435 + noise(i)*41, size: .68 + noise(i+1)*.68,
  reach: noise(i+10) > .36, side: i % 2 ? -1 : 1
}))

// Camera travels through a series of portals. Coordinates are in centimetres.
const camera = computed(() => ({
  depth: 710 - 895*t.value,
  x: props.repaired ? 0 : 82 + 26 * Math.sin(Math.PI*t.value)
}))
const portals = computed(() => [1250, 860, 440, 0].map(z => z + camera.value.depth)
  .filter(d => d > 5)
  .map(d => {
    const s = 616 / d
    const back = 616 / (d + 35)
    const project = (k: number) => `translate(${480 - camera.value.x*k} 259) scale(${k})`
    return { front: project(s), back: project(back), shadowY: 259 + s*145 }
  }))
</script>

<template>
  <svg viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" style="display:block;width:100%;height:100%" aria-hidden="true">
    <g v-if="kind === 'fold'">
      <defs>
        <radialGradient :id="id+'-table'" cx=".43" cy=".25" r=".84">
          <stop stop-color="#478485"/><stop offset="1" stop-color="#113c45"/>
        </radialGradient>
        <pattern :id="id+'-grid'" width="36" height="36" patternUnits="userSpaceOnUse">
          <path d="M36 0H0V36M17 18h2m-1 -1v2" fill="none" stroke="#d7f8f3" stroke-opacity=".22"/>
        </pattern>
        <linearGradient :id="id+'-page'" x2=".2" y2="1">
          <stop stop-color="#ffd491"/><stop offset=".5" stop-color="#ff9957"/><stop offset="1" stop-color="#e85d3d"/>
        </linearGradient>
        <linearGradient :id="id+'-flap'" x2=".25" y2="1">
          <stop stop-color="#ffe0a6"/><stop offset=".89" stop-color="#ffad5f"/><stop offset="1" stop-color="#ef8543"/>
        </linearGradient>
        <linearGradient :id="id+'-metal'" x2="0" y2="1">
          <stop stop-color="#ecf4ec"/><stop offset=".25" stop-color="#a9beba"/><stop offset="1" stop-color="#dee9e3"/>
        </linearGradient>
        <pattern :id="id+'-ticks'" width="36" height="32" patternUnits="userSpaceOnUse">
          <path d="M1 0v22m9 -22v10m9 -10v14m9 -14v10" fill="none" stroke="#506164" stroke-width="1.4"/>
        </pattern>
      </defs>
      <rect width="960" height="540" :fill="paint('table')"/>
      <g :transform="shot ? 'matrix(1.25 -.225 .525 .775 -240 100)' : 'translate(0 0)'">
        <rect x="-360" y="-100" width="1800" height="1200" :fill="paint('grid')"/>
        <g transform="translate(95 385) rotate(16)">
          <path d="M-92 15H286V90H-92Z" fill="#08272c" opacity=".42"/>
          <rect x="-112" width="390" height="75" rx="5" :fill="paint('metal')"/>
          <rect x="-108" width="360" height="32" :fill="paint('ticks')"/>
          <circle cx="246" cy="47" r="10" fill="#204249"/>
        </g>
        <g transform="translate(719 287) rotate(-63)">
          <path d="M0 0L44 -15H395V15H44Z" transform="translate(-11 17)" fill="#08232a" opacity=".56"/>
          <path d="M0 0L44 -15H395V15H44Z" fill="#ffe5af"/>
          <path d="M0 0l15 -5v10Z" fill="#16232c"/>
          <path d="M44 -15H395V15H44l-3 -9 4 -12Z" fill="#f1a52f"/>
          <path d="M44 -15H395V-6H44Z" fill="#ffdc70"/>
          <path d="M41 6H395V15H44Z" fill="#b55222"/>
        </g>
        <path d="M-60 118L140 -78L220 20L43 207Z" fill="#0c2b34" opacity=".4"/>
        <path d="M-80 116L119 -83L215 13L32 196Z" fill="#f1dbc5"/>
        <path d="M-115 95L84 -104L192 4L-5 163Z" fill="#ec7681"/>
      </g>
      <g :transform="paperView">
        <path :d="`M-225 0L0 ${shot ? -225 : Math.min(0,225*flap)}L225 0L0 225Z`"
          fill="#061d23" opacity=".53" transform="translate(4 15)"/>
        <path d="M-225 0H225L0 229Z" fill="#b9422a"/>
        <path d="M-225 0H225L0 225Z" :fill="paint('page')"/>
        <path v-if="!shot" d="M-225 0H225L0 225Z" fill="#b33429" :opacity="Math.max(0, .5 * flap)"/>
        <path :d="`M-225 0L0 ${shot ? -225 : 225*flap}L225 0Z`"
          :fill="shot && !repaired ? paint('page') : paint('flap')" stroke="#ffdd9e" stroke-width="1"/>
        <path v-if="shot && !repaired" d="M-225 0L0 -225L225 0L0 225Z" :fill="paint('page')"/>
        <g v-else>
          <path d="M-225 0L0 -4L225 0L0 7Z" fill="#ce5533" opacity=".68"/>
          <path d="M-225 0L0 -3L225 0" fill="none" stroke="#fff2cb" stroke-width="2.2"/>
        </g>
      </g>
    </g>

    <g v-else-if="kind === 'event'">
      <defs>
        <radialGradient :id="id+'-haze'" cy=".59">
          <stop :stop-color="colors[2]"/><stop offset=".6" :stop-color="colors[1]"/><stop offset="1" :stop-color="colors[0]"/>
        </radialGradient>
        <linearGradient :id="id+'-beam'" x2="0" y2="1">
          <stop :stop-color="colors[3]" stop-opacity=".95"/><stop offset="1" :stop-color="colors[2]" stop-opacity="0"/>
        </linearGradient>
        <linearGradient :id="id+'-sun'" x2="0" y2="1">
          <stop stop-color="white"/><stop offset=".42" :stop-color="colors[3]"/><stop offset="1" :stop-color="colors[2]"/>
        </linearGradient>
        <pattern :id="id+'-rig'" width="42" height="21" patternUnits="userSpaceOnUse">
          <path d="M0 0H42M0 21H42M0 0l21 21L42 0" fill="none" stroke="#110d28" stroke-width="4"/>
        </pattern>
      </defs>
      <rect width="960" height="540" :fill="colors[0]"/>
      <g :transform="concertView">
        <rect x="-120" y="-55" width="1200" height="660" :fill="paint('haze')"/>
        <rect x="-100" y="21" width="1160" height="21" :fill="paint('rig')"/>
        <g :transform="`translate(480 258) rotate(${t * 60})`" fill="none" :stroke="colors[3]">
          <circle v-for="i in 6" :key="i" :r="122 + i*16 + 10*t" :stroke-width="i%2 ? 2 : 4"
            :stroke-dasharray="i%2 ? '3 9' : '70 20'" :opacity=".84 - .1*i"/>
        </g>
        <circle cx="480" cy="258" :r="108 + 4*Math.sin(t*tau*4)" :fill="paint('sun')"/>
        <g v-for="i in 9" :key="i" :transform="`translate(${i*115 - 95} 46)`">
          <rect x="-15" y="-13" width="30" height="26" rx="4" fill="#161328"/>
          <path d="M-9 9H9L132 484H-132Z" :fill="paint('beam')" opacity=".76"
            :transform="`rotate(${(i-5)*7 + 21*Math.sin(i+t*tau)})`" style="mix-blend-mode:screen"/>
          <ellipse cy="10" rx="11" ry="5" fill="#fff8f8"/>
        </g>
        <g fill="#181130">
          <path d="M230 368H730V435H230ZM359 331H601V377H359Z"/>
          <circle cx="480" cy="295" r="13"/>
          <path d="M455 334Q453 306 474 306H486Q507 306 505 334Z"/>
          <g stroke="#181130" stroke-width="9" fill="none" stroke-linecap="round">
            <path :d="`M465 314L441 305L${432 - 8*t} 276M494 315L518 301L${522 + 12*t} 266`"/>
          </g>
          <path d="M-100 388H1060V640H-100Z" fill="#110d26"/>
        </g>
        <g :stroke="colors[3]" stroke-width="4">
          <path d="M366 344H594M236 376H724M-100 400H1060"/>
          <path v-for="n in 28" :key="n" :d="`M${n*36 - 41} 418v${-18 - 17*Math.sin(n*6 + t*25)}`" opacity=".8"/>
        </g>
        <g v-for="(c,i) in crowd" :key="i" :transform="`translate(${c.x} ${c.y + 9*Math.cos(i + t*16)}) scale(${c.side*c.size} ${c.size})`"
          :fill="i%2 ? '#09091c' : '#150e27'">
          <circle cy="-13" r="18"/><path d="M-32 203V28Q-32 0 -6 0H6Q32 0 32 28V203Z"/>
          <g v-if="c.reach" :transform="`rotate(${15*Math.cos(i+t*8)} 16 24)`">
            <path d="M10 13L35 -14L46 -76L57 -74L50 -7L24 36Z"/>
            <ellipse cx="52" cy="-77" rx="8" ry="11"/>
            <path v-if="i % 3" d="M53 -88l7 -47" :stroke="colors[3]" stroke-width="6" stroke-linecap="round"/>
          </g>
        </g>
        <rect x="-120" y="504" width="1200" height="180" fill="#09091c"/>
        <g v-if="shot === 3">
          <rect v-for="i in 64" :key="i" :fill="colors[2 + (i%2)]" width="4" height="12"
            :transform="`translate(${noise(i)*980} ${(noise(i+5)*510 + t*230)%510 - 30}) rotate(${i*45 + t*235})`"/>
        </g>
      </g>
    </g>

    <g v-else>
      <defs>
        <linearGradient :id="id+'-floor'" x2="0" y2="1">
          <stop stop-color="#9aa5b0"/><stop offset=".36" stop-color="#f2f4f2"/><stop offset="1" stop-color="#bec7cd"/>
        </linearGradient>
        <linearGradient :id="id+'-wall'" x2=".93" y2=".3">
          <stop stop-color="#a6b4c2"/><stop offset=".45" stop-color="#dde4e9"/><stop offset=".76" stop-color="#f9f9f6"/><stop offset="1" stop-color="#c5ccd1"/>
        </linearGradient>
        <linearGradient :id="id+'-ledge'" x2="0" y2="1">
          <stop stop-color="#738090"/><stop offset="1" stop-color="#a7b5bd"/>
        </linearGradient>
        <g :id="id+'-arch'">
          <path d="M-450 -300H450V145H112V-127H-112V145H-450Z"/>
        </g>
      </defs>
      <rect width="960" height="540" fill="#c7d1da"/>
      <path d="M56 0H904L504 259H456Z" fill="#f4f5f2"/>
      <rect y="259" width="960" height="281" :fill="paint('floor')"/>
      <path d="M480 259L123 540H20Z" fill="white" opacity=".62"/>
      <g v-for="(p,i) in portals" :key="i">
        <path v-if="p.shadowY < 540" :d="`M0 ${p.shadowY}H960v15H0Z`" opacity=".16" fill="#52637a"/>
        <g :transform="p.back">
          <use :href="'#'+id+'-arch'" :fill="paint('ledge')"/>
          <path d="M-112 145L-25 131H112V145Z" fill="#657387" fill-opacity=".48"/>
        </g>
        <g :transform="p.front">
          <use :href="'#'+id+'-arch'" :fill="paint('wall')"/>
          <path d="M-450 105L-112 -108V-73L-450 140ZM112 -134L309 -255H367L112 -98Z"
            fill="white" opacity=".42"/>
          <path d="M-310 -265V145M-148 -265V145M155 -265V145M310 -265V145M-450 -159H450M-450 60H-112M112 60H450"
            fill="none" stroke="#798696" stroke-width=".88" opacity=".34"/>
          <path d="M-112 145V-127H112V145" stroke="white" stroke-width="2" fill="none"/>
          <path d="M-450 141H-112M112 141H450" stroke="#687787" stroke-width="4" opacity=".47"/>
          <path d="M-71 -147H71" stroke="#fff" stroke-width="4"/>
        </g>
      </g>
    </g>
  </svg>
</template>
