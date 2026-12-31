<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Box, Map, Pause, Play, ScanLine, StepBack, StepForward } from 'lucide-vue-next'

type Route='base'|'safe'
type Point=[number,number,number]
type XY=[number,number]
const props=defineProps<{route:Route}>()
const canvas=ref<HTMLCanvasElement>()
const frame=ref(18), plan=ref(false), playing=ref(false)
const W=960, H=522
const post={x:-1.84,z:0,r:.15}
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
const span=(n:number)=>Array.from({length:n},(_,i)=>i)
const arc=(n:number)=>span(n).map(i=>i*2*Math.PI/n)

// Both views use the same world coordinates (metres). The vehicle moves toward -Z.
// Test the sightline to a geometric point on the nose, without texture-based inference.
function rig(n:number,mode:Route){
  const z=5.2-(n-18)*.225
  const u=clamp((n-32)/55,0,1)
  const ease=u*u*(3-2*u)
  const x=(mode==='base'?-3.42:-.88)*(1-ease)-5.7*ease
  const camera:Point=[x,1.64-.36*ease,z-7.6+1.8*ease]
  const nose:Point=[0,.88,z-2.4]
  const dx=camera[0]-nose[0],dz=camera[2]-nose[2]
  const t=clamp(((post.x-nose[0])*dx+(post.z-nose[2])*dz)/(dx*dx+dz*dz),0,1)
  const blocked=Math.hypot(post.x-nose[0]-t*dx,post.z-nose[2]-t*dz)<post.r
  return {camera,nose,z,blocked}
}
const current=computed(()=>rig(frame.value,props.route))
const risk=span(96).filter(i=>rig(i,'base').blocked)
const range=computed(()=>props.route==='base'?risk:[])
const ink=computed(()=>current.value.blocked?'#e27328':'#168976')

function draw(){
  const c=canvas.value?.getContext('2d')
  if(!c)return
  const {z,nose,camera,blocked}=current.value
  const accent=ink.value
  c.setTransform(1.5,0,0,1.5,0,0)
  c.lineJoin='round'
  c.lineCap='round'
  function path(pts:XY[],fill?:string,stroke?:string,width=1){
    if(!pts.length)return
    c!.beginPath()
    for(const [i,[x,y]] of pts.entries()) i?c!.lineTo(x,y):c!.moveTo(x,y)
    if(fill){ c!.closePath();c!.fillStyle=fill;c!.fill() }
    if(stroke){ c!.strokeStyle=stroke;c!.lineWidth=width;c!.stroke() }
  }
  function circle(x:number,y:number,r:number,fill:string,stroke?:string,w=1){
    c!.beginPath();c!.arc(x,y,r,0,2*Math.PI)
    c!.fillStyle=fill;c!.fill()
    if(stroke){c!.lineWidth=w;c!.strokeStyle=stroke;c!.stroke()}
  }
  function tag(x:number,y:number,txt:string,color='#334459'){
    c!.font='600 17px "Microsoft YaHei", sans-serif'
    const w=c!.measureText(txt).width+24
    c!.fillStyle=color;c!.beginPath();c!.roundRect(x,y,w,34,7);c!.fill()
    c!.fillStyle='#fff';c!.fillText(txt,x+12,y+23)
  }
  if(plan.value){
    // Vehicle-relative ground plan. The pillar remains fixed in road space.
    c.fillStyle='#e7eef6';c.fillRect(0,0,W,H)
    const top=(x:number,s:number):XY=>[W/2+35*x,134+35*(z-s)]
    const rect=(x:number,s:number,w:number,h:number,color:string)=>{
      const [a,b]=top(x,s)
      c.fillStyle=color;c.fillRect(a,b,w*35,h*35)
    }
    rect(-4,z+4,8,16,'#cfdce9')
    for(let i=-15;i<=15;i++){
      const y=top(0,Math.floor(z)+i)[1]
      path([[0,y],[W,y]],undefined,'#6178951f')
      path([[W/2+i*35,0],[W/2+i*35,H]],undefined,'#6178951f')
    }
    for(const side of [-1,1]){
      rect(side*3.36,z+4,.055,16,'white')
      rect(side*3.8-.22,2.95+24,.44,24,'#657e98')
      rect(side*3.8-.42,3.6,.84,.65,'#3c526f')
      for(let i=-10;i<=4;i++)rect(side*1.7,(Math.floor(z/3)+i)*3,.065,1.6,'#f7faff')
    }
    for(const route of ['base','safe'] as const){
      const points=span(96).map(i=>{const p=rig(i,route).camera;return top(p[0],p[2])})
      const chosen=props.route===route
      if(!chosen)c.setLineDash([8,7])
      path(points,undefined,chosen?'#6750db':'#8494aa',chosen?4:2.5)
      c.setLineDash([])
    }
    const [cx,cy]=top(camera[0],camera[2])
    const [nx,ny]=top(nose[0],nose[2])
    path([[cx,cy],top(-1.5,z+1.8),top(1.5,z+1.8)],'#6c4ce72e')
    const ray=blocked?'#dc711e':'#178475'
    path([[cx,cy],[nx,ny]],undefined,ray,3)
    circle(cx,cy,13,'#6750db','white',4)
    const [px,py]=top(post.x,post.z)
    circle(px,py,10,'#de8533','white',3)
    if(py>80&&py<H-60){
      path([[px,py],[px-60,py],[px-81,py-18],[218,py-18]],undefined,'#ad7138',2)
      tag(123,py-35,'洞口立柱','#a25921')
    }
    rect(-1.05,z+2.38,2.1,4.76,'#506379')
    rect(-1,z+2.32,2,4.64,'#fafdff')
    rect(-.93,z+1.84,1.86,3.05,'#7088a0')
    rect(-.79,z+1.65,1.58,2.24,'#f4f7f9')
    for(const side of [-1,1])rect(side*.71,z+1.5,.045,1.87,'#8093a6')
    circle(nx,ny,6,'white',ray,3)
    tag(cx+20,cy-17,'机位','#6750db')
    tag(648,120,'A2 · 车辆')
    path([[520,136],[648,136]],undefined,'#61718e',1.5)
    tag(648,315,'车头视线',ray)
    path([[620,330],[571,330],[510,275],[(nx+cx)/2,(ny+cy)/2]],undefined,ray,1.5)
    return
  }

  // Perspective projection and near-plane clipping of the tunnel and road.
  const yaw=Math.atan2(-camera[0],z-camera[2]-.56)
  const cs=Math.cos(yaw),sn=Math.sin(yaw)
  const eye=([x,y,s]:Point):Point=>[(x-camera[0])*cs-(s-camera[2])*sn,y-camera[1],(x-camera[0])*sn+(s-camera[2])*cs]
  const project=([x,y,s]:Point):XY=>[480+x*923/s,185-y*923/s]
  function face(points:Point[],color:string,edge='#5d748235',line=1){
    const pts=points.map(eye),clip:Point[]=[]
    let a=pts[pts.length-1]
    for(const b of pts){
      if((a[2]>=.25)!==(b[2]>=.25)){
        const t=(.25-a[2])/(b[2]-a[2])
        clip.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),.25])
      }
      if(b[2]>=.25)clip.push(b)
      a=b
    }
    if(clip.length>2)path(clip.map(project),color,edge,line)
  }
  const road=(x:number,s:number,w:number,d:number,color:string,y=.003)=>face([[x,y,s],[x+w,y,s],[x+w,y,s+d],[x,y,s+d]],color,'')
  const sky=c.createLinearGradient(0,0,0,280)
  sky.addColorStop(0,'#95afc9');sky.addColorStop(1,'#f2f6fa')
  c.fillStyle=sky;c.fillRect(0,0,W,H)
  for(let j=0;j<3;j++){
    const ridge:XY[]=span(26).map(i=>[i*42,96+j*32+24*Math.sin(i+j*1.6+z*.009)+16*Math.sin(i*2.56)])
    path([...ridge,[W,260],[0,260]],['#b3c5d5','#96abc0','#829ab1'][j])
  }
  c.fillStyle='#acbbc8';c.fillRect(0,185,W,H)
  road(-4.8,-38,9.6,138,'#889cad',0)
  for(let i=-9;i<10;i++){
    road(i,-35,.013,115,'#dce8f546')
    road(-12,Math.floor(z)+i,25,.012,'#dce8f546')
  }
  for(const a of [-1,1]){
    road(a*3.55,-36,.11,120,'#f1f6fa')
    for(let i=-12;i<24;i++)road(a*1.84,i*3,.08,1.7,'#dfebf3')
    const b=a*4.4
    face([[b,0,-36],[b,.46,-36],[b,.46,3],[b,0,3]],'#d6e1eb')
    face([[b,.46,-36],[b,.46,3],[b+a*.42,.46,3],[b+a*.42,.46,-36]],'#f6faff')
  }
  // Receding arch segments.
  function arch(i:number,s:number,r=3.8):Point{
    const t=clamp(i,0,18)*Math.PI/18
    return [r*Math.cos(t),i===-1||i===19?0:1.26+r*Math.sin(t),s]
  }
  for(let k=12;k>=0;k--){
    const a=3+k*4,b=a+4
    for(let i=-1;i<19;i++){
      const color=clamp(48+Math.round(55*(1-k/15)-20*Math.sin(i*Math.PI/18)),40,116)
      face([arch(i,a),arch(i+1,a),arch(i+1,b),arch(i,b)],'rgb('+color+','+(color+16)+','+(color+32)+')','#37496080')
      if(i===4||i===13)face([arch(i,a+.35),arch(i+.31,a+.35),arch(i+.31,b-.3),arch(i,b-.3)],'#eff9ff','')
    }
  }
  for(let i=-1;i<19;i++){
    face([arch(i,3),arch(i+1,3),arch(i+1,3,4.54),arch(i,3,4.54)],'#dbe5ef')
    face([arch(i,3),arch(i+1,3),arch(i+1,3,3.91),arch(i,3,3.91)],'#a3b8cc')
  }
  function pole(){
    for(let i=0;i<18;i++){
      const q=(i:number,h:number):Point=>[post.x+Math.cos(i*Math.PI/18)*post.r,h,-post.r*Math.sin(i*Math.PI/18)]
      const shade=Math.round(133+65*Math.sin(i*Math.PI/18))
      face([q(i,0),q(i+1,0),q(i+1,3.7),q(i,3.7)],'rgb('+shade+','+(shade+9)+','+(shade+20)+')','')
      for(const y of [.2,.42,1.38,1.6])face([q(i,y),q(i+1,y),q(i+1,y+.1),q(i,y+.1)],'#f8be6a','')
    }
  }
  if(z<0)pole()

  // Faceted SUV. The nose, windows and axles share the same moving coordinate frame.
  const panel=(pts:Point[],color:string,edge?:string,w?:number)=>face(pts.map(([x,y,s])=>[x,y,z+s]),color,edge,w)
  for(let j=0;j<6;j++)panel(arc(40).map(a=>[(1.41-.07*j)*Math.cos(a),.018,(2.96-.05*j)*Math.sin(a)]),'#1a314330','')
  function wheel(x:number,s:number){
    const disk=(offset:number,r:number,color:string)=>panel(arc(40).map(a=>[x+offset,.435+r*Math.sin(a),s+r*Math.cos(a)]),color,'#425568')
    const at=(x:number,r:number,a:number):Point=>[x,.435+r*Math.sin(a),s+r*Math.cos(a)]
    for(const i of span(40)){
      const a=i*Math.PI/20,b=(i+1)*Math.PI/20
      panel([at(x,.435,a),at(x+.28,.435,a),at(x+.28,.435,b),at(x,.435,b)],'#354657','#243747')
    }
    disk(0,.435,'#304151');disk(-.01,.385,'#445666')
    disk(-.02,.31,'#dce7ec');disk(-.025,.272,'#586e83')
    for(const a of arc(7))panel([at(x-.03,.073,a-.25),at(x-.03,.073,a+.25),at(x-.03,.27,a+.4),at(x-.03,.27,a+.095)],'#d9e2eb')
    disk(-.04,.09,'#f3f7fa')
  }
  panel([[-.97,.16,-2.19],[.97,.16,-2.19],[.97,.16,2.1],[-.97,.16,2.1]],'#3a4b5b')
  wheel(.74,-1.51);wheel(.74,1.51)
  panel([[-1,.28,-2.15],[-1.02,.78,-2.18],[-1,1.08,-2.04],[-1,1.16,-1.03],[-1,1.21,1.95],[-1,.96,2.33],[-1,.31,2.31]],'#dbe5ec')
  panel([[-1.02,.92,-2.12],[-1.02,1.06,-1.98],[-1.02,1.16,2.15],[-1.02,1.01,2.18]],'#fff')
  panel([[-1.04,.26,-2.12],[-1.04,.35,-2.12],[-1.04,.35,2.19],[-1.04,.26,2.19]],'#70869a')
  panel([[-1.03,.42,-1],[-1.03,.54,-1],[-1.03,.64,1],[-1.03,.42,1]],'#b4c5d2')
  for(const s of [-.86,.22,1.4])panel([[-1.04,.39,s],[-1.04,1.11,s],[-1.04,1.11,s+.012],[-1.04,.39,s+.012]],'#6c8096')
  for(const s of [-.1,1.08])panel([[-1.05,.93,s],[-1.05,.99,s],[-1.05,.99,s+.21],[-1.05,.93,s+.21]],'#8da4b9')
  for(const s of [-1.51,1.51]){
    panel(span(22).map(i=>[-1.055,.435+.515*Math.sin(i*Math.PI/21),s+.515*Math.cos(i*Math.PI/21)]),'#2f4153','#becdd9',3)
    wheel(-1.08,s)
  }
  panel([[-1,1.1,-1.11],[-.8,1.8,-.26],[-.8,1.84,1.61],[-.97,1.18,2.15]],'#f6f8fb')
  panel([[-.99,1.15,-.91],[-.838,1.726,-.225],[-.84,1.751,1.5],[-.95,1.22,1.95]],'#536c82','#3f5669',3)
  panel([[-.99,1.16,-.82],[-.844,1.71,-.215],[-.84,1.73,.54]],'#718a9f','')
  for(const s of [.18,1.09])panel([[-.99,1.15,s],[-.84,1.75,s-.08],[-.84,1.75,s+.03],[-.99,1.15,s+.1]],'#324659')
  panel([[-.82,1.8,-.28],[.82,1.8,-.28],[.8,1.83,1.57],[-.8,1.84,1.61]],'#fff')
  for(const a of [-1,1])panel([[a*.72,1.805,-.15],[a*.72,1.865,.12],[a*.72,1.9,1.25],[a*.72,1.83,1.51]],'#8ba0b4')
  panel([[-1,1.13,-1.11],[-.82,1.8,-.28],[.82,1.8,-.28],[1,1.13,-1.11]],'#f9fbff')
  panel([[-.925,1.17,-1.084],[-.758,1.739,-.345],[.758,1.739,-.345],[.925,1.17,-1.084]],'#587188','#344e63',3)
  panel([[-.925,1.17,-1.084],[-.758,1.739,-.345],[.46,1.739,-.345],[.14,1.51,-.65]],'#7790a5','')
  for(const a of [-1,1]){
    panel([[a*.96,1.13,-.92],[a*1.22,1.13,-.92],[a*1.26,1.23,-.92],[a*1.21,1.27,-.92],[a*1.01,1.235,-.92]],'#f1f6f8','#6b8196')
    panel([[a*.94,1.117,-.919],[a*1.215,1.117,-.919],[a*1.24,1.148,-.919],[a*.94,1.148,-.919]],'#4a6174')
  }
  panel([[-1,1.15,-1.1],[1,1.15,-1.1],[1,1.06,-2.095],[.8,1.01,-2.38],[-.8,1.01,-2.38],[-1,1.06,-2.095]],'#f8fcff')
  panel([[-.68,1.15,-1.1],[.68,1.15,-1.1],[.59,1.02,-2.36],[-.59,1.02,-2.36]],'#fefefe','#c1ced8')
  panel([[-1,.29,-2.15],[-1,1.06,-2.095],[-.8,1.01,-2.38],[.8,1.01,-2.38],[1,1.06,-2.095],[1,.29,-2.15],[.78,.27,-2.37],[-.78,.27,-2.37]],'#edf2f6')
  panel([[-.97,.37,-2.25],[-.8,.45,-2.39],[.8,.45,-2.39],[.97,.37,-2.25],[.78,.23,-2.35],[-.78,.23,-2.35]],'#617587')
  panel([[-.6,.28,-2.39],[-.52,.42,-2.39],[.52,.42,-2.39],[.6,.28,-2.39]],'#c0ceda')
  panel([[-.62,.94,-2.4],[.62,.94,-2.4],[.51,.55,-2.4],[-.51,.55,-2.4]],'#526b7b','#a3b6c5',3)
  for(const i of span(6)){
    const y=.59+i*.055,w=.49+i*.014
    panel([[-w,y,-2.41],[w,y,-2.41],[w,y+.012,-2.41],[-w,y+.012,-2.41]],'#93a7b5','')
  }
  for(const a of [-1,1]){
    panel([[a*.62,.94,-2.401],[a*.98,1,-2.25],[a*.97,.84,-2.26],[a*.61,.81,-2.401]],'#52697c')
    panel([[a*.635,.917,-2.404],[a*.96,.97,-2.27],[a*.96,.93,-2.27],[a*.628,.877,-2.404]],'#e8fcff','')
    panel([[a*.66,.675,-2.38],[a*.927,.74,-2.26],[a*.925,.45,-2.27],[a*.694,.465,-2.38]],'#607787')
  }
  panel(arc(24).map(a=>[.093*Math.cos(a),.88+.093*Math.sin(a),-2.42]),'#dbe4eb','#8194a7')
  if(z>=0)pole()
  const [nx,ny]=project(eye(nose))
  const screenInk=blocked?'#e98029':'#168976'
  circle(nx,ny,19,'#f8ffff36','white',4)
  circle(nx,ny,18,'#ffffff11',screenInk,2)
  path([[nx+14,ny-14],[nx+105,ny-104],[nx+128,ny-104]],undefined,'#fff',4)
  path([[nx+14,ny-14],[nx+105,ny-104],[nx+128,ny-104]],undefined,screenInk,2)
  tag(nx+124,ny-121,blocked?'立柱遮挡':'车头可见',blocked?'#b45515':'#116e60')
}
let timer=0
function pause(){
  cancelAnimationFrame(timer)
  playing.value=false
}
function seek(n:number){
  pause()
  frame.value=clamp(Math.round(n),0,95)
}
function play(){
  if(playing.value)return pause()
  if(frame.value===95)frame.value=0
  const start=performance.now()-frame.value*1000/24
  playing.value=true
  function tick(t:number){
    const n=Math.floor((t-start)*24/1000)
    frame.value=clamp(n,0,95)
    if(n>=96)pause()
    else timer=requestAnimationFrame(tick)
  }
  timer=requestAnimationFrame(tick)
}
watch(()=>props.route,()=>seek(18))
watch([frame,plan,()=>props.route],draw,{flush:'post'})
onMounted(draw)
onUnmounted(pause)
</script>

<template>
  <div class="white-preview">
    <div class="stage">
      <canvas ref="canvas" width="1440" height="783" :aria-label="'A2 几何预演，第 '+frame+' 帧，'+(current.blocked?'视线受阻':'视线畅通')"></canvas>
      <div class="mode">
        <button type="button" :aria-pressed="!plan" @click="plan=false"><Box/>机位预览</button>
        <button type="button" :aria-pressed="plan" @click="plan=true"><Map/>俯视轨迹</button>
      </div>
      <span class="badge" :class="{warning:current.blocked}">{{current.blocked?'视线受阻':'视线畅通'}}</span>
      <span class="stamper">A2 / F{{String(frame).padStart(2,'0')}}　{{(frame/24).toFixed(2)}} s</span>
      <span v-if="plan" class="route-key"><i/>当前轨迹<i/>对照轨迹</span>
    </div>
    <div class="tools">
      <button class="start" type="button" :aria-label="playing?'暂停预演':'播放预演'" @click="play"><component :is="playing?Pause:Play" fill="currentColor"/></button>
      <button type="button" aria-label="上一帧" :disabled="frame===0" @click="seek(frame-1)"><StepBack/></button>
      <div class="track">
        <i :style="{width:(frame/95*100)+'%'}"></i>
        <span v-if="range.length" :style="{left:(range[0]/95*100)+'%',width:(range.length/95*100)+'%'}"></span>
        <input aria-label="预演帧位置" type="range" min="0" max="95" step="1" :value="frame" @input="seek(Number(($event.target as HTMLInputElement).value))">
      </div>
      <button type="button" aria-label="下一帧" :disabled="frame===95" @click="seek(frame+1)"><StepForward/></button>
      <button type="button" class="locate" @click="seek(18)"><ScanLine/>定位第 18 帧</button>
    </div>
    <div class="footnote">
      <span :class="{warning:range.length}">{{range.length?'遮挡区间 F'+range[0]+'–F'+range[range.length-1]:'96 帧视线检查通过'}}</span>
      <span>24 fps · 几何模拟，仅检查车头视线，材质和车标另行复核。</span>
    </div>
  </div>
</template>

<style scoped>
.white-preview{width:100%;min-width:0;container-type:inline-size}
.stage{position:relative;overflow:hidden;border-radius:11px;background:#c9d7e1}
canvas{display:block;width:100%;height:auto;aspect-ratio:960/522}
.mode,.tools,.footnote{display:flex;align-items:center;gap:9px}
.mode,.badge,.stamper{position:absolute;z-index:1;line-height:1.4}
.mode{top:12px;left:12px;padding:3px;background:#15253ad9;border-radius:9px;gap:2px}
.white-preview button{display:inline-flex;align-items:center;justify-content:center;gap:5px;border-radius:6px;border:0;background:none;font:inherit;font-size:12px;color:inherit;white-space:nowrap;cursor:pointer;padding:6px 9px}
.white-preview button:disabled{opacity:.33;cursor:default}
.white-preview button svg{width:15px;height:15px}
.mode button{color:#e5ecfa}
.mode button[aria-pressed=true]{background:#fff;color:#313c55}
.mode button:hover:not([aria-pressed=true]){background:#ffffff24}
.badge,.stamper{padding:5px 10px;border-radius:7px;background:#e0fff3;color:#056653;font-weight:600;font-size:12px}
.badge{right:12px;top:13px}
.stamper{left:12px;bottom:12px;color:#fff;background:#16263acc;font:12px/1.4 Consolas,monospace}
.route-key{display:flex;gap:5px;align-items:center;position:absolute;bottom:12px;right:12px;border-radius:5px;background:#ffffffde;color:#35455c;font-size:11px;padding:6px 8px}
.route-key i{width:17px;border-top:3px solid #6750db}
.route-key i+i{margin-left:5px;border-top:2px dashed #8494aa}
.footnote .warning,.badge.warning{background:#fff1d8;color:#9a4e13}
.tools{margin-top:13px;color:#4f5b70;gap:7px}
.tools button{padding:7px}
.tools button:hover:not(:disabled),.tools .locate{color:#6345df;background:#f1efff}
.tools .start{background:#6345df;color:white;border-radius:50%;width:32px;height:32px;flex:none}
.tools .locate{padding:7px 10px}
.track{flex:1;position:relative;display:flex;align-items:center;height:22px;min-width:44px}
.track:before,.track i,.track span{position:absolute;left:0;background:#e0e4ef;height:5px;border-radius:5px}
.track:before{width:100%;content:''}
.track i{background:#7054e3}
.track span{background:#f6a044;height:7px}
.track input{position:absolute;left:0;width:100%;cursor:pointer;margin:0;height:100%;appearance:none;outline-offset:2px;padding:0;background:transparent;border:0}
.track input::-webkit-slider-thumb{appearance:none;width:13px;height:13px;border:2px solid white;box-shadow:0 0 0 1px #6946da;border-radius:50%;background:#6946da}
.track input::-moz-range-thumb{width:11px;height:11px;border:2px solid white;background:#6946da;border-radius:50%}
.footnote{font-size:12px;line-height:1.6;flex-wrap:wrap;color:#6a7588;margin-top:12px;gap:5px 10px}
.footnote span:first-child{padding:3px 7px;color:#126955;border-radius:5px;background:#e5f9f3}
.footnote span:first-child.warning{color:#9a4e13;background:#fff1d8}
@container(max-width:480px){
  .mode{top:6px;left:6px;padding:2px}
  .white-preview button,.badge,.stamper{font-size:10px;padding:5px}
  .tools .start{width:26px;height:26px}
  .mode button svg,.tools .locate svg{display:none}
  .badge{top:7px;right:7px}
  .stamper{bottom:6px;left:6px}
  .route-key{bottom:6px;right:6px;padding:5px;font-size:10px;gap:3px}
  .route-key i{width:12px}
  .tools{gap:3px}
}
</style>
