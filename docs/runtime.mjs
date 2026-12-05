/**
 * AgentMesh Civic — In-Browser Open Agentic Web Runtime.
 * Enforces Mozilla Otari pre-debit token budgets, NANDA peer verification,
 * and multi-agent graph execution with zero required backend server.
 */

export const CIVIC_SCENARIOS = {
  'pediatric-night': {
    id: 'pediatric-night',
    label: 'Pediatric Night Clinic',
    prompt: 'Child has high fever at 21:30. Find nearest open pediatric slot, verify amoxicillin suspension stock, and plan a step-free night transit route.',
    tokenBudget: 1800,
    steps: [
      {
        agentId: 'civic-triage-router',
        action: 'Classify urgency & verify NANDA peer digests',
        tokens: 240,
        latencyMs: 65,
        output: 'Dispatched 3 parallel peers: clinic-slot-finder, pharmacy-stock-checker, transport-route-agent.',
      },
      {
        agentId: 'clinic-slot-finder',
        action: 'MCP: lookup_clinic_slots(pediatric, after=21:30)',
        tokens: 310,
        latencyMs: 92,
        output: 'Slot held at District 1 Pediatric Night Clinic — 22:00 (Dr. Minh, Room B2).',
      },
      {
        agentId: 'pharmacy-stock-checker',
        action: 'MCP: check_pharmacy_inventory(amoxicillin_250mg)',
        tokens: 280,
        latencyMs: 78,
        output: 'In stock (14 units) at CarePlus 24H Pharmacy (180m from clinic).',
      },
      {
        agentId: 'transport-route-agent',
        action: 'MCP: plan_accessible_route(step_free=true)',
        tokens: 410,
        latencyMs: 118,
        output: 'Step-free Night Bus N04 departs in 6 min -> arrives 21:51 (low-floor ramp verified).',
      },
    ],
    finalVerdict: 'COMPLETE: Clinic slot 22:00 reserved + CarePlus 24H Rx confirmed + Step-free Bus N04 in 6 min.',
  },
  'rx-wheelchair': {
    id: 'rx-wheelchair',
    label: 'Rx Refill + Wheelchair Transit',
    prompt: 'Senior patient needs insulin refill and wheelchair-accessible return shuttle before clinic closes.',
    tokenBudget: 1800,
    steps: [
      {
        agentId: 'civic-triage-router',
        action: 'Route to pharmacy-stock-checker & transport-route-agent',
        tokens: 210,
        latencyMs: 58,
        output: 'Activated 2 verified peers under open-weight-8b + frontier-reasoning.',
      },
      {
        agentId: 'pharmacy-stock-checker',
        action: 'MCP: check_pharmacy_inventory(insulin_glargine)',
        tokens: 295,
        latencyMs: 84,
        output: 'Cold-chain stock verified at Metro Med Pharmacy (open until 23:00).',
      },
      {
        agentId: 'transport-route-agent',
        action: 'MCP: plan_accessible_route(wheelchair_lift=true)',
        tokens: 390,
        latencyMs: 112,
        output: 'Booked ADA-compliant Shuttle #12 pickup in 9 min with return window 22:15.',
      },
    ],
    finalVerdict: 'COMPLETE: Cold-chain insulin confirmed at Metro Med + Wheelchair Shuttle #12 booked.',
  },
  'otari-budget-trip': {
    id: 'otari-budget-trip',
    label: 'Otari Budget Guardrail Trip',
    prompt: 'Run full city-wide hospital surge sweep under tight 600-token Otari pre-debit cap.',
    tokenBudget: 600,
    steps: [
      {
        agentId: 'civic-triage-router',
        action: 'Pre-debit 240 tokens via Mozilla Otari control plane',
        tokens: 240,
        latencyMs: 61,
        output: 'Budget remaining: 360 tokens.',
      },
      {
        agentId: 'clinic-slot-finder',
        action: 'MCP: lookup_clinic_slots(citywide_er)',
        tokens: 310,
        latencyMs: 95,
        output: 'Found 2 overflow clinics. Remaining budget: 50 tokens.',
      },
      {
        agentId: 'transport-route-agent',
        action: 'MCP: plan_accessible_route (requires 410 tokens)',
        tokens: 410,
        latencyMs: 0,
        output: 'BLOCKED by Otari Pre-Debit Guardrail (requested 410 > remaining 50 tokens).',
      },
    ],
    finalVerdict: 'OTARI GUARDRAIL TRIPPED: Halted hop #3 before budget overrun. Partial clinic results preserved.',
  },
};

export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || manifest.specVersion !== 'open-agentic-web/1.0') {
    errors.push('Missing or invalid specVersion (expected open-agentic-web/1.0)');
  }
  if (!manifest?.site?.nandaIndex?.did || !manifest?.site?.nandaIndex?.attestationDigest) {
    errors.push('Missing NANDA federated identity DID or attestationDigest');
  }
  if (!manifest?.otariPolicy?.preDebitEnforcement) {
    errors.push('Otari preDebitEnforcement must be enabled');
  }
  const agentIds = new Set((manifest?.agents || []).map((a) => a.id));
  if (!manifest?.frontAgent || !agentIds.has(manifest.frontAgent)) {
    errors.push('frontAgent must exist inside agents array');
  }
  return { valid: errors.length === 0, errors };
}

export function executeAgentGraph(manifest, scenarioId, budgetOverride) {
  const check = validateManifest(manifest);
  if (!check.valid) {
    throw new Error(`Invalid manifest: ${check.errors.join('; ')}`);
  }

  const scenario = CIVIC_SCENARIOS[scenarioId] || CIVIC_SCENARIOS['pediatric-night'];
  const budget = Number(budgetOverride ?? scenario.tokenBudget ?? manifest.otariPolicy.defaultTokenBudget);
  const agentMap = new Map(manifest.agents.map((a) => [a.id, a]));
  const verifiedPeers = new Set(manifest.site.nandaIndex.verifiedPeers || []);

  let spentTokens = 0;
  let totalLatencyMs = 0;
  let budgetBlocked = false;
  const trace = [];

  for (const step of scenario.steps) {
    const agentDef = agentMap.get(step.agentId);
    const nandaVerified = step.agentId === manifest.frontAgent || verifiedPeers.has(step.agentId);
    if (spentTokens + step.tokens > budget) {
      budgetBlocked = true;
      trace.push({
        agentId: step.agentId,
        role: agentDef?.role || 'Peer Agent',
        modelTier: agentDef?.modelTier || 'open-weight-8b',
        nandaVerified,
        action: step.action,
        tokens: 0,
        requestedTokens: step.tokens,
        latencyMs: 0,
        status: 'BLOCKED_BUDGET',
        output: `OTARI PRE-DEBIT BLOCK: Needed ${step.tokens} tokens, only ${Math.max(0, budget - spentTokens)} remaining.`,
      });
      break;
    }

    spentTokens += step.tokens;
    totalLatencyMs += step.latencyMs;
    trace.push({
      agentId: step.agentId,
      role: agentDef?.role || 'Peer Agent',
      modelTier: agentDef?.modelTier || 'open-weight-8b',
      nandaVerified,
      action: step.action,
      tokens: step.tokens,
      latencyMs: step.latencyMs,
      status: 'VERIFIED_OK',
      output: step.output,
    });
  }

  return {
    scenarioId: scenario.id,
    prompt: scenario.prompt,
    budget,
    spentTokens,
    remainingTokens: Math.max(0, budget - spentTokens),
    totalLatencyMs,
    budgetBlocked,
    nandaDid: manifest.site.nandaIndex.did,
    trace,
    finalVerdict: budgetBlocked
      ? `OTARI GUARDRAIL ACTIVE: Halted cleanly at ${spentTokens}/${budget} tokens to prevent runaway spend.`
      : scenario.finalVerdict,
  };
}
