import { extractBestCvssMetric, type CvssMetric } from "./nvd-metrics";

export interface NvdCve {
  metric: CvssMetric | null;
  publishedDate: string | null;
}

/** https://services.nvd.nist.gov — works unauthenticated, but an API key raises the rate limit considerably. */
export async function fetchNvdCve(cveId: string, apiKey?: string): Promise<NvdCve | null> {
  const headers: Record<string, string> = {};
  if (apiKey) headers.apiKey = apiKey;

  const response = await fetch(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(cveId)}`, {
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`NVD API error: ${response.status} ${response.statusText}`);

  const data = (await response.json()) as { vulnerabilities?: Array<{ cve?: { metrics?: unknown; published?: string } }> };
  const cve = data.vulnerabilities?.[0]?.cve;
  if (!cve) return null;
  return { metric: extractBestCvssMetric(cve.metrics), publishedDate: typeof cve.published === "string" ? cve.published : null };
}
