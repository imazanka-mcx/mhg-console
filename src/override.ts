import { ConflictError, conflicts, findBrand } from '@mcx/inn-code';
import type {
  Candidate,
  DeriveResult,
  EngineDeps,
  IssueRequest,
  IssueResult,
  MarketClaim,
  PropertyRecord,
  TraceStep,
} from '@mcx/inn-code';

/**
 * Inn code override — the "logged override" of docs/01 §1.2.
 *
 * The engine's own escape hatch is a MARKET override (M4c): it replaces the
 * three market letters and still appends the flag. Some codes cannot be built
 * that way — a demo property flown as XDEMO has no "MO" flag — so this path
 * takes the whole five-character code from the operator instead.
 *
 * It is not a way round the standard. Everything the formula does not decide
 * still applies: the G4 shape, the G7 screen, B1 (the property still flies a
 * real flag, so brand-wide rates and groups find it), G3 (never reused, in any
 * status) and M7 (the first three letters claim a market, and a market code is
 * never reassigned). Only the derivation itself is skipped, and the claim
 * goes through the same atomic `registry.claim` as every other issuance (G8).
 */

export interface CodeOverride {
  /** The five characters the operator wants, as typed. */
  code: string;
  /** Why the formula's code is not used. Required; it goes in the audit log. */
  reason: string;
}

/** Uppercase, letters and digits only — the same folding the engine applies to a flag. */
export function normalizeOverride(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** The checks that need no registry: G4 shape and the G7 screen. */
export function checkOverrideShape(
  config: EngineDeps['config'],
  code: string,
): { ok: true } | { ok: false; rule: string; message: string } {
  const total = config.marketLength + config.flagLength;
  if (!config.pattern.test(code)) {
    return {
      ok: false,
      rule: 'G4',
      message: `${code || '(empty)'} fails G4. An inn code is ${total} characters: ${config.marketLength} letters, then ${config.flagLength} letters or digits 2–9.`,
    };
  }
  const market = code.slice(0, config.marketLength);
  if (config.reservedMarkets.includes(market)) {
    return { ok: false, rule: 'G7', message: `${market} is a reserved market code.` };
  }
  const bad = config.blockedSubstrings.find((s) => code.includes(s));
  if (bad) {
    return { ok: false, rule: 'G7', message: `${code} fails the G7 blocked-string screen.` };
  }
  return { ok: true };
}

/**
 * Propose an overridden code. Reads the registry, writes nothing — the same
 * contract as `deriveCode`, and it answers in the same shape so the form and
 * the trace render either one.
 */
export async function deriveOverride(
  deps: EngineDeps,
  req: IssueRequest,
  override: CodeOverride,
): Promise<DeriveResult> {
  const { config, registry } = deps;
  const trace: TraceStep[] = [];
  const code = normalizeOverride(override.code);

  const brand = findBrand(config, req.brandCode);
  if (!brand) {
    return {
      ok: false,
      trace,
      failure: {
        code: 'unknown_flag',
        rule: 'B1',
        message: `${req.brandCode || '(none)'} is not in the brand table. Add the flag to the table before using it.`,
      },
    };
  }

  if (!override.reason.trim()) {
    return {
      ok: false,
      trace,
      failure: { code: 'malformed', rule: 'override', message: 'Give a reason for the override. It goes in the audit log.' },
    };
  }

  const shape = checkOverrideShape(config, code);
  if (!shape.ok) {
    return {
      ok: false,
      trace,
      failure: { code: shape.rule === 'G7' ? 'blocked_string' : 'malformed', rule: shape.rule, message: shape.message },
    };
  }
  trace.push({ rule: 'OVR', detail: `${code} — assigned by Corporate, not derived. Reason: ${override.reason.trim()}` });

  const marketCode = code.slice(0, config.marketLength);
  const submarket = (req.submarket ?? '').trim();
  const existing = await registry.getMarketClaim(marketCode);
  if (existing && conflicts(existing, overrideClaim(req, marketCode, ''))) {
    return {
      ok: false,
      trace,
      failure: {
        code: 'market_conflict',
        rule: 'M7',
        message: `${marketCode} already belongs to ${existing.city}, ${existing.state}${existing.submarket ? ` · ${existing.submarket}` : ''}. Market codes are never reassigned, so pick other first letters.`,
      },
    };
  }
  trace.push({
    rule: 'M7',
    detail: existing
      ? `${marketCode} is already this place's market code.`
      : `${marketCode} is free, and binds to ${req.city.trim()}, ${req.state.toUpperCase()} from now on.`,
  });
  trace.push({
    rule: 'B1',
    detail: `Flies ${brand.code} — ${brand.name} (${brand.chainCode}), so brand rates and groups still find it.`,
  });

  if (await registry.hasCode(code)) {
    return {
      ok: false,
      trace,
      failure: {
        code: 'code_taken',
        rule: 'G3',
        message: `${code} has already been issued. Codes are never reused, in any status.`,
      },
    };
  }
  trace.push({ rule: 'G3', detail: 'Checked against the registry — active, pipeline, and retired.' });

  const candidate: Candidate = {
    code,
    marketCode,
    flagCode: brand.code,
    submarket,
    source: 'override',
    trace,
  };
  return { ok: true, candidate };
}

function overrideClaim(req: IssueRequest, marketCode: string, claimedAt: string): MarketClaim {
  return {
    marketCode,
    city: req.city.trim(),
    state: req.state.toUpperCase(),
    submarket: (req.submarket ?? '').trim(),
    source: 'override',
    claimedAt,
  };
}

function newId(deps: EngineDeps): string {
  if (deps.newId) return deps.newId();
  return globalThis.crypto.randomUUID();
}

/**
 * Claim an overridden code. Re-checks everything rather than trusting the
 * proposal, then takes the same atomic claim as `issueCode`. Unlike the
 * formula there is nothing to fall through to on a lost race — the operator
 * asked for exactly this code — so a conflict is a clean refusal, not a retry.
 */
export async function issueOverride(
  deps: EngineDeps,
  req: IssueRequest,
  override: CodeOverride,
): Promise<IssueResult> {
  const derived = await deriveOverride(deps, req, override);
  if (!derived.ok) return { ok: false, failure: derived.failure, trace: derived.trace };
  const { candidate } = derived;
  const brand = findBrand(deps.config, candidate.flagCode)!;
  const effectiveDate = req.effectiveDate ?? (deps.now?.() ?? new Date()).toISOString().slice(0, 10);

  const record: PropertyRecord = {
    propertyId: req.propertyId ?? newId(deps),
    code: candidate.code,
    name: req.name.trim() || `${brand.name} ${req.city.trim()}`,
    brandCode: candidate.flagCode,
    brandName: brand.name,
    chainCode: brand.chainCode,
    marketCode: candidate.marketCode,
    city: req.city.trim(),
    state: req.state.toUpperCase(),
    submarket: candidate.submarket,
    franchisorCode: normalizeOverride(req.franchisorCode ?? '').slice(0, 12),
    status: req.status ?? 'active',
    predecessorCode: '',
    effectiveDate,
    propCode: candidate.code,
  };

  try {
    await deps.registry.claim(record, overrideClaim(req, candidate.marketCode, effectiveDate));
  } catch (err) {
    if (!(err instanceof ConflictError)) throw err;
    return {
      ok: false,
      trace: candidate.trace,
      failure: {
        code: err.kind === 'market' ? 'market_conflict' : 'code_taken',
        rule: err.kind === 'market' ? 'M7' : 'G3',
        message: `${err.message} Nothing was claimed.`,
      },
    };
  }
  return { ok: true, record, trace: candidate.trace };
}
