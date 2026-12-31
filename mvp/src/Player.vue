<script setup lang="ts">
import { asset } from './asset'
import { computed, onMounted, ref, watch } from 'vue'
import { Play, Pause, Maximize, Minimize, SkipBack, SkipForward } from 'lucide-vue-next'
import { time, type Media } from './domain'
const props=defineProps<{media:Media; seconds:number; label:string; skip?:boolean}>()
const emit=defineEmits<{tick:[seconds:number];skip:[delta:number]}>()
const player=ref<HTMLVideoElement>()
const frame=ref<HTMLElement>()
const at=ref(0), playing=ref(false), rate=ref(1), expanded=ref(false), failed=ref(false)
const frac=computed(()=>100*at.value/props.seconds+'%')
function seek(t:number){
  at.value=Math.max(0,Math.min(props.seconds,t))
  if(player.value) player.value.currentTime=at.value
  emit('tick',at.value)
}
async function toggle(){
  const el=player.value
  if(!el)return
  if (!el.paused) return el.pause()
  try {
    if(el.ended || at.value>=props.seconds) seek(0)
    await el.play()
  }catch(e){ if ((e as DOMException).name!=='AbortError') failed.value=true }
}
function speed(){
  rate.value=({1:1.5,1.5:2,2:0.5,0.5:1} as Record<number,number>)[rate.value]
  if(player.value)player.value.playbackRate=rate.value
}
function full(){
  if(document.fullscreenElement) document.exitFullscreen()
  else frame.value?.requestFullscreen?.()
}
watch(()=>props.media.ref,()=>{playing.value=false;at.value=0;failed.value=false;emit('tick',0)})
onMounted(()=>emit('tick',0))
defineExpose({seek,toggle,pause:()=>player.value?.pause()})
</script>
<template>
  <div class="player" ref="frame" @fullscreenchange="expanded=!!frame?.matches(':fullscreen')">
    <video :key="media.ref" ref="player" :src="asset(media.url)" :poster="asset(media.poster)" muted playsinline preload="auto"
      @play="playing=true" @pause="playing=false" @ended="playing=false"
      @loadedmetadata="player!.playbackRate=rate" @error="failed=true"
      @timeupdate="at=player?.currentTime||0;emit('tick',at)" @click="toggle"></video>
    <div class="shade"></div>
    <div class="over"><span class="label">{{label}}</span><slot /></div>
    <button v-if="!playing" class="playMain" aria-label="播放预览" @click="toggle"><Play fill="currentColor" :size="26" stroke-width="1.6"/></button>
    <div v-if="failed" class="errorToast">无法播放，请用支持 H.264 的浏览器打开</div>
    <div class="playerControls">
      <input class="scrub" aria-label="预览进度" type="range" :max="seconds" min="0" step="0.001" :value="at" :style="{'--frac':frac}" @input="seek(Number(($event.target as HTMLInputElement).value))">
      <div class="row">
        <button v-if="skip" title="上一镜" @click="emit('skip',-1)"><SkipBack :size="16" fill="currentColor"/></button>
        <button :aria-label="playing?'暂停':'播放'" @click="toggle"><component :is="playing?Pause:Play" fill="currentColor" :size="18"/></button>
        <button v-if="skip" title="下一镜" @click="emit('skip',1)"><SkipForward :size="16" fill="currentColor"/></button>
        <span class="clock">{{time(at)}} <em>/</em> {{time(seconds)}}</span>
        <span class="flex"></span>
        <button class="rate" title="切换播放速度" @click="speed">{{rate.toFixed(1)}}×</button>
        <button title="全屏" @click="full"><component :is="expanded?Minimize:Maximize" :size="18"/></button>
      </div>
    </div>
  </div>
</template>
