import { extractBestCvssMetric, type CvssMetric } from "./nvd-metrics";
import { extractCwes } from "./nvd-weaknesses";

/** https://github.com/fkie-cad/nvd-json-data-feeds — a static, unauthenticated GitHub-hosted mirror of NVD records. */
function buildFkieUrl(cveId: string): string | null {
  const match = /^CVE-(\d{4})-(\d+)$/i.exec(cveId);
  if (!match) return null;
  const [, year, num] = match;
  const bucket = num.length > 2 ? `${num.slice(0, -2)}xx` : "0xx";
  return `https://raw.githubusercontent.com/fkie-cad/nvd-json-data-feeds/main/CVE-${year}/CVE-${year}-${bucket}/CVE-${year}-${num}.json`;
}

export interface FkieNvdCve {
  metric: CvssMetric | null;
  publishedDate: string | null;
}

export async function fetchFkieNvdCve(cveId: string): Promise<FkieNvdCve | null> {
  const url = buildFkieUrl(cveId);
  if (!url) return null;

  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`fkie-cad NVD mirror error: ${response.status} ${response.statusText}`);

  const data = (await response.json()) as { metrics?: unknown; published?: string };
  return { metric: extractBestCvssMetric(data.metrics), publishedDate: typeof data.published === "string" ? data.published : null };
}

/** Looks up a CVE's NVD-classified CWE id(s) via the same mirror {@link fetchFkieNvdCve} uses. Returns [] (not null) on a 404 — "no CWE found" and "no record found" are the same outcome for a histogram. */
export async function fetchFkieNvdWeaknesses(cveId: string): Promise<string[]> {
  const url = buildFkieUrl(cveId);
  if (!url) return [];

  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`fkie-cad NVD mirror error: ${response.status} ${response.statusText}`);

  const data = (await response.json()) as { weaknesses?: unknown };
  return extractCwes(data.weaknesses);
}
