import {join} from 'node:path';
import {afterAll} from 'vitest';
import {writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
afterAll(()=>writeFileSync(join(process.env.KATA_COVERAGE_RAW,randomUUID()+'.json'),JSON.stringify(globalThis.__coverage__??{})));
