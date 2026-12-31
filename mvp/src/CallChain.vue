<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, CornerUpLeft, Route } from 'lucide-vue-next'
import type { TraceCall } from './calls'
import type { ModuleId } from './trace'
import { moduleNames } from './diagnostics'

const props=defineProps<{call?:TraceCall}>()
const emit=defineEmits<{module:[id:ModuleId]; seek:[index:number]}>()

// Each arrow represents an explicit handoff on this call, independent of timeline order.
const nodes=computed(()=>{
  const c=props.call
  return c?[
    {role:'来源',actor:c.from,label:c.inputLabel},
    {role:'当前',actor:c.module,label:c.title},
    {role:'去向',actor:c.to,label:c.outputLabel}
  ]:[]
})
const parent=computed(()=>{
  const c=props.call
  return c&&c.parent!==undefined&&c.parent>=0&&c.parent<c.index?c.parent:null
})
const number=(n:number)=>String(n).padStart(2,'0')
function inspectActor(actor:ModuleId|string){
  if(typeof actor==='number')emit('module',actor)
}
function seekParent(){
  if(parent.value!==null)emit('seek',parent.value)
}
</script>

<template>
  <section class="card callChain" aria-label="动态调用链">
    <div class="chainHead">
      <h2><Route/>动态调用链</h2>
      <span v-if="call"><b>{{call.id}}</b> T + {{call.seconds}}s <strong v-if="call.shot">{{call.shot}}</strong></span>
    </div>
    <template v-if="call">
      <div class="chainPath">
        <template v-for="(node,i) in nodes" :key="node.role">
          <ArrowRight v-if="i" aria-hidden="true"/>
          <div class="chainNode" :class="{current:i===1}">
            <div class="actor">
              <small>{{node.role}}</small>
              <button v-if="typeof node.actor==='number'" type="button"
                :aria-label="'查看'+node.role+'模块 '+moduleNames[node.actor-1]"
                @click="inspectActor(node.actor)">
                <span>{{number(node.actor)}}</span>{{moduleNames[node.actor-1]}}
              </button>
              <b v-else>{{node.actor}}</b>
              <span v-if="i===1" class="state" :data-status="call.status">{{call.status}}</span>
            </div>
            <div class="payload">{{node.label}}</div>
          </div>
        </template>
      </div>
      <button v-if="parent!==null" type="button" class="goParent"
        :aria-label="'回到父调用 C'+number(parent+1)" @click="seekParent">
        <CornerUpLeft/>父调用 C{{number(parent+1)}}
      </button>
    </template>
    <small v-else>尚无模块调用</small>
  </section>
</template>

<style scoped>
.callChain{display:flex;align-items:center;gap:18px;margin-bottom:16px;padding:12px 18px}
.chainHead{flex:none;display:flex;flex-direction:column;gap:7px}
.chainHead h2{font-size:14px}
.chainHead h2 svg,.chainHead b{color:var(--main)}
.chainHead>span{display:flex;align-items:center;gap:8px;font-size:12px;color:#626b84;font-variant-numeric:tabular-nums}
.chainHead strong{font-weight:550}
.chainHead b,.actor button span{font:600 12px Consolas,monospace}
.chainPath{flex:1;min-width:0;display:grid;grid-template-columns:1fr auto 1.2fr auto 1fr;align-items:center;gap:9px}
.chainPath>svg{width:20px;height:20px;color:#a69acb}
.chainNode{min-width:0;padding:10px 13px;background:var(--soft);border-radius:9px}
.chainNode.current{background:var(--weak);box-shadow:inset 0 0 0 1px #ded6ff}
.actor{display:flex;align-items:center;flex-wrap:wrap;gap:4px 9px;font-size:13px;line-height:20px}
.actor small{color:#6a738b}
.actor b,.actor button{font-weight:600;white-space:normal;overflow-wrap:anywhere;text-align:left}
.actor button:hover{text-decoration:underline;text-underline-offset:3px}
.actor button span{color:#717991}
.current .actor button,.current .actor button span{color:var(--violet)}
.payload{margin-top:4px;font-size:12px;line-height:1.5;color:#505970;overflow-wrap:anywhere}
.state{font-size:11px;font-weight:550;line-height:17px;padding:1px 7px;border-radius:6px;color:var(--violet);background:white}
.state[data-status="已完成"],.state[data-status="已复用"]{color:#08755c;background:#d8f5ea}
.state[data-status="异常"]{color:#ac3931;background:#ffe5e2}
.state[data-status="恢复中"],.state[data-status="待审核"],.state[data-status="等待回执"]{color:#8d5204;background:#fff0cf}
.goParent{color:var(--violet);font-size:12px;gap:5px;padding:6px 0}
.goParent:hover{text-decoration:underline;text-underline-offset:3px}
.goParent svg{width:14px;height:14px}
@media(max-width:1100px){
  .callChain{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:9px;padding:11px 14px}
  .chainHead{flex-direction:row;align-items:center;gap:13px;flex-wrap:wrap}
  .goParent{grid-area:1/2;padding:3px 0}
  .chainPath{grid-area:2/1/3/-1;gap:6px}
}
@media(max-width:760px){
  .chainNode{padding:8px 10px}
  .actor{font-size:12px;gap:4px 6px}
  .chainPath{gap:4px}
  .chainPath>svg{width:15px}
}
@media(max-width:610px){
  .callChain{gap:7px;padding:10px;margin-bottom:12px}
  .chainHead{gap:3px 9px}
  .chainHead h2{font-size:13px;gap:5px}
  .chainHead>span{gap:5px;font-size:11px}
  .chainHead h2 svg{width:15px}
  .chainPath{grid-template-columns:minmax(0,1fr);gap:3px;position:relative}
  .chainNode{display:flex;align-items:center;flex-wrap:wrap;gap:3px 10px;padding:6px 8px 6px 22px}
  .payload{flex:1 1 110px;margin-top:0}
  .chainPath>svg{position:absolute;left:4px;height:14px;transform:rotate(90deg);color:#8472bd}
  .chainPath>svg:nth-of-type(1){grid-row:2;top:-8px}
  .chainPath>svg:nth-of-type(2){grid-row:3;top:-8px}
}
</style>
