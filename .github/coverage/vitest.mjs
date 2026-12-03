import path from 'node:path';
import {createInstrumenter} from 'istanbul-lib-instrument';
import fs from 'node:fs';
const {scope}=JSON.parse(fs.readFileSync(new URL('./scope.json',import.meta.url)));
export default {
 plugins:[{name:'authored-measurement',enforce:'pre',transform(code,id){
   const name=path.relative(process.cwd(),id);
   if(!Object.hasOwn(scope,name))return;
   const ins=createInstrumenter({esModules:true,parserPlugins:['typescript'],compact:false,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false});
   return {code:ins.instrumentSync(code,name),map:null};
 }}],
 test:{include:['tests/engine.test.ts','tests/save.test.ts','.github/coverage/ui.case.ts'],setupFiles:['./.github/coverage/setup.mjs']}
};
