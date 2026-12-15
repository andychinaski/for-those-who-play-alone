import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../',import.meta.url));
export function bundle(destination) {
  function copy(source,target = source) {
    const path = join(destination,target);
    mkdirSync(dirname(path),{recursive:true});
    copyFileSync(join(root,source),path);
  }
  copy('skill/SKILL.md','SKILL.md');
  const {name,version,type} = JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
  writeFileSync(join(destination,'package.json'),JSON.stringify({name,version,type,private:true,skill:true})+'\n');
  for (const file of ['index.html','client.js','style.css']) copy('dist/'+file);
  for (const file of readdirSync(join(root,'dist/assets'))) copy('dist/assets/'+file);
  for (const dir of ['scripts','scripts/core','scripts/bots','scripts/games','scripts/transport','scripts/migrations','node_modules/ws/lib']) {
    for (const file of readdirSync(join(root,dir),{withFileTypes:true})) {
      if (file.isFile() && /\.(js|sql)$/.test(file.name)) copy(dir+'/'+file.name);
    }
  }
  for (const file of ['package.json','wrapper.mjs','index.js','LICENSE']) copy('node_modules/ws/'+file);
  copy('node_modules/vue/LICENSE','licenses/vue.txt');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = join(root,'build','play-alone');
  bundle(output);
  console.log(output);
}
