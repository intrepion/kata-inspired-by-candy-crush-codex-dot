import assert from 'node:assert/strict';
import {mkdtempSync, realpathSync, rmSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'../..');
const temp=realpathSync(tmpdir());
const raw=mkdtempSync(join(temp,'bonbon-borough-coverage-'));
const env={...process.env,KATA_COVERAGE_RAW:raw,KATA_COVERAGE_CONFIG:join(here,'scope.json')};
delete env.KATA_COVERAGE_RUN;
const run=args=>execFileSync(process.execPath,args,{cwd:root,env,stdio:'inherit',timeout:120000});
try{
 run([join(root,'node_modules/vitest/vitest.mjs'),'run','--config',join(here,'vitest.mjs')]);
 run([join(here,'report.mjs'),raw,join(here,'coverage-report.json')]);
}finally{
 const safe=realpathSync(raw);
 assert.ok(safe===raw&&dirname(safe)===temp&&basename(safe).startsWith('bonbon-borough-coverage-'));
 rmSync(safe,{recursive:true,force:true});
}
