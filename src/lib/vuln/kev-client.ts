import { readJsonFile, writeJsonFile } from "./json-store";

const KEV_URL = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
const KEV_TTL_MS = 6 * 60 * 60 * 1000;

interface KevCacheFile {
  fetchedAt: string;
  /** CVE id -> the date CISA added it to the catalog (not the CVE's disclosure date). */
  entries: Record<string, string>;
}

/**
 * Loads the CISA Known Exploited Vulnerabilities catalog (CVE id -> dateAdded, no auth required),
 * refreshing from the gitignored on-disk cache if stale. Returns null (not an empty map) when
 * the feed has never been successfully fetched, so callers can distinguish "not known exploited"
 * from "we don't know."
 */
export async function loadKevSet(cachePath: string): Promise<Map<string, string> | null> {
  const cached = readJsonFile<KevCacheFile>(cachePath);
  const isFresh = cached?.entries && Date.now() - Date.parse(cached.fetchedAt) < KEV_TTL_MS;
  if (isFresh) return new Map(Object.entries(cached.entries));

  try {
    const response = await fetch(KEV_URL, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`CISA KEV feed error: ${response.status} ${response.statusText}`);
    const data = (await response.json()) as { vulnerabilities: Array<{ cveID: string; dateAdded: string }> };
    const entries = Object.fromEntries(data.vulnerabilities.map((entry) => [entry.cveID, entry.dateAdded]));
    writeJsonFile(cachePath, { fetchedAt: new Date().toISOString(), entries } satisfies KevCacheFile);
    return new Map(Object.entries(entries));
  } catch (error) {
    console.warn(`[vuln] Failed to refresh the CISA KEV feed: ${error instanceof Error ? error.message : String(error)}`);
    return cached?.entries ? new Map(Object.entries(cached.entries)) : null;
  }
}
