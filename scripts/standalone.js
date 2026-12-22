// Package the Vite build into a self-contained, double-clickable offline copy.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const read=file=>readFileSync(file,'utf8')
const data=(file,type)=>'data:'+type+';base64,'+readFileSync(file).toString('base64')
const notices=['three','@fontsource/barlow','@fontsource/barlow-condensed']
  .map(name=>read('node_modules/'+name+'/LICENSE')).join('\n\n')
writeFileSync('dist/NOTICES.txt',notices)

const assets=readdirSync('dist/assets')
const bundle=ext=>read('dist/assets/'+assets.find(a=>a.endsWith(ext)))
// Everything the game would fetch, keyed by file name without its extension.
const pack=(folder,ext,type)=>Object.fromEntries(readdirSync('dist/'+folder).filter(f=>f.endsWith(ext))
  .map(f=>[f.slice(0,-ext.length),data('dist/'+folder+'/'+f,type)]))
const embedded={
  shiftModels:pack('models','.glb','model/gltf-binary'),
  shiftTextures:pack('textures','.webp','image/webp'),
  shiftAudio:pack('audio','.mp3','audio/mpeg'),
}
const css=bundle('.css').replace(/url\(\.\/([\w-]+\.(woff2?))\)/g,(_,file,ext)=>'url('+data('dist/assets/'+file,'font/'+ext)+')')
  .replace('../title.webp',data('dist/title.webp','image/webp'))
const js=bundle('.js').replace('./double-shift.svg',data('dist/double-shift.svg','image/svg+xml'))
  .replace(/<\/script/gi,'<\\/script')
const globals=Object.entries(embedded).map(([name,files])=>'window.'+name+'='+JSON.stringify(files)+';\n').join('')
const html=read('dist/index.html')
  .replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+css+'</style>')
  .replace(/<script type="module"[^>]*><\/script>/,()=>'<script type="module">'+globals+js+'</script>')
  .replace('</body>',()=>'<pre hidden>'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></body>')
if(!css.includes('data:image/webp')||!html.includes('data:image/svg+xml;base64')||!html.includes('data:font/woff2')||
  Object.values(embedded).some(files=>!Object.keys(files).length)) throw new Error('Incomplete offline package')
writeFileSync('Double Shift.html',html)
console.log('Created Double Shift.html · '+(html.length/1e6).toFixed(1)+' MB')
