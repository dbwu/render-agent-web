import { test, after } from 'node:test'
import { strict as assert } from 'node:assert'
import { createServer } from 'vite'
const vite = await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
after(()=>vite.close())
const {projects, timeline} = await vite.ssrLoadModule('/src/projects.ts')
const {start, decide, advance, generationCount, modes, deliveryId} = await vite.ssrLoadModule('/src/engine.ts')
for (const p of projects) {
  for (const [mode,label] of Object.entries(modes)) {
    test(p.group+' · '+label,()=>{
      const r=start(p,mode)
      const total=timeline(p).at(-1).end
      assert.ok(p.issue.focus.every(n=>n>=0 && n<total))
      assert.equal(generationCount(r),p.shots.filter(s=>s.source==='model').length)
      assert.equal(r.calls.some(c=>c.title.startsWith('白模预演')),p.shots.some(s=>s.source==='geometry'))
      assert.equal(decide(p,r,1,true),false)
      advance(p,r)
      assert.equal(r.phase,'review')
      if(mode==='repair'){
        const calls=generationCount(r)
        r.checks=[...p.checks]
        assert.equal(decide(p,r,1,true),false)
        assert.equal(decide(p,r,1,false),false)
        r.note=p.issue.evidence
        assert.ok(decide(p,r,1,false))
        assert.equal(decide(p,r,1,false),false)
        advance(p,r)
        assert.equal(r.version,2)
        assert.equal(r.checks.length,0)
        assert.equal(r.decisions[0].note,p.issue.evidence)
        assert.equal(generationCount(r)-calls,p.issue.cause==='render'?1:0)
        if(p.issue.cause==='export')assert.deepEqual(r.calls.filter(c=>c.version===2).map(c=>c.module),[7,6])
      }
      r.checks=[...p.checks]
      assert.equal(decide(p,r,0,true),false)
      assert.ok(decide(p,r,r.version,true))
      const count=generationCount(r)
      const id=deliveryId(p,r)
      advance(p,r)
      if(mode==='recover'){
        assert.equal(r.phase,'lost')
        advance(p,r)
        assert.equal(deliveryId(p,r),id)
        assert.equal(r.calls.at(-2).input,r.calls.at(-1).input)
      }
      assert.equal(r.phase,'done')
      const last=r.calls.length
      advance(p,r)
      assert.equal(last,r.calls.length)
      assert.equal(count,generationCount(r))
      assert.ok(r.calls.every((c,i)=>c.seq===i+1&&(i===0?c.parent===null:c.parent>=1&&c.parent<c.seq)))
    })
  }
}
test('未配置行业标签的单镜任务也能独立批复',()=>{
  const p={...projects[0],id:'UNKNOWN',group:'',fps:25,checks:['节奏一致'],shots:[{...projects[0].shots[0],seconds:9,id:'X'}]}
  const first=start(p,'normal'), other=start(p,'normal')
  first.checks.push(p.checks[0])
  assert.ok(decide(p,first,1,true))
  assert.equal(other.phase,'review')
  assert.equal(other.checks.length,0)
  assert.equal(timeline(p)[0].end,225)
  assert.equal(generationCount(first),1)
})
