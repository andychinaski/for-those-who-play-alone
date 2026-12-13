import vue from '@vitejs/plugin-vue';

export default {
  root:'assets/table',
  plugins:[vue()],
  build:{
    outDir:'../../dist', emptyOutDir:true,
    rollupOptions:{output:{entryFileNames:'client.js',assetFileNames:'style.css'}}
  }
};
