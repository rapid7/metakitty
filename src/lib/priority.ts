import type { Label, PriorityTier, VulnerabilityRef } from "./types";
import { moduleId } from "./pull-requests";

// Single source of truth for tier order — every other file that needs all tiers (badge tooltips,
// stat cards, URL filter validation) derives from this instead of re-declaring its own array.
export const PRIORITY_TIER_ORDER: PriorityTier[] = ["expedited", "fast-track", "standard", "best-effort"];

export const priorityTierLabels: Record<PriorityTier, string> = {
  expedited: "Expedited",
  "fast-track": "Fast-track",
  standard: "Standard",
  "best-effort": "Best-effort",
};

// Content decision (do not "fix" this to a number): a stated slow SLA discourages new
// contributors from picking up low-priority modules — several of the project's strongest
// contributors started on exactly this kind of module. "No committed date" is intentional
// copy, not a placeholder.
export const priorityTierSla: Record<PriorityTier, string> = {
  // Deliberately the same target as fast-track: expedited PRs aren't under a tighter deadline,
  // they're flagged by a different kind of evidence (active exploitation, not blast radius).
  expedited: "Target: ~2 weeks",
  "fast-track": "Target: ~2 weeks",
  standard: "Target: ~4–6 weeks",
  "best-effort": "No committed date — reviewed as capacity allows",
};

export const priorityTierDescriptions: Record<PriorityTier, string> = {
  expedited:
    "An ETR label, or a CVE added to CISA's Known Exploited Vulnerabilities (KEV) catalog within the last 3 years — actively exploited in the wild.",
  "fast-track": "Linux local privilege escalation, evasion-engine work, or core-library improvements.",
  standard: "General new modules, protocol work, and most exploits.",
  "best-effort": "Low-priority/niche targets (e.g. WordPress-plugin modules, legacy platforms), or a PR whose only CVE evidence is more than 3 years old.",
};

export const PRIORITY_RANK: Record<PriorityTier, number> = Object.fromEntries(
  PRIORITY_TIER_ORDER.map((tier, index) => [tier, index])
) as Record<PriorityTier, number>;

// First-pass heuristics, expected to need tuning against real module-path conventions as they're
// observed in practice — kept as named, exported lists so a follow-up pass can edit them directly.
export const LOW_PRIORITY_MODULE_KEYWORDS = ["wordpress", "wp_"];
export const LEGACY_PLATFORM_KEYWORDS = ["solaris", "irix", "hpux", "netware"];
// Genuinely foundational framework code that many modules depend on — session handling, exploit
// mixins, the option/datastore framework, payload generation, and Rex's protocol/exploitation
// libraries — not literally all of lib/msf, which also holds peripheral surfaces (console/web UI,
// the RPC API, MCP integration) that don't carry the same "break everything downstream" risk.
const CORE_LIBRARY_PATH = /^(?:spec\/)?lib\/(?:msf\/(?:core|base)|rex)\//i;
const CORE_LIBRARY_EXCLUDED_PATH = /^(?:spec\/)?lib\/(?:msf\/core\/(?:rpc|mcp)|rex\/ui)\//i;
const EVASION_LIBRARY_PATH = /^(?:spec\/)?lib\/msf\/core\/evasion\//i;

// Shared "this is dated enough to carry less weight" window, applied to two different dates:
// a CVE's disclosure date (publishedDate, see hasOnlyStaleCveEvidence) and the date CISA added a
// CVE to the KEV catalog (kevDateAdded, see isStaleKevListing). An unknown date is never treated
// as old in either case — missing data shouldn't demote evidence we can't actually evaluate.
const STALE_EVIDENCE_THRESHOLD_MS = 3 * 365 * 86_400_000;

// Rapid7's own "Emerging Threat Response" triage label, applied by maintainers to PRs tied to an
// actively/newsworthy-exploited vulnerability — an explicit signal, not a heuristic guess, so it's
// checked first and wins over every other signal.
const ETR_LABEL = "etr";

// KEV membership alone isn't "this just became dangerous" — a CVE can sit in the catalog for
// years after being added. Only let it force `expedited` while the *listing itself* is recent;
// an old KEV entry on an old CVE instead falls through to hasOnlyStaleCveEvidence below.
function isStaleKevListing(ref: VulnerabilityRef, now: number): boolean {
  return ref.kevDateAdded !== null && now - Date.parse(ref.kevDateAdded) > STALE_EVIDENCE_THRESHOLD_MS;
}

/**
 * Classifies the PR's published priority tier from its GitHub labels, module paths, description
 * text, and CVE/KEV enrichment. Evidence is checked in rank order — expedited, then fast-track,
 * then best-effort — and the first match wins (e.g. a WordPress module that's also KEV-listed is
 * expedited, not best-effort), mirroring classifyTestingEnvironment's evidence-first shape in
 * testing-environment.ts.
 */
export function classifyPriority(
  filePaths: string[] | null,
  _description: string | null | undefined,
  vulnRefs: VulnerabilityRef[],
  labels: Label[] = [],
  now: number = Date.now()
): { priority: PriorityTier; priorityReason: string } {
  const paths = filePaths ?? [];
  const moduleIds = paths.map(moduleId).filter((id): id is string => id !== null);

  if (labels.some((label) => label.name.toLowerCase() === ETR_LABEL)) {
    return { priority: "expedited", priorityReason: "Labeled ETR (Rapid7's Emerging Threat Response triage)." };
  }
  if (vulnRefs.some((ref) => ref.knownExploited === true && !isStaleKevListing(ref, now))) {
    return { priority: "expedited", priorityReason: "References a CVE listed in CISA's Known Exploited Vulnerabilities (KEV) catalog." };
  }
  if (moduleIds.some((id) => /^exploits\/linux\/local\//.test(id))) {
    return { priority: "fast-track", priorityReason: "Adds or changes a Linux local privilege escalation module." };
  }
  if (moduleIds.some((id) => id.startsWith("evasion/")) || paths.some((path) => EVASION_LIBRARY_PATH.test(path))) {
    return { priority: "fast-track", priorityReason: "Touches evasion-engine modules or library code." };
  }
  if (moduleIds.length === 0 && paths.some((path) => CORE_LIBRARY_PATH.test(path) && !CORE_LIBRARY_EXCLUDED_PATH.test(path))) {
    return { priority: "fast-track", priorityReason: "Improves core framework library code (session handling, exploit mixins, option/payload framework, or Rex's protocol libraries)." };
  }

  if (moduleIds.some((id) => LOW_PRIORITY_MODULE_KEYWORDS.some((keyword) => id.toLowerCase().includes(keyword)))) {
    return { priority: "best-effort", priorityReason: "Targets a low-priority/niche module (e.g. a WordPress plugin)." };
  }
  if (paths.some((path) => LEGACY_PLATFORM_KEYWORDS.some((keyword) => path.toLowerCase().includes(keyword)))) {
    return { priority: "best-effort", priorityReason: "Targets a legacy/end-of-life platform." };
  }

  const hasOnlyStaleCveEvidence =
    vulnRefs.length > 0 &&
    vulnRefs.every((ref) => ref.publishedDate !== null && now - Date.parse(ref.publishedDate) > STALE_EVIDENCE_THRESHOLD_MS);
  if (hasOnlyStaleCveEvidence) {
    return {
      priority: "best-effort",
      priorityReason:
        "Only references CVE(s) disclosed more than 3 years ago, with no stronger evidence (ETR, a recently-added KEV listing, LPE, evasion, or core-library).",
    };
  }

  return {
    priority: "standard",
    priorityReason: "No expedited, fast-track, or best-effort signals found (ETR label, KEV status, Linux LPE, evasion, core-library, or niche-target evidence).",
  };
}
