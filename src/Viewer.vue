<script setup lang="ts">
import {computed, ref, watch, onBeforeUnmount} from 'vue'
import {Play,Pause,StepBack,StepForward,Maximize,Minimize,ScanLine,ChevronDown} from 'lucide-vue-next'
import Aurora from './Aurora.vue'
import SceneArt from './SceneArt.vue'
import {timeline,type Project} from './projects'
import {pad,faulty,type Run} from './engine'
import {asset} from '../full/asset'

const props=defineProps<{p:Project;r:Run}>()
const rail=computed(()=>timeline(props.p))
const total=computed(()=>rail.value.at(-1)!.end)
const version=defineModel<number>('version',{required:true})
const frame=ref(0), playing=ref(false), large=ref(false)
const src=ref<HTMLVideoElement>(), box=ref<HTMLElement>()
const shot=computed(()=>rail.value.findIndex(s=>frame.value<s.end))
const segment=computed(()=>rail.value[shot.value])
const progress=computed(()=>(frame.value-segment.value.begin)/(segment.value.end-segment.value.begin))
const good=computed(()=>!faulty(props.r,version.value))
const movie=computed(()=>asset('./media/'+(good.value?'film-b':'film')+'.mp4'))
const portrait=computed(()=>props.p.size[0]<props.p.size[1])
function stamp(f:number){
 const seconds=Math.floor(f/props.p.fps)
 return pad(Math.floor(seconds/60))+':'+pad(seconds%60)+':'+pad(f%props.p.fps)
}
let raf=0
function stop(){
 playing.value=false
 cancelAnimationFrame(raf)
 src.value?.pause()
}
function align(){
 if(src.value&&src.value.readyState>0)src.value.currentTime=frame.value/props.p.fps
}
function jump(f:number){
 stop()
 frame.value=(f+total.value)%total.value
 align()
}
function play(){
 if(playing.value){stop();return}
 playing.value=true
 const t0=performance.now(),f=frame.value
 if(src.value){align();src.value.play().catch(()=>stop())}
 function tick(now:number){
   if(!playing.value)return
   frame.value=(src.value?Math.floor(src.value.currentTime*props.p.fps):f+Math.floor((now-t0)*props.p.fps/1000))%total.value
   raf=requestAnimationFrame(tick)
 }
 raf=requestAnimationFrame(tick)
}
function toggleSize(){
 if(document.fullscreenElement)document.exitFullscreen()
 else box.value?.requestFullscreen()
}
watch(()=>[props.p,props.r,props.r.version],()=>{
 version.value=props.r.version
 jump(props.p.issue.focus[0])
},{immediate:true})
watch(version,()=>{stop();align()})
onBeforeUnmount(stop)
defineExpose({jump,stop})
</script>
<template>
 <section ref="box" class="viewer panel" @fullscreenchange="large=!!box?.matches(':fullscreen')">
  <div class="monitor" :class="{portrait}">
   <div v-if="portrait" class="haze"></div>
   <div class="picture" :style="{aspectRatio:p.size.join('/'), '--ratio':p.size[0]/p.size[1]}">
    <Aurora v-if="p.art==='loop'" :progress="progress" :repaired="good"/>
    <video v-else-if="p.art==='car'" ref="src" :src="movie" muted loop playsinline @loadedmetadata="align" />
    <div v-else class="drawing" :class="{cropped:p.issue.cause==='export'&&!good}">
     <SceneArt :kind="p.art" :shot="shot" :progress="progress" :repaired="good"/>
    </div>
   </div>
   <div class="monitorTag">{{segment.id}} <b>·</b> {{segment.name}}</div>
   <label class="take" v-if="r.version>1"><select aria-label="预览版本" v-model.number="version"><option v-for="v in r.version" :value="v">V{{pad(v)}} {{v===r.version?'当前':'历史'}}</option></select><ChevronDown/></label>
   <span class="take" v-else>V{{pad(version)}}</span>
   <div class="vstamp">F{{String(frame).padStart(3,'0')}}</div>
   <span class="still">{{version!==r.version?'仅回看历史版':p.art==='car'?'内置样片':'动态示意'}}</span>
  </div>
  <div class="transport">
   <button title="上一帧" @click="jump(frame-1)"><StepBack/></button><button class="play" @click="play" :aria-label="playing?'暂停':'播放'"><Pause v-if="playing"/><Play v-else/></button><button title="下一帧" @click="jump(frame+1)"><StepForward/></button>
   <span>{{stamp(frame)}}</span>
   <div class="slider">
    <input aria-label="当前帧" type="range" min="0" :max="total-1" :value="frame" @input="jump(+($event.target as HTMLInputElement).value)" :style="{'--pct':frame/(total-1)*100+'%'}"/>
    <i v-for="f in p.issue.focus" :style="{left:f/(total-1)*100+'%'}"></i>
   </div>
   <span class="end">{{stamp(total)}}</span>
   <button @click="toggleSize" title="全屏切换"><Minimize v-if="large"/><Maximize v-else/></button>
  </div>
  <div class="shots">
   <button v-for="(s,i) in rail" @click="jump(s.begin)" :class="{selected:shot===i}" :style="{flexGrow:s.seconds}" :title="s.name+' ['+s.begin+', '+s.end+')'">{{s.id}} <span>{{s.name}}</span> <small>{{s.seconds}}s</small></button>
  </div>
  <div class="markers"><ScanLine/> 证据帧 <button v-for="f in p.issue.focus" :class="{here:frame===f}" @click="jump(f)">F{{f}}</button><span>{{rail.length}} 镜 · {{total}} 帧</span></div>
 </section>
</template>
