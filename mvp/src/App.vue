<script setup lang="ts">
import { asset } from './asset'
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { Check, CircleCheck, CircleHelp, Plus, Pencil, History, LayoutPanelTop, Film, Clapperboard, Clock3, ListVideo, ChevronRight, ChevronLeft, X, RotateCcw, RefreshCw, SlidersHorizontal, Braces, Columns2, ChevronDown, Sparkles, Download, Play, ArrowRight, FileText, Send, Search, ScrollText, ScanLine, WandSparkles, PanelsTopLeft, ArrowLeft } from 'lucide-vue-next'
import Player from './Player.vue'
import { mock as api, revisionExample } from './mock'
import { requestFor, type ModuleId } from './trace'
import DebugView from './DebugView.vue'
import { Bug, Palette } from 'lucide-vue-next'
import { current, isApproved, latest, attempts, status, stage, total, timestamp, time, numeral, type Project, type Command, type Step, type Brief, type Candidate } from './domain'

const steps=['Prompt 输入','镜头规划','生成审核','合成交付']
type Modal='help'|'rename'|'request'|'reject'|'redo'|'versions'|'send'|'compose'|'logs'|'preview'|'restart'|'generate'|''
const modal=ref<Modal>('')
const screen=ref<'work'|'history'>('work')
const debugging=ref(location.hash!=='#create')
const debugModule=ref<ModuleId>(2)
const step=ref<Step>(3)
const session='renderlab-active'
const projects=ref<Project[]>([])
const project=ref<Project>()
const draft=ref<Brief>(api.sample())
const plan=ref<string[]>([])
const selected=ref(1)
const name=ref('')
const search=ref('')
const edit=ref(''),feedback=ref('')
const compare=ref(1)
const player=ref<InstanceType<typeof Player>>()
const playhead=ref(0)
const popup=ref(''),busy=ref(''),progress=ref(0)
const sampleMode=api.capabilities.mock
let toastId:number, timer:number
function toast(t:string){popup.value=t;clearTimeout(toastId);toastId=window.setTimeout(()=>popup.value='',3000)}
const p=computed(()=>project.value!)
const shot=computed(()=>p.value.shots[selected.value])
const version=computed(()=>current(shot.value))
const previous=computed(()=>shot.value.versions.find(v=>v.version===compare.value)!)
const film=computed(()=>latest(p.value))
const passes=computed(()=>p.value.shots.filter(isApproved).length)
const all=computed(()=>passes.value===p.value.shots.length)
const edited=computed(()=>edit.value.trim()!==version.value?.prompt)
const found=computed(()=>projects.value.filter(t=>(t.name+' '+t.id).toLowerCase().includes(search.value.trim().toLowerCase())))
const start=computed(()=>p.value.shots.slice(0,selected.value).reduce((a,s)=>a+s.seconds,0))
const fullTime=computed(()=>start.value+playhead.value)
const activeBrief=computed(()=>draft.value.mode==='full'?draft.value.full.trim():draft.value.prompts.every(x=>x.trim()))
const available=computed(()=>stage(p.value))
const viewPlan=computed(()=>attempts(p.value)>0)
const previewFilm=computed(()=>film.value?.media??api.preview(p.value))
const supports=(cap:string)=>api.capabilities.features.includes(cap)
const detail=computed(()=>({
  task_id:p.value.id,revision:p.value.revision,shot_id:shot.value.id,version:version.value?.version,
  request:requestFor(p.value,shot.value,version.value?.prompt??shot.value.prompt,api.capabilities.profile),
  result:version.value?.media.ref
}))
function syncEditor(){
  edit.value=version.value?.prompt??shot.value.prompt
  feedback.value=version.value?.feedback||''
  playhead.value=0
}
function open(t:Project){
  project.value=t
  debugModule.value=latest(t)?4:2
  localStorage.setItem(session,t.id)
  selected.value=Math.max(0,t.shots.findIndex(s=>!isApproved(s)))
  step.value=stage(t)
  draft.value=JSON.parse(JSON.stringify({...t.input,name:t.name}))
  plan.value=t.shots.map(s=>s.prompt)
  syncEditor()
  screen.value='work'
  modal.value=''
}
function fresh(){
  debugging.value=false
  debugModule.value=2
  draft.value=api.sample()
  draft.value.name='曜石蓝 SUV 汽车广告 · '+numeral(projects.value.length+1)
  step.value=1;screen.value='work';modal.value=''
}
function move(n:number){
  if(step.value===1&&n>1){toast('请先生成镜头规划');return}
  if(n===1){fresh(); draft.value=JSON.parse(JSON.stringify({...p.value.input,name:p.value.name}));return}
  if(n===4&&all.value&&!film.value){modal.value='compose';return}
  if(n>available.value){toast(n===4?'请先通过全部镜头的审核':'请先完成上一步');return}
  step.value=n as Step
}
function changeShot(i:number){
  selected.value=(i+p.value.shots.length)%p.value.shots.length
  syncEditor()
}
function view(debug:boolean,idx?:number){
  if(!debug && step.value===3 && idx!==undefined && idx!==selected.value){
    if(!edited.value)changeShot(idx)
    else toast('已保留 '+shot.value.id+' 尚未提交的编辑')
  }
  debugging.value=debug
  window.scrollTo({top:0})
}
function scrub(i:number,event:MouseEvent){
  changeShot(i)
  const r=(event.currentTarget as HTMLElement).getBoundingClientRect()
  const moment=event.detail===0?0:(event.clientX-r.left)/r.width*shot.value.seconds
  nextTick(()=>player.value?.seek(moment))
}
function dialog(t:Modal){
  modal.value=t
  if(t==='rename')name.value=step.value===1?draft.value.name:p.value.name
  if(t==='versions')compare.value=[...shot.value.versions].reverse().find(x=>x.version!==shot.value.current)?.version||1
  if(t==='reject')feedback.value=shot.value.id==='A2'&&shot.value.current===1?'车标被眩光遮挡，希望前 1 秒能看清车标。':''
}
function review(v:Candidate){
  return run({type:'approve',id:shot.value.id,version:v.version})
}
function improve(){
  const s=shot.value
  edit.value=s.id==='A2'?revisionExample:s.prompt+' 保持车型和画面稳定，弱化多余反光。'
  if(feedback.value&&s.id!=='A2')edit.value+=' '+feedback.value
}
function retry(){return run({type:'regenerate',id:shot.value.id,version:version.value!.version,prompt:edit.value,feedback:feedback.value})}
function exportManifest(){
  const f=film.value!
  const data=JSON.stringify({...f.manifest,video_ref:f.media.ref,delivery_id:f.delivery,simulation:true},null,2)
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([data],{type:'application/json'}))
  a.href=url;a.download=p.value.id+'-manifest.json';a.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
async function run(c:Command){
  if(busy.value)return
  modal.value=''
  const messages:Partial<Record<Command['type'],string>>={plan:'正在解析 Prompt 并规划镜头',generate:'正在生成 3 个镜头',compose:'正在按时间线合成整片',deliver:'已发送，等待模拟回执',regenerate:'正在重新生成 '+shot.value.id}
  const waiting=messages[c.type]
  try{
    if(waiting){
      busy.value=waiting;progress.value=0
      const startTime=Date.now()
      const delay=c.type==='plan'?680:c.type==='deliver'?950:1800
      await new Promise<void>(resolve=>{
        timer=window.setInterval(()=>{progress.value=Math.min(100,Math.floor((Date.now()-startTime)*100/delay));if(progress.value===100){clearInterval(timer);resolve()}},40)
      })
    }
    const result=await api.send(p.value,c)
    projects.value=await api.list()
    if(c.type==='plan'||c.type==='generate'){ open(result); return }
    project.value=result
    if(c.type==='approve'){
      const next=p.value.shots.findIndex(s=>!isApproved(s))
      if(next>=0) changeShot(next)
      toast(next>=0?'已通过，继续审核下一镜':'全部镜头已通过，可以合成整片')
    }
    if(c.type==='approve'||c.type==='regenerate'||c.type==='reject'){
      debugModule.value=c.type==='approve'?4:3
      syncEditor()
      if(c.type==='regenerate') toast('已生成 V'+shot.value.current+'，其他镜头保持不变')
      if(c.type==='reject'){improve();dialog('redo')}
    }
    if(c.type==='compose'||c.type==='deliver'){debugModule.value=4;step.value=4;window.scrollTo({top:0,behavior:'smooth'})}
  }catch(e){toast((e as Error).message)}
  finally{busy.value=''}
}
function keyboard(e:KeyboardEvent){
  if(e.key==='Escape'&&!busy.value) modal.value=''
  if(e.code==='Space'&&!debugging.value&&screen.value==='work'&&!modal.value&&!busy.value&&['BODY','VIDEO'].includes((e.target as HTMLElement).tagName)){e.preventDefault();void player.value?.toggle()}
}
watch([modal,step,busy],()=>{player.value?.pause();document.body.style.overflow=modal.value||busy.value?'hidden':''})
onMounted(async()=>{
  projects.value=await api.list()
  open(projects.value.find(t=>t.id===localStorage.getItem(session))??projects.value[0])
  window.addEventListener('keydown',keyboard)
})
onUnmounted(()=>{clearInterval(timer);window.removeEventListener('keydown',keyboard)})
</script>
<template>
<header class="topbar">
  <div class="shell barinner">
    <button class="brand" @click="screen='work'"><img :src="asset('./mark.svg')" alt="">RenderLab</button>
    <nav>
      <button :class="{on:screen==='work'}" @click="screen='work'"><LayoutPanelTop/>渲染工作台</button>
      <button :class="{on:screen==='history'}" @click="screen='history';search=''"><History/>任务记录</button>
    </nav>
    <span class="flex"></span>
    <div class="viewTabs" role="group" aria-label="切换工作台视图" v-if="screen==='work'">
      <button :aria-pressed="!debugging" @click="view(false)"><Palette/>创作视图</button>
      <button :aria-pressed="debugging" @click="view(true)"><Bug/>调试视图</button>
    </div>
    <span class="env" v-if="sampleMode"><i></i>模拟环境</span>
    <button class="icon help" aria-label="演示指南" title="演示指南" @click="dialog('help')"><CircleHelp/></button>
    <span class="avatar" aria-label="演示用户">R</span>
  </div>
</header>
<main v-if="project" class="shell">
<template v-if="screen==='history'">
  <div class="heading"><h1>任务记录</h1><span class="flex"></span>
    <label class="search"><Search/><input v-model="search" placeholder="查找名称或编号"></label>
    <button class="btn primary" @click="fresh"><Plus/>新建任务</button>
  </div>
  <section class="card records">
    <button v-for="t in found" :key="t.id" @click="open(t)">
      <img :src="asset(current(t.shots[1])?.media.poster || t.shots[0].art)">
      <div><h3>{{t.name}}</h3><p>{{t.id}} · {{total(t)}}s · {{t.shots.length}} 个镜头</p></div>
      <span class="chip">{{status(t)}}</span>
      <small>{{attempts(t)}} 次生成 · {{t.exports.length}} 次合成</small>
      <small>{{new Date(t.updated).toLocaleString('zh-CN',{hour12:false})}}</small><ChevronRight/>
    </button>
    <p v-if="!found.length" class="empty">没有匹配的任务</p>
  </section>
</template>
<DebugView v-else-if="debugging" v-model:module-id="debugModule" :task="p" :selected="selected"
  :draft="step===1?draft:undefined" :plan="step===2&&!viewPlan?plan:undefined"
  :unsent="step===3&&edited?edit:undefined" :profile="api.capabilities.profile" @back="i=>view(false,i)"/>
<template v-else>
  <div class="heading">
    <div class="projectTitle"><h1>{{step===1?'新建渲染任务':p.name}}</h1>
      <button v-if="step!==1" class="icon" aria-label="修改任务名称" @click="dialog('rename')"><Pencil/></button>
    </div>
    <div class="steps">
      <template v-for="(label,i) in steps" :key="label">
        <i v-if="i" :class="{done:i<step}"></i>
        <button :class="{active:i+1===step,complete:i+1<step}" @click="i===0&&step===1?null:move(i+1)" :aria-current="i+1===step?'step':undefined">
          <b><Check v-if="i+1<step" :size="14" :stroke-width="3"/><template v-else>{{i+1}}</template></b>{{label}}
        </button>
      </template>
    </div>
    <button v-if="step!==1" class="btn new" @click="fresh"><Plus/>新建任务</button>
    <button v-else class="btn new" @click="open(p)"><ArrowLeft/>返回任务</button>
  </div>
  <div v-if="step===1" class="startgrid">
    <section class="card formcard">
      <div class="row spread"><h2><FileText/>输入创作需求</h2><button class="link" @click="draft=api.sample()"><RotateCcw/>载入广告示例</button></div>
      <label class="field">任务名称<input v-model="draft.name" maxlength="40" placeholder="为本次任务命名"></label>
      <div class="switch"><button v-for="m in api.capabilities.modes" :class="{on:draft.mode===m}" @click="draft.mode=m">{{m==='full'?'整片 Prompt':'逐镜 Prompt'}}</button></div>
      <textarea v-if="draft.mode==='full'" class="fullprompt" v-model="draft.full" placeholder="描述整片画面或输入带镜头编号的分镜脚本"></textarea>
      <div v-else class="multishot"><label v-for="(s,i) in draft.prompts" :key="i">A{{i+1}} · {{p.shots[i].seconds}} 秒<textarea v-model="draft.prompts[i]"></textarea></label></div>
      <div class="actions"><span class="hint">模拟规划 · 不调用模型</span><button class="btn primary" :disabled="!activeBrief||!draft.name.trim()" @click="run({type:'plan',input:draft})"><Sparkles/>生成镜头规划</button></div>
    </section>
    <section class="card settings">
      <img :src="asset(p.shots[1].art)" alt="汽车广告样片" class="exampleArt">
      <div><h2><SlidersHorizontal/>样片规格</h2>
      <dl><dt>画面比例</dt><dd>16:9 横屏</dd><dt>分辨率</dt><dd>1920 × 1080</dd><dt>帧率</dt><dd>24 fps</dd><dt>总时长</dt><dd>12 秒 · 3 个镜头</dd></dl>
      <div class="note">本演示使用固定的 SUV 广告素材。可修改文字并检查计划和请求，画面仅在预制版本间切换。</div></div>
    </section>
  </div>
  <section v-else-if="step===2" class="card planning">
    <div class="row spread"><h2><ListVideo/>镜头规划 <span class="count">3</span></h2><span class="hint">12 秒 · 288 帧 · 1920 × 1080</span></div>
    <div class="note" v-if="!viewPlan">按 3 / 4 / 5 秒预设生成了分镜草案。请核对主体、运镜和时长，确认后开始模拟生成。</div>
    <div class="planrow" v-for="(s,i) in p.shots" :key="s.id">
      <img :src="asset(s.art)" :alt="s.title">
      <div><h3>{{s.id}}　{{s.title}}</h3><small>{{s.seconds}} 秒 · {{s.seconds*p.output.fps}} 帧</small></div>
      <label>镜头 Prompt<textarea v-model="plan[i]" :readonly="viewPlan"></textarea></label>
      <div><small>审核要点</small><p>{{s.check}}</p></div>
    </div>
    <div class="actions"><button class="btn" @click="move(1)"><ChevronLeft/>返回输入</button>
      <button v-if="viewPlan" class="btn primary" @click="move(3)">查看生成结果<ArrowRight/></button>
      <button v-else class="btn primary" :disabled="plan.some(x=>!x.trim())" @click="dialog('generate')"><Sparkles/>确认并生成 3 个镜头</button>
    </div>
  </section>
  <template v-else-if="step===3&&version">
    <div class="workspace">
      <aside class="card shotlist">
        <div class="sideHead row spread"><h2><Clapperboard/>镜头列表</h2><span class="muted">已通过 <strong>{{passes}} / {{p.shots.length}}</strong></span></div>
        <div class="shotrows">
          <button v-for="(s,i) in p.shots" :key="s.id" class="shotrow" :class="{chosen:i===selected}" @click="changeShot(i)">
            <div class="mini"><img :src="asset(current(s)?.media.poster)"><span>{{s.seconds}}s</span></div>
            <div class="shotinfo">
              <h3><b>{{s.id}}</b>{{s.title}}</h3>
              <span class="verdict" :class="current(s)?.verdict">
                <CircleCheck v-if="isApproved(s)"/><RotateCcw v-else-if="current(s)?.verdict==='rejected'"/><Clock3 v-else/>
                {{isApproved(s)?'已通过':current(s)?.verdict==='rejected'?'已退回':'待审核'}}
              </span>
            </div>
            <ChevronRight class="chevron"/>
          </button>
        </div>
        <div class="editor">
          <div class="row spread"><h2><FileText/>镜头 Prompt</h2>
            <button class="quiet" @click="dialog('request')"><Braces/>模型请求</button>
          </div>
          <textarea v-model="edit" aria-label="镜头 Prompt" placeholder="输入当前镜头提示词"></textarea>
          <div class="row spread editactions">
            <button class="quiet" v-if="edited" @click="edit=version.prompt"><RotateCcw/>还原</button>
            <span class="hint" v-else>{{edit.length}} 字</span>
            <button v-if="supports('regenerate')" class="btn tint" :disabled="!edit.trim()" @click="dialog('redo')"><RefreshCw/>重新生成</button>
          </div>
        </div>
      </aside>
      <section class="card monitor">
        <Player ref="player" :media="version.media" :seconds="shot.seconds" :label="shot.id+'　'+shot.title" skip @skip="d=>changeShot(selected+d)" @tick="n=>playhead=n">
          <button v-if="supports('compare')" class="label switchTake" @click="dialog('versions')"><Columns2 v-if="shot.versions.length>1"/>{{shot.versions.length>1?'版本对比 · ':''}}V{{shot.current}}<ChevronDown/></button>
        </Player>
        <div class="reviewbar">
          <div class="qc"><h3><ScanLine/>{{version.verdict==='rejected'?'修改意见':'审核要点'}}</h3>
            <p>{{version.verdict==='rejected'?version.feedback:shot.check}}</p>
          </div>
          <div class="row reviewbuttons">
            <button class="btn" v-if="version.verdict!=='rejected'" @click="dialog('reject')"><RotateCcw/>退回修改</button>
            <button v-if="version.verdict==='rejected'" class="btn primary" @click="dialog('redo')"><RefreshCw/>修改并重做</button>
            <button v-else-if="!isApproved(shot)" class="btn primary" @click="review(version)"><Check/>审核通过</button>
            <button v-else-if="all" class="btn primary" @click="move(4)"><Film/>{{film?'查看整片':'合成整片'}}</button>
            <button v-else class="btn primary" @click="changeShot(p.shots.findIndex(s=>!isApproved(s)))">下一待审镜头<ChevronRight/></button>
          </div>
        </div>
      </section>
    </div>
    <section class="card timeline">
      <div class="row timelineHead">
        <h2><PanelsTopLeft/>整片时间线</h2>
        <span class="metadata">{{total(p)}}s <i/> 16:9 <i/> 1080p <i/> {{p.output.fps}} fps</span>
        <span class="flex"></span><button class="quiet preview" @click="dialog('preview')"><Play/>预览整片</button>
      </div>
      <div class="ruler">
        <span v-for="s in total(p)+1" :style="{left:100*(s-1)/total(p)+'%'}">{{numeral(s-1)}}s</span>
      </div>
      <div class="track">
        <button v-for="(s,i) in p.shots" :key="s.id" :class="{active:selected===i}" :style="{flex:s.seconds}" @click="scrub(i,$event)" :aria-label="'定位 '+s.id">
          <div class="strip"><img v-for="n in s.seconds" :src="asset(current(s)?.media.poster)" alt=""></div>
          <label>{{s.id}} <em>{{s.seconds}}s</em></label>
        </button>
        <i class="marker" :style="{left:100*fullTime/total(p)+'%'}"></i>
      </div>
    </section>
  </template>  <div v-else-if="step===4&&film" class="finishgrid">
    <section class="card monitor">
      <Player ref="player" :media="film.media" :seconds="total(p)" :label="'整片预览 · '+film.media.ref"/>
      <div class="reviewbar"><h3>{{p.name}}</h3><button class="btn" @click="move(3)"><ArrowLeft/>返回逐镜审核</button></div>
    </section>
    <section class="card delivery">
      <h2><CircleCheck class="green"/>{{film.delivery?'已完成交付':'整片合成完成'}}</h2>
      <p>{{film.delivery?'模拟接收方已确认收到视频和清单。':'请先预览最终版本，确认后再发送交付。'}}</p>
      <dl><dt>成片规格</dt><dd>1080p · 24 fps</dd><dt>总时长</dt><dd>12 秒 · 288 帧</dd><dt>交付内容</dt><dd>MP4 + JSON 清单</dd>
        <dt>接收方</dt><dd>场记 Agent（模拟）</dd></dl>
      <h3>已选片段</h3>
      <div class="selectedclips">
        <div v-for="s in p.shots"><img :src="asset(current(s)?.media.poster)"><small>{{s.id}} · V{{s.current}}</small></div>
      </div>
      <div v-if="film.delivery" class="receipt"><CircleCheck/>交付回执　{{film.delivery}}</div>
      <button v-else class="btn primary wide" @click="dialog('send')"><Send/>确认交付</button>
      <div class="row downloads">
        <a class="btn" :href="asset(film.media.url)" :download="p.name+'.mp4'"><Download/>下载样片</a>
        <button class="btn" @click="exportManifest"><FileText/>导出清单</button>
      </div>
    </section>
  </div>
  <footer v-if="step>1">
    <button class="quiet" @click="dialog('logs')"><ScrollText/>执行日志 <ChevronRight/></button>
    <span>{{attempts(p)}} 次生成　·　{{p.exports.length}} 次合成　·　模拟数据，不产生费用</span>
  </footer>
</template>
<Teleport to="body">
  <div v-if="modal||busy" class="overlay" @click.self="!busy&&(modal='')">
    <div class="dialog" :class="{large:modal==='preview'||modal==='versions'&&shot.versions.length>1}" role="dialog" aria-modal="true">
      <template v-if="busy"><div class="working"><RefreshCw/><h2>{{busy}}</h2><progress max="100" :value="progress"></progress><small>模拟执行 · {{progress}}%</small></div></template>
      <template v-else>
        <div class="row spread dialogHead">
          <h2>{{({help:'演示指南',rename:'修改任务名称',request:'模型请求 · '+shot.id,reject:'退回修改 · '+shot.id,redo:'重新生成 · '+shot.id,versions:shot.id+' · 版本对比',send:'确认交付',compose:'合成整片',logs:'执行日志',preview:'整片预览',generate:'确认生成',restart:''} as Record<string,string>)[modal]}}</h2>
          <button class="icon" aria-label="关闭" @click="modal=''"><X/></button>
        </div>
        <template v-if="modal==='help'">
          <p>在调试视图选择正常生成、局部重做或异常恢复，可逐次或自动回放。左侧模块显示当时的状态与累计调用次数。切换模块保留当前时点，点击父调用、模块历史或时间线记录会跳转到对应快照。回放不会修改创作任务。</p>
          <p>演示任务已通过 A1、A3。点击播放按钮或空格键，检查 A2 的前标是否被眩光遮挡。</p>
          <ol><li>选择「退回修改」，填写意见，查看修改后的 Prompt。</li><li>重新生成 A2，在画面右上角对比 V1 和 V2，选用满意的版本。</li><li>全部审核通过后合成整片，确认交付并下载样片或清单。</li></ol>
          <div class="note">本地演示固定使用 3、4、5 秒三段无声样片。A2 有两个不同机位，其他重试沿用已有画面。记录仅保存在本浏览器。</div>
          <div class="actions"><button class="btn" @click="modal=''">继续当前任务</button><button class="btn primary" @click="fresh">从 Prompt 开始</button></div>
        </template>
        <template v-if="modal==='rename'">
          <input autofocus v-model="name" maxlength="40" @keyup.enter="name.trim()&&run({type:'rename',name})">
          <div class="actions"><button class="btn" @click="modal=''">取消</button><button class="btn primary" :disabled="!name.trim()" @click="run({type:'rename',name})">保存</button></div>
        </template>
        <template v-if="modal==='request'"><p>V{{version?.version}} 实际使用的模拟参数</p><pre>{{JSON.stringify(detail,null,2)}}</pre></template>
        <template v-if="modal==='reject'">
          <p>退回 {{shot.title}} V{{shot.current}}，其他镜头的审核状态保持不变。</p>
          <label class="field">修改意见<textarea v-model="feedback" placeholder="描述需要修正的画面或动作"></textarea></label>
          <div class="actions"><button class="btn" @click="modal=''">取消</button><button class="btn primary" :disabled="!feedback.trim()" @click="run({type:'reject',id:shot.id,version:shot.current,feedback})">退回并修改 Prompt</button></div>
        </template>
        <template v-if="modal==='redo'">
          <div v-if="feedback" class="note">{{feedback}}</div>
          <label class="field"><span class="row spread">修改镜头 Prompt <button class="link" @click.prevent="improve"><WandSparkles/>套用修正示例</button></span>
            <textarea v-model="edit" class="updatePrompt"></textarea></label>
          <p>仅新增 {{shot.id}} V{{shot.versions.length+1}} 候选，保留其他镜头。模拟生成 1 次，{{shot.id==='A2'?'使用正面跟拍素材':'复用当前镜头样片'}}，无需付费。</p>
          <div class="actions"><button class="btn" @click="modal=''">暂不生成</button><button class="btn primary" :disabled="!edit.trim()" @click="retry"><RefreshCw/>确认重新生成</button></div>
        </template>
        <template v-if="modal==='versions'&&version">
          <p v-if="shot.versions.length===1">目前只有一个候选。重新生成后，可在此对比并选用版本。</p>
          <div class="compareGrid">
            <div v-for="v in shot.versions.length===1?[version]:[previous,version]" :key="v.version">
              <div class="row spread"><h3>V{{v.version}} {{v.version===shot.current?'· 当前':''}}</h3>
                <select v-if="v.version!==shot.current&&shot.versions.length>2" v-model="compare"><option v-for="o in shot.versions.filter(o=>o.version!==shot.current)" :value="o.version">对比 V{{o.version}}</option></select>
              </div>
              <video controls playsinline muted :src="asset(v.media.url)" :poster="asset(v.media.poster)"></video>
              <p>{{v.prompt}}</p>
              <button class="btn wide" :class="{primary:v.version===shot.current}" :disabled="v.verdict==='approved'" @click="review(v)"><Check/>{{v.verdict==='approved'?'已选用':'通过并选用 V'+v.version}}</button>
            </div>
          </div>
        </template>
        <template v-if="modal==='send'">
          <p>将 {{film?.media.ref}}、完整 Prompt 和逐镜清单发送给模拟场记 Agent。收到对应交付回执后标记完成。</p>
          <div class="actions"><button class="btn" @click="modal=''">取消</button><button class="btn primary" @click="run({type:'deliver',ref:film!.media.ref})"><Send/>发送交付</button></div>
        </template>
        <template v-if="modal==='compose'||modal==='generate'">
          <p>{{modal==='compose'?'将以下已审核片段直接拼接为 12 秒无声视频。合成后仍需确认交付。':'按计划各生成一个候选，合计 3 次模拟生成，不会发起真实付费请求。'}}</p>
          <div class="confirmshot" v-for="s in p.shots"><img :src="asset(current(s)?.media.poster||s.art)">{{s.id}}　{{s.title}} <small v-if="modal==='compose'">V{{s.current}}</small><span class="flex"></span>{{s.seconds}} 秒</div>
          <div class="actions"><button class="btn" @click="modal=''">取消</button>
            <button v-if="modal==='compose'" class="btn primary" @click="run({type:'compose'})">开始合成</button>
            <button v-else class="btn primary" @click="run({type:'generate',prompts:plan})">开始生成</button>
          </div>
        </template>
        <template v-if="modal==='logs'">
          <div class="note">{{p.id}}　·　共 {{attempts(p)}} 次生成，{{p.exports.length}} 次合成</div>
          <div class="log" v-for="e in [...p.events].reverse()"><small>{{timestamp(e.time)}}</small>{{e.text}}</div>
        </template>
        <template v-if="modal==='preview'"><Player :media="previewFilm" :seconds="total(p)" :label="film?'已合成版本':'草稿 · 含未审核镜头'"/><p>按当前候选顺序预览，不计入正式合成。</p></template>
      </template>
    </div>
  </div>
  <div v-if="popup" class="toast" role="status">{{popup}}</div>
</Teleport>
</main>
</template>
