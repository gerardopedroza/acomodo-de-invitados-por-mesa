import {mkdir,cp,rm,copyFile} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await mkdir('dist/vendor/pdfjs',{recursive:true});
for(const f of ['index.html','admin.html','events.html','library.html','workspace.html','_headers','_routes.json'])await copyFile(f,'dist/'+f);
await cp('src','dist/src',{recursive:true});const base='node_modules/pdfjs-dist/';
for(const f of ['pdf.mjs','pdf.worker.mjs'])await copyFile(base+'build/'+f,'dist/vendor/pdfjs/'+f);
for(const f of ['cmaps','standard_fonts'])await cp(base+f,'dist/vendor/pdfjs/'+f,{recursive:true});
await copyFile(base+'LICENSE','dist/vendor/pdfjs/LICENSE');
