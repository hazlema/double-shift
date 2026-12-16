// Package the Vite build into a self-contained, double-clickable offline copy.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const read=file=>readFileSync(file,'utf8')
const data=(file,type)=>'data:'+type+';base64,'+readFileSync(file).toString('base64')
const notices=['three','@fontsource/barlow','@fontsource/barlow-condensed']
  .map(name=>read('node_modules/'+name+'/LICENSE')).join('\n\n')
writeFileSync('dist/NOTICES.txt',notices)

const assets=readdirSync('dist/assets')
const bundle=ext=>read('dist/assets/'+assets.find(a=>a.endsWith(ext)))
const models={}
for(const file of readdirSync('dist/models').filter(f=>f.endsWith('.glb'))) {
  models[file.slice(0,-4)]=data('dist/models/'+file,'model/gltf-binary')
}
const css=bundle('.css').replace(/url\(\.\/([\w-]+\.(woff2?))\)/g,(_,file,ext)=>'url('+data('dist/assets/'+file,'font/'+ext)+')')
  .replace('../salvage.png',data('dist/salvage.png','image/png'))
const js=bundle('.js').replace('./double-shift.svg',data('dist/double-shift.svg','image/svg+xml'))
  .replace(/<\/script/gi,'<\\/script')
const html=read('dist/index.html')
  .replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+css+'</style>')
  .replace(/<script type="module"[^>]*><\/script>/,()=>'<script type="module">window.shiftModels='+JSON.stringify(models)+';\n'+js+'</script>')
  .replace('</body>',()=>'<pre hidden>'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></body>')
if(!html.includes('data:image/png')||!html.includes('data:image/svg+xml;base64')||!html.includes('data:font/woff2')) throw new Error('Incomplete offline package')
writeFileSync('Double Shift.html',html)
console.log('Created Double Shift.html')
