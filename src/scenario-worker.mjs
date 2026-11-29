import {createEngine} from './engine.mjs';
import {S} from './scenarios.mjs';
self.onmessage=e=>{try{const {state,catalog}=e.data,E=createEngine(catalog);const r=S.generate(state,E,{onProgress:name=>self.postMessage({progress:name})});self.postMessage({result:r});}catch(e){self.postMessage({result:{error:e.message||'No se pudieron generar propuestas.'}});}};