import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeAgentGraph, validateManifest } from '../docs/runtime.mjs';
import { createStaticServer } from '../scripts/local-preview.mjs';

const ROOT_DIR = resolve(fileURLToPath(import.meta.url), '..', '..');
const manifest = JSON.parse(readFileSync(resolve(ROOT_DIR, 'docs/agent-manifest.json'), 'utf8'));
const wellKnown = JSON.parse(readFileSync(resolve(ROOT_DIR, 'docs/.well-known/agent.json'), 'utf8'));

test('Manifest and .well-known/agent.json conform to Open Agentic Web v1', () => {
  const check = validateManifest(manifest);
  assert.equal(check.valid, true);
  assert.equal(wellKnown.specVersion, 'open-agentic-web/1.0');
  assert.equal(wellKnown.frontAgent, manifest.frontAgent);
});

test('In-browser multi-agent runtime completes pediatric and Rx scenarios', () => {
  const r1 = executeAgentGraph(manifest, 'pediatric-night');
  assert.equal(r1.budgetBlocked, false);
  assert.equal(r1.trace.length, 4);
  assert.ok(r1.trace.every((t) => t.nandaVerified));

  const r2 = executeAgentGraph(manifest, 'rx-wheelchair');
  assert.equal(r2.budgetBlocked, false);
  assert.equal(r2.trace.length, 3);
});

test('Mozilla Otari pre-debit guardrail blocks hop before budget overrun', () => {
  const r3 = executeAgentGraph(manifest, 'otari-budget-trip');
  assert.equal(r3.budgetBlocked, true);
  assert.equal(r3.trace[r3.trace.length - 1].status, 'BLOCKED_BUDGET');
  assert.ok(r3.spentTokens <= r3.budget);
});

test('Static HTTP server exposes UI, agent-manifest.json, and /.well-known/agent.json with CORS', async () => {
  const srv = createStaticServer();
  await new Promise((res) => srv.listen(0, '127.0.0.1', res));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const rHome = await fetch(`${base}/`);
    assert.equal(rHome.status, 200);
    assert.match(await rHome.text(), /AgentMesh Civic/);

    const rMan = await fetch(`${base}/agent-manifest.json`);
    assert.equal(rMan.status, 200);
    assert.equal(rMan.headers.get('access-control-allow-origin'), '*');
    const mJson = await rMan.json();
    assert.equal(mJson.frontAgent, 'civic-triage-router');

    const rWk = await fetch(`${base}/.well-known/agent.json`);
    assert.equal(rWk.status, 200);
    assert.equal((await rWk.json()).nandaDid, manifest.site.nandaIndex.did);
  } finally {
    await new Promise((res) => srv.close(res));
  }
});
