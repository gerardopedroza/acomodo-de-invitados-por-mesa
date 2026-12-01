import test from 'node:test';import assert from 'node:assert/strict';import {samTargets} from '../functions/sam-targets.mjs';
test('catalogue and association require service credentials and do not expose records without them',async()=>{
 const req=new Request('https://example.com/api/integration/sam/targets?company=triall');
 assert.equal((await samTargets(req,{})).status,403);
 const malformed=new Request('https://example.com/api/integration/sam/targets?company=%3Cscript%3E',{headers:{Authorization:'Bearer '+'x'.repeat(32)}});
 assert.equal((await samTargets(malformed,{SAM_SEATING_SECRET:'x'.repeat(32)})).status,400);
});
