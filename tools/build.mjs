import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { readFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const publicDir = join(root, 'public')
const media = readdirSync(join(publicDir, 'media'))
const load = path => readFileSync(join(publicDir, path)).toString('base64')
const icon = 'data:image/svg+xml;base64,' + load('mark.svg')
const mime = {jpg:'image/jpeg', mp4:'video/mp4'}
mkdirSync(join(root, 'dist'), {recursive:true})

async function pack(folder, name, files) {
  // Each review page has its own JS and CSS, so file:// opens without a server.
  const { output } = await build({
    root: join(root, folder), configFile: false, publicDir, plugins:[vue()], base:'./',
    build:{ write:false, copyPublicDir:false, cssCodeSplit:false, target:'es2022',
      rollupOptions:{output:{inlineDynamicImports:true}} }
  })
  const html = output.find(item => item.fileName === 'index.html').source
  const css = output.find(item => item.fileName.endsWith('.css')).source
  const js = output.find(item => item.isEntry).code.replace(/<\/script/gi,'<\\/script')
  const mapping = files.map(file => {
    const type = mime[file.split('.').pop()]
    if (!type) throw new Error('Unsupported media ' + file)
    return JSON.stringify('./media/'+file) + ':decode("' + load('media/'+file) + '","' + type + '")'
  })
  const preload = 'function decode(data,type){const s=atob(data),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return URL.createObjectURL(new Blob([a],{type}))}\n' +
    'window.renderLabMedia={"./mark.svg":"' + icon + '",' + mapping.join(',\n') + '};\n'
  const page = html.replace(/<script type="module"[^>]+src="[^"]+"><\/script>/,'')
    .replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+css+'</style>')
    .replace('href="./mark.svg"', 'href="'+icon+'"')
    .replace('</body>',()=>'<script>'+preload+'</script><script type="module">'+js+'</script></body>')
  if (/src="\.\/assets\/|href="\.\/assets\//.test(page)) throw Error('Unexpected asset dependency')
  writeFileSync(join(root,'dist',name), page)
  console.log('dist/'+ name, (Buffer.byteLength(page)/1048576).toFixed(2),'MiB')
}

await pack('.', 'RenderLab-Web.html', ['film.mp4','film-b.mp4'])
await pack('mvp', 'RenderLab.html', media)
await pack('full', 'RenderLab-Full.html', media)
