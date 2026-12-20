import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const read = p => readFileSync(p,'utf8')
const data = p => readFileSync(p).toString('base64')
const font = 'node_modules/@fontsource/anton/'
const three = 'node_modules/three/'
const bundle = read('src/shell.html')
  .replace('@cover',data('src/valley.webp'))
  .replace('@anton',data(font+'files/anton-latin-400-normal.woff2'))
  .replace('@licenses',()=>[three,font].map(p=>read(p+'LICENSE')).join('\n'))
  .replace('@engine',()=>read(three+'build/three.min.js'))
  .replace('@game',()=>read('src/game.js')+'\n'+read('src/radio.js'))
mkdirSync('dist',{recursive:true})
writeFileSync('dist/index.html',bundle)
