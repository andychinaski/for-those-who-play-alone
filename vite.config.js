import vue from '@vitejs/plugin-vue';

export default {
  root:'ui',
  plugins:[vue()],
  build:{
    outDir:'../dist', emptyOutDir:true, assetsInlineLimit:0,
    rollupOptions:{output:{entryFileNames:'client.js',
      assetFileNames: asset => asset.name.endsWith('.css') ? 'style.css' : 'assets/[name]-[hash][extname]'}}
  }
};
