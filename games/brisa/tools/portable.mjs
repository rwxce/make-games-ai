import {readFileSync as read, writeFileSync} from 'node:fs'
const inline=(file,type)=>'data:'+type+';base64,'+read('dist/'+file).toString('base64')
const html=read('dist/index.html','utf8')
 .replace(/<script[^>]+src="\/?([^"]+)"[^>]*><\/script>/,(_,path)=>'<script type="module">'+read('dist/'+path,'utf8').replace('./pilot.glb',inline('pilot.glb','model/gltf-binary')).replace(/<\/script/gi,'<\\/script')+'</script>')
 .replace(/<link[^>]+href="\/?([^"]+\.css)"[^>]*>/,(_,path)=>'<style>'+read('dist/'+path,'utf8').replace(/url\(\/?(assets\/[^)]+\.(woff2?))\)/g,(_,file,ext)=>'url('+inline(file,'font/'+ext)+')')+'</style>')
if(!html.includes('data:model/gltf-binary')||!html.includes('data:font/woff2'))throw new Error('Missing inline assets')
writeFileSync('dist/Brisa.html',html)
