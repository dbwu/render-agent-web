<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ArrowRight, Clock3, History } from 'lucide-vue-next'
import type { TraceCall } from './calls'
const props=defineProps<{entries:TraceCall[]; cursor?:number; replaying:boolean}>()
const emit=defineEmits<{seek:[number]; timeline:[];pause:[]}>()
const list=ref<HTMLElement>()
const current=computed(()=>props.entries.at(-1))
const compareId=ref<number>()
const baseline=computed(()=>props.entries.find(c=>c.index===compareId.value&&c!==current.value))
function reset(){
  const box=list.value
  if(box)box.scrollTop=box.scrollHeight
  const earlier=props.entries.slice(0,-1)
  const sameShot=earlier.filter(e=>e.shot===current.value?.shot)
  const sameAction=sameShot.filter(e=>e.state.split('_')[0]===current.value?.state.split('_')[0])
  compareId.value=(sameAction.at(-1)??sameShot.at(-1)??earlier.at(-1))?.index
}
onMounted(reset)
watch(()=>current.value?.id,()=>nextTick(reset))
</script>
<template>
  <div class="callHistory">
    <div class="historyBar">
      <h3><History/>模块执行历史 <small>{{entries.length}} 次</small></h3>
      <a href="#" @click.prevent="emit('timeline')">执行时间线 <ArrowRight/></a>
    </div>
    <template v-if="current">
      <div class="callList" ref="list" aria-label="本模块历次调用">
        <button v-for="c in entries" :key="c.id" :data-index="c.index" :aria-current="cursor===c.index?'step':undefined"
          :title="c.title+' · '+c.status+' · T+'+c.seconds+'s'" :class="{last:c===current}" @click="emit('seek',c.index)">
          <b>{{c.id}}</b>{{c.title}}
        </button>
      </div>
      <div class="callFacts">
        <div><strong>{{cursor!==current.index?'最近调用 · ':''}}{{current.id}} · {{current.title}}</strong><span class="execState" :data-status="current.status">{{current.status}}</span>
          <small><Clock3/>T + {{current.seconds}}s</small></div>
        <p>{{current.inputLabel}}　→　{{current.outputLabel}}</p>
        <p v-if="cursor!==current.index || !replaying">{{current.decision}}</p>
        <details :key="current.index" @toggle="($event.target as HTMLDetailsElement).open && emit('pause')">
          <summary>{{entries.length>1?'对比历次调用的输入、决策与输出':'查看本次调用的输入、决策与输出'}}</summary>
          <label v-if="entries.length>1">对比记录
            <select v-model="compareId" aria-label="对比记录">
              <option v-for="c in entries.slice(0,-1)" :value="c.index" :key="c.id">{{c.id}} · {{c.title}}</option>
            </select>
          </label>
          <div class="pair">
            <section v-for="record in baseline?[baseline,current]:[current]" :key="record.id">
              <b>{{record.id}} · {{record.title}}</b>
              <p>{{record.decision}}</p>
              <pre>{{JSON.stringify({input:record.input,output:record.output},null,2)}}</pre>
            </section>
          </div>
        </details>
      </div>
    </template>
    <p v-else class="noCall">当前时点尚无调用记录。</p>
  </div>
</template>
<style scoped>
.callHistory{border-top:1px solid var(--line);padding:14px 0 15px;min-width:0}
.historyBar,.historyBar h3,.historyBar a,.callFacts>div,.callFacts small,.callList,.pair,.callFacts label{display:flex;align-items:center;gap:8px}
.historyBar{justify-content:space-between}
.historyBar h3 svg,.historyBar a{color:var(--violet)}
.historyBar a{font-size:12px;text-decoration:none;gap:4px}
.historyBar a svg,.callFacts svg{width:14px}
.historyBar small{color:var(--faint)}
.callList{flex-wrap:wrap;max-height:126px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#dcd6f5 transparent;margin:10px 0 5px;padding:1px 1px 5px}
.callList button{border:1px solid var(--bd);border-radius:7px;padding:7px 10px;color:#595f76;font-size:12px}
.callList button:hover,.callList .last{border-color:#c6b9ff;background:#f6f4ff;color:var(--main)}
.callList button[aria-current=step]{background:var(--main);border-color:var(--main);color:white}
.callList b{font:600 12px Consolas,monospace}
.callFacts{border-radius:8px;background:var(--soft);padding:11px 13px;min-width:0}
.callFacts>div{font-size:13px;flex-wrap:wrap}
.callFacts small{margin-left:auto;gap:4px}
.callFacts p,.noCall{font-size:12px;line-height:1.6;margin-top:5px}
.callFacts details{margin-top:6px}
.callFacts summary{font-size:12px;color:var(--main)}
.callFacts label{font-size:12px;white-space:nowrap;margin-top:10px}
.callFacts select{padding:5px 8px;font-size:12px;min-width:0}
.pair{align-items:stretch;gap:12px;margin-top:12px}
.pair section{flex:1;min-width:0}
.pair pre{font-size:12px;margin:6px 0 0;max-height:300px;padding:10px}
@media(max-width:660px){.pair{flex-direction:column}.callFacts small{display:none}.callList button{font-size:11px}}
</style>
