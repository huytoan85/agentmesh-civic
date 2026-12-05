# AgentMesh Civic — Open Agentic Web Community Triage

Built for the **Open Agentic Web Challenge** (`$10,000` Cash Pool).
Runs 100% client-side in standard web browsers from a static GitHub Pages origin with zero required cloud backend.

- `docs/agent-manifest.json` & `docs/.well-known/agent.json`: Public machine-readable Open Agentic Web network manifest + NANDA DID attestation.
- `docs/runtime.mjs`: In-browser multi-agent runtime enforcing **Mozilla Otari** pre-debit token budget guardrails.
- `docs/index.html`: Live interactive mesh dashboard.

## Local Test & Preview

```bash
node --test tests/agentmesh.test.mjs
node scripts/local-preview.mjs
```
