import {build} from 'vite';
import {fileURLToPath} from 'node:url';
import config from '../vite.config.js';

// A restricted Windows host may deny esbuild's child process. The UI is plain
// JS, so use Vue's prebuilt production runtime and Rollup alone in that case.
try {
  await build({...config,configFile:false,logLevel:'silent'});
} catch (error) {
  if ((error.pluginCode ?? error.code) !== 'EPERM' || error.syscall !== 'spawn') throw error;
  console.warn('Child processes unavailable, using the prebuilt Vue runtime.');
  const vue=fileURLToPath(new URL('../node_modules/vue/dist/vue.runtime.esm-browser.prod.js',import.meta.url));
  await build({...config,configFile:false,esbuild:false,
    resolve:{preserveSymlinks:true,alias:{vue:vue.replaceAll('\\','/')}},
    build:{...config.build,minify:false,target:'esnext',cssMinify:false}});
}
