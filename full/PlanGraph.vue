<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { AlertCircle, CheckCircle2, Circle, Clock3, PlayCircle } from 'lucide-vue-next'

const props=defineProps<{
  route:'ref'|'layer'
  white:boolean
  done:string[]
  active:string[]
  selected:string
  fault?:string
}>()
const emit=defineEmits<{select:[id:string]}>()
type Step={id:string;name:string;x:number;y:number;role:string;description:string}
type Link={a:string;b:string;payload:string;gate:boolean;via?:number;offset:number}
const pitch=68, halfWidth=55, halfHeight=21
const model=computed(()=>{
  const steps:Step[]=[], links:Link[]=[]
  function node(id:string,name:string,x:number,row:number,role:string,description:string){
    steps.push({id,name,x,y:row*pitch+33,role,description})
  }
  function edge(a:string,b:string,payload:string,gate=false,via?:number,offset=0){
    links.push({a,b,payload,gate,via,offset})
  }
  const refPlan=props.route==='ref', previs=!refPlan&&props.white
  const k=previs?3:1, m=refPlan?6:k+6
  node('V','条件核验',450,0,'④ 编排','分别核实 A1、A2、A3 的输入版本和分支条件。')
  node('L','核对 A1',95,1,'⑥ 资产','核实入隧道实拍片段的产品版本和使用权限，保留 72 帧。')
  node('R','核对 A3',805,1,'⑥ 资产','核实棚拍收尾片段的产品版本和使用权限，保留 120 帧。')
  edge('V','L','A1 条件通过',true)
  edge('V','R','A3 条件通过',true)
  if(refPlan){
    node('I','准备参考',450,1,'⑥ 资产 · ⑦ 制作','准备核准的产品参考与运动控制。产品核对资料仅供审核。')
    node('T','连续试片',325,2,'⑤ 模型网关','按获准的试片参数连续生成 A2 的 96 帧预览。')
    node('ET','试片取证',575,2,'⑦ 取证 · ⑥ 资产','对照输入参考，记录试片的前标可见性、曝光和运动偏差。')
    node('Q','试片审核',450,3,'③ 策略 · ① 确认','审核试片及证据。正式生成还需单独确认制作权限和预算。')
    node('N','正式生成',325,4,'⑤ 模型网关','按核准的正式设置生成完整 96 帧候选，保留生成请求及版本。')
    node('EN','正式取证',575,4,'⑦ 取证 · ⑥ 资产','对实际生成的正式候选重新取证，不沿用试片报告。')
    node('F','正式复核',450,5,'③ 策略 · ① 确认','复核实际候选的首秒前标和全程运镜。结论绑定候选版本与帧区间。')
    edge('V','I','A2 准备条件通过',true)
    edge('I','T','试片参考与控制')
    edge('I','ET','核对资料')
    edge('T','ET','试片')
    edge('T','Q','试片')
    edge('ET','Q','试片报告')
    edge('I','N','正式参考与控制',false,214)
    edge('I','EN','核对资料',false,686)
    edge('Q','N','试片审核通过',true)
    edge('N','EN','正式候选')
    edge('N','F','正式候选')
    edge('EN','F','正式取证报告')
    edge('N','M','A2 正式片段',false,325)
  }else{
    if(previs){
      node('P','白模预演',450,1,'⑦ 制作','读取白模、道路几何与候选轨迹，输出预演、轨迹和逐帧投影。')
      node('G','几何检查',450,2,'⑦ 制作','检查轨迹、净空及首秒遮挡。几何通过后仍需验证实际画面的前标可辨性。')
      edge('V','P','预演条件通过',true)
      edge('P','G','轨迹与投影')
      edge('P','K','选定轨迹',false,581)
      edge('G','K','几何检查通过',true)
    }
    node('K','制作准备',450,k,'⑦ 制作', (previs?'读取 P 的轨迹并验证 G 的通过记录。':'直接核对已登记的轨迹。')+'对齐相机、车辆运动、光照与空景深度。')
    edge('V','K','A2 控制条件通过',true,previs?309:undefined)
    const trial=['前标','过渡','右后']
    const intervals=['[0, 24)','[36, 60)','[72, 96)']
    for(let i=0;i<3;i++){
      const b='TB'+(i+1), c='TC'+(i+1), t='T'+(i+1), x=194+i*256
      node(b,'空景',x-64,k+1,'⑤ 模型网关',intervals[i]+' 帧，读取相机、深度与光照，生成无车空景。')
      node(c,'车辆层',x+64,k+1,'⑦ 制作',intervals[i]+' 帧，保持相机与车辆运动同步。'+(!i?'保留前标逐帧投影与可见性。':''))
      node(t,trial[i]+'试片',x,k+2,'⑦ 制作','按原镜头帧号合成 '+intervals[i]+' 的'+['前标','明暗过渡','右后方'][i]+'试片。')
      edge('K',b,'相机、深度与光照')
      edge('K',c,'相机、运动与光照')
      edge(b,t,'试片空景')
      edge(c,t,'试片车辆层')
      edge(t,'Q',trial[i]+'试片')
    }
    node('Q','试片复核',450,k+3,'③ 策略 · ① 确认','汇总三个窗口和前标可见性记录，确认正式方案适用范围。正式制作还需独立授权。')
    edge('TC1','Q','前标可见性',false,317)
    node('BG','正式空景',325,k+4,'⑤ 模型网关','沿用核准的相机和光照，生成正式的 96 帧无车背景。')
    node('CAR','正式车辆',575,k+4,'⑦ 制作','渲染连续的正式车辆层和首秒前标记录，供合成与复核。')
    edge('K','BG','相机、深度与光照',false,50)
    edge('K','CAR','相机、运动与光照',false,850)
    edge('Q','BG','试片通过',true)
    edge('Q','CAR','试片通过',true)
    node('C','合成 A2',325,k+5,'⑦ 制作','逐帧对齐背景和车辆层，检查反射、接地与运动模糊，合成 96 帧候选。')
    node('F','正式复核',575,k+5,'③ 策略 · ① 确认','核对 A2 实际片段与车辆层证据。首秒需要分别确认完整入画、无遮挡及清晰可辨。')
    edge('BG','C','正式空景')
    edge('CAR','C','正式车辆层')
    edge('C','F','连续 96 帧')
    edge('CAR','F','前标可见性记录')
    edge('C','M','A2 合成片段')
  }
  node('M','选段清单',450,m,'④ 编排','按 A1、A2、A3 顺序锁定片段、版本、源区间和整片时间映射。')
  node('O','导出核查',325,m+1,'⑦ 制作 · ⑥ 保管','检查整片 288 帧、两个切点与 [72, 96) 展示窗口。确认实际导出的版本。')
  node('D','交付回执',575,m+1,'⑧ 交付','确认发布许可，交付成片和清单。只有与本次交付匹配的业务回执才能结单。')
  edge('L','M','A1 核准片段',false,17)
  edge('R','M','A3 核准片段',false,883)
  edge('F','M','正式复核通过',true)
  edge('M','O','合成清单')
  edge('M','D','交付清单')
  edge('O','D','成片文件',false,undefined,-6)
  edge('O','D','导出核查通过',true,undefined,6)
  return {steps,links,height:(m+2)*pitch}
})
const nodes=computed(()=>new Map(model.value.steps.map(s=>[s.id,s])))
const focus=computed(()=>nodes.value.get(props.selected)??nodes.value.get(props.fault??'')??nodes.value.get(props.active[0])??model.value.steps[0])
const neighbors=computed(()=>[
  {heading:'直接依赖',items:model.value.links.filter(e=>e.b===focus.value.id).map(e=>({...e,id:e.a}))},
  {heading:'后继节点',items:model.value.links.filter(e=>e.a===focus.value.id).map(e=>({...e,id:e.b}))}
])
const related=(e:Link)=>e.a===focus.value.id||e.b===focus.value.id
const state=(id:string)=>props.fault===id?'error':props.done.includes(id)?'done':props.active.includes(id)?(['Q','F','G','O'].includes(id)?'review':'active'):'wait'
const labels={error:'异常',done:'已完成',active:'执行中',review:'待复核',wait:'未执行'}
const icons={error:AlertCircle,done:CheckCircle2,active:PlayCircle,review:Clock3,wait:Circle}
function path(e:Link){
  const a=nodes.value.get(e.a)!, b=nodes.value.get(e.b)!
  if(a.y===b.y) return 'M'+(a.x+halfWidth)+' '+(a.y+e.offset)+'H'+(b.x-halfWidth-3)
  if(e.via!==undefined){
    // Route long dependencies outside their intervening rows, including the two asset rails.
    const x0=a.x+Math.sign(e.via-a.x)*halfWidth
    const x1=b.x+Math.sign(e.via-b.x)*(halfWidth+3)
    if(e.via===a.x) return 'M'+a.x+' '+(a.y+halfHeight)+'V'+b.y+'H'+x1
    const toward=e.via<a.x?-1:1
    if(e.a==='K')return 'M'+(a.x+46*toward)+' '+(a.y+halfHeight)+'v5H'+e.via+'V'+b.y+'H'+x1
    const endY=b.y+(['L','R'].includes(a.id)?9:0)
    return 'M'+x0+' '+a.y+'H'+e.via+'V'+endY+'H'+x1
  }
  const dx=b.x-a.x
  const x0=a.x+Math.max(-35,Math.min(35,dx*.12))
  const x1=b.x-Math.max(-35,Math.min(35,dx*.12))
  const y0=a.y+halfHeight,y1=b.y-halfHeight-3
  return 'M'+x0+' '+y0+' C'+x0+' '+(y0+14)+' '+x1+' '+(y1-14)+' '+x1+' '+y1
}
const viewport=ref<HTMLElement>()
function center(){
  const el=viewport.value
  if(el && el.scrollWidth>el.clientWidth)el.scrollLeft=focus.value.x/900*el.scrollWidth-el.clientWidth/2
}
watch(()=>[props.route,props.white,props.selected],()=>nextTick(center),{immediate:true})
</script>
<template>
  <div class="pg">
    <header>
      <b>{{model.steps.length}} 个节点</b>
      <span class="legend"><i/>数据传递</span>
      <span class="legend"><i class="dashed"/>检查通过</span>
      <small>选择节点追溯依赖</small>
    </header>
    <div class="graph-scroll" ref="viewport">
      <div class="field" :style="{height:model.height+'px'}">
        <svg :viewBox="'0 0 900 '+model.height" preserveAspectRatio="none" aria-hidden="true" class="wires">
          <defs>
            <marker v-for="id in ['regular','signal']" :id="'dag-'+id" :key="id" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0 0L8 4L0 8Z" :fill="id==='signal'?'#6846e4':'#aab3c7'"/>
            </marker>
          </defs>
          <path v-for="e in model.links" :key="e.a+e.b+e.payload" :d="path(e)" fill="none"
            :stroke="related(e)?'#6846e4':'#b8c2d3'" :stroke-width="related(e)?2:1.3"
            :stroke-dasharray="e.gate?'4 3':undefined" :marker-end="related(e)?'url(#dag-signal)':'url(#dag-regular)'"/>
        </svg>
        <button v-for="s in model.steps" :key="s.id" type="button" class="step" :data-node="s.id" :data-status="state(s.id)"
          :aria-pressed="focus.id===s.id" :title="s.id+' · '+s.name+' · '+labels[state(s.id)]"
          :aria-label="s.id+' '+s.name+' '+labels[state(s.id)]"
          :style="{left:s.x/9+'%',top:s.y+'px'}" @click="emit('select',s.id)">
          <span><b>{{s.id}}</b> {{s.name}}</span>
          <small><component :is="icons[state(s.id)]" :size="11"/>{{labels[state(s.id)]}}</small>
        </button>
      </div>
    </div>
    <div class="inspector" aria-live="polite">
      <div class="title"><b>{{focus.id}} · {{focus.name}}</b><span>{{focus.role}}</span></div>
      <p>{{focus.description}}</p>
      <div class="bounds" v-for="group in neighbors" :key="group.heading">
        <span>{{group.heading}}</span>
        <div>
          <small v-if="!group.items.length">无</small>
          <button v-for="l in group.items" type="button" :key="l.id+l.payload" :class="{gate:l.gate}" @click="emit('select',l.id)">
            <b>{{l.id}}</b>{{l.payload}}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.pg{font-size:13px;min-width:0;color:#333950;line-height:1.45}
.pg header,.legend,.step small,.bounds,.bounds>div,.bounds button,.title{display:flex;align-items:center}
.pg header{gap:16px;flex-wrap:wrap;margin:0 0 12px}
.pg header small{margin-left:auto}
.pg header small,.legend,.bounds small,.title span,.bounds>span{color:#727c91;font-size:12px}
.legend{gap:6px}
.legend i{width:23px;border-top:1.5px solid #939eb2}
.legend .dashed{border-top-style:dashed}
.graph-scroll{border:1px solid #e5e8ef;border-radius:11px;overflow-x:auto;background:radial-gradient(circle,#e5e8f0 .78px,transparent 1px) 0 0/14px 14px,#f9fafe}
.field{min-width:782px;position:relative;isolation:isolate}
.wires{position:absolute;inset:0;width:100%;height:100%;max-width:none;pointer-events:none}
.pg button{font:inherit;color:inherit;cursor:pointer;transition:box-shadow .14s,background .14s}
.pg button:focus-visible{outline:2px solid #6947ed;outline-offset:3px}
.pg .step{position:absolute;transform:translate(-50%,-50%);width:12.22222%;height:42px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;line-height:1.35;border-radius:7px;border:1px solid #dce0ec;background:white;white-space:nowrap;box-shadow:0 1px 2px #38375007;padding:0;font-size:12px;font-weight:550;--state:#838ea5}
.step b,.bounds b{font:700 11px Consolas,monospace}
.step b{margin-right:3px}
.step small{font-size:10px;gap:3px;color:var(--state);font-weight:450}
.step small svg{width:11px;height:11px}
.pg .step[data-status="done"]{--state:#08785e;background:#f2fdf9;border-color:#b4e3d5}
.pg .step[data-status="active"]{--state:#6441da;background:#f2edff;border-color:#c6b7fa}
.pg .step[data-status="review"]{--state:#a26307;background:#fffaed;border-color:#f2d197}
.pg .step[data-status="error"]{--state:#c43e44;background:#fff4f6;border-color:#f0a4af}
.pg .step[aria-pressed=true],.pg .step:hover{box-shadow:0 0 0 1px #6345df,0 0 0 4px #6345df1f;border-color:#6345df}
.inspector{padding:14px 2px 0}
.title{gap:12px}
.title b{color:#5635c2}
.inspector p{font-size:13px;line-height:1.65;margin:6px 0 10px;color:#525e73}
.bounds{gap:10px;margin-top:7px;align-items:baseline}
.bounds>span{flex:none}
.bounds>div{gap:6px;flex-wrap:wrap}
.pg .bounds button{gap:6px;font-size:11px;padding:4px 7px;border-radius:6px;background:#fafbfe;border:1px solid #dee3f0}
.pg .bounds .gate{border-style:dashed;background:#f8f5ff;border-color:#c3b5fa}
.pg .bounds button:hover{color:#5635c2;background:#f0ecff}
@media(max-width:560px){.pg header{gap:8px 12px}.pg header small{display:none}}
</style>
