<script setup lang="ts">
import { ref,computed,watch,onMounted,nextTick } from 'vue'
import { Play, Pause, StepBack, StepForward, Maximize2, Crosshair } from 'lucide-vue-next'
import { asset } from './asset'
const props=defineProps<{file:string;label:string;crop?:boolean;mark?:boolean}>()
const el=ref<HTMLVideoElement>(),box=ref<HTMLElement>()
const running=ref(false),frame=ref(0)
const total=computed(()=>props.file.startsWith('film')?288:props.file==='a1'?72:props.file==='a3'?120:96)
const cue=computed(()=>total.value===288?90:18)
function seek(f:number){
  if(!el.value)return
  el.value.pause()
  frame.value=Math.max(0,Math.min(f,total.value-1))
  el.value.currentTime=(frame.value+.2)/24
}
function init(){seek(props.mark?cue.value:0)}
watch(()=>[props.file,props.mark,props.label],()=>nextTick(init))
function tick(){if(el.value&&running.value)frame.value=Math.min(total.value-1,Math.floor(el.value.currentTime*24))}
function toggle(){const v=el.value;if(v){if(!v.paused)v.pause();else{if(frame.value>=total.value-1)v.currentTime=0;v.play().catch(()=>{})}}}
function fullscreen(){if(document.fullscreenElement)document.exitFullscreen();else box.value?.requestFullscreen?.()}
onMounted(()=>{if(el.value?.readyState)init()})
</script>
<template>
 <div ref="box" class="viewer">
   <div class="image">
    <video :key="file" ref="el" :class="{zoom:crop}" :src="asset('./media/'+file+'.mp4')" :poster="asset('./media/'+(file.startsWith('film')?'a1':file)+'.jpg')" preload="auto" playsinline muted @click="toggle" @loadedmetadata="init" @timeupdate="tick" @play="running=true" @pause="running=false"/>
    <div class="badges"><span>{{label}}</span><span v-if="crop">裁切异常模拟</span><span v-else-if="mark&&frame===cue">证据帧 · {{cue}}</span><span v-else>24 fps</span></div>
    <button v-if="!running" class="play" aria-label="播放样片" @click="toggle"><Play fill="white"/></button>
   </div>
   <div class="controls">
    <button @click="toggle" :aria-label="running?'暂停':'播放'"><Pause v-if="running"/><Play v-else/></button>
    <button title="上一帧" @click="seek(frame-1)"><StepBack/></button>
    <button title="下一帧" @click="seek(frame+1)"><StepForward/></button>
    <output>{{(frame/24).toFixed(2)}}s</output>
    <input type="range" min="0" :max="total-1" :value="frame" @input="seek(Number(($event.target as HTMLInputElement).value))" aria-label="逐帧检查">
    <output>{{frame}} / {{total-1}} 帧</output>
    <button v-if="mark" title="定位证据帧" @click="seek(cue)"><Crosshair/> <span>定位 {{cue}} 帧</span></button>
    <button title="全屏" @click="fullscreen"><Maximize2/></button>
   </div>
 </div>
</template>
<style scoped>
.viewer{overflow:hidden;border-radius:12px;background:#151a29;color:white;min-width:0}
.image{aspect-ratio:16/9;position:relative;overflow:hidden;display:grid;place-items:center}
video{width:100%;height:100%;object-fit:contain;position:absolute;cursor:pointer}
video.zoom{transform:scale(2.25);transform-origin:18% 4%}
.badges{position:absolute;top:13px;left:13px;right:13px;display:flex;justify-content:space-between;pointer-events:none}
.badges span{font-size:12px;background:#0d1529ba;padding:6px 10px;border-radius:6px}
.play{border-radius:50%;width:55px;height:55px;background:#1a233887;border:1px solid #ffffff70;position:relative;backdrop-filter:blur(10px);color:white}
.play:hover,.controls button:hover{color:white;background:#6948ec}
.play svg{width:23px;height:23px;transform:translateX(1px)}
.controls,.controls button{display:flex;gap:8px;align-items:center;font-size:12px}
.controls{padding:9px 13px;min-height:46px}
.controls button{padding:4px;border-radius:4px;color:white}
.controls input{min-width:25px;flex:1;accent-color:#ac9afc;height:5px}
.controls output{font-variant-numeric:tabular-nums;color:#e6e9f6;white-space:nowrap}
.viewer:fullscreen{display:flex;justify-content:center;flex-direction:column}
.viewer:fullscreen .image{max-height:calc(100vh - 52px)}
@media(max-width:1100px){.controls span{display:none}}
@media(max-width:600px){.controls{gap:4px;padding:6px}.controls output{font-size:10px}.badges{inset:8px 8px auto}.badges span{font-size:10px}.play{width:40px;height:40px}}
</style>
