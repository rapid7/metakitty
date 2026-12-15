import { expect, it } from "vitest";
import { classifyPriority as classify } from "../src/lib/priority";
import type { VulnerabilityRef } from "../src/lib/types";

const vulnRef = (overrides: Partial<VulnerabilityRef> = {}): VulnerabilityRef => ({
  id: "CVE-2026-1",
  cveAliases: [],
  cvssScore: null,
  cvssVector: null,
  cvssVersion: null,
  source: null,
  status: "no_score",
  knownExploited: null,
  publishedDate: null,
  kevDateAdded: null,
  ...overrides,
});

const NOW = Date.parse("2026-12-15T00:00:00Z");
const sixYearsAgo = new Date(NOW - 6 * 365 * 86_400_000).toISOString();
const oneYearAgo = new Date(NOW - 365 * 86_400_000).toISOString();

it("expedites PRs labeled ETR regardless of other evidence", () => {
  const result = classify(["modules/auxiliary/scanner/http/wordpress_foo.rb"], null, [], [{ name: "ETR", color: "d73a4a" }]);
  expect(result.priority).toBe("expedited");
  expect(result.priorityReason).toContain("Emerging Threat Response");
});

it("matches the ETR label case-insensitively and ignores unrelated labels", () => {
  expect(classify([], null, [], [{ name: "etr", color: "d73a4a" }]).priority).toBe("expedited");
  expect(classify([], null, [], [{ name: "module", color: "0e8a16" }]).priority).toBe("standard");
});

it("expedites PRs referencing a KEV-listed CVE", () => {
  const result = classify(["modules/exploits/windows/http/foo.rb"], null, [vulnRef({ knownExploited: true })]);
  expect(result.priority).toBe("expedited");
  expect(result.priorityReason).toContain("Known Exploited");
});

it("does not fast-track an unresolved or not-listed KEV lookup", () => {
  expect(classify(["modules/exploits/windows/http/foo.rb"], null, [vulnRef({ knownExploited: null })]).priority).toBe("standard");
  expect(classify(["modules/exploits/windows/http/foo.rb"], null, [vulnRef({ knownExploited: false })]).priority).toBe("standard");
});

it("fast-tracks Linux local privilege escalation modules", () => {
  const result = classify(["modules/exploits/linux/local/example_lpe.rb"], null, []);
  expect(result.priority).toBe("fast-track");
  expect(result.priorityReason).toContain("privilege escalation");
});

it("fast-tracks evasion-engine modules and library code", () => {
  expect(classify(["modules/evasion/windows/foo.rb"], null, []).priority).toBe("fast-track");
  expect(classify(["lib/msf/core/evasion/windows/foo.rb"], null, []).priority).toBe("fast-track");
});

it("fast-tracks core-library improvements with no module changes", () => {
  const result = classify(["lib/msf/core/opt.rb"], null, []);
  expect(result.priority).toBe("fast-track");
  expect(result.priorityReason).toContain("core framework library");
  expect(classify(["lib/rex/socket.rb"], null, []).priority).toBe("fast-track");
  expect(classify(["lib/msf/base/sessions/meterpreter.rb"], null, []).priority).toBe("fast-track");
});

it("does not fast-track peripheral surfaces that happen to live under lib/msf or lib/rex", () => {
  expect(classify(["lib/msf/ui/console/driver.rb"], null, []).priority).toBe("standard");
  expect(classify(["lib/msf/core/rpc/v10/rpc_module.rb"], null, []).priority).toBe("standard");
  expect(classify(["lib/msf/core/mcp/server.rb"], null, []).priority).toBe("standard");
  expect(classify(["lib/rex/ui/text/input/readline.rb"], null, []).priority).toBe("standard");
});

it("still fast-tracks a PR mixing a peripheral path with a genuinely foundational one", () => {
  expect(classify(["lib/msf/core/rpc/v10/rpc_module.rb", "lib/msf/core/exploit.rb"], null, []).priority).toBe("fast-track");
});

it("defaults general module/protocol work to standard", () => {
  const result = classify(["modules/exploits/windows/http/foo.rb"], null, []);
  expect(result.priority).toBe("standard");
});

it("treats absent evidence as standard, not expedited or best-effort", () => {
  expect(classify(null, null, []).priority).toBe("standard");
});

it("marks low-priority/niche WordPress-plugin modules as best-effort", () => {
  const result = classify(["modules/auxiliary/scanner/http/wordpress_xmlrpc_bruteforce.rb"], null, []);
  expect(result.priority).toBe("best-effort");
  expect(result.priorityReason).toContain("niche");
});

it("marks legacy/end-of-life platform targets as best-effort", () => {
  expect(classify(["modules/exploits/solaris/samba/trans2open.rb"], null, []).priority).toBe("best-effort");
});

it("lets expedited evidence win over a simultaneous best-effort match", () => {
  const result = classify(
    ["modules/auxiliary/scanner/http/wordpress_xmlrpc_bruteforce.rb"],
    null,
    [vulnRef({ knownExploited: true })]
  );
  expect(result.priority).toBe("expedited");
});

it("marks a PR best-effort when its only CVE evidence is more than 3 years old", () => {
  const result = classify(["modules/exploits/windows/http/foo.rb"], null, [vulnRef({ publishedDate: sixYearsAgo })], [], NOW);
  expect(result.priority).toBe("best-effort");
  expect(result.priorityReason).toContain("3 years");
});

it("does not demote a PR whose CVE is within the last 3 years", () => {
  const result = classify(["modules/exploits/windows/http/foo.rb"], null, [vulnRef({ publishedDate: oneYearAgo })], [], NOW);
  expect(result.priority).toBe("standard");
});

it("does not demote for age when any referenced CVE is recent", () => {
  const result = classify(
    ["modules/exploits/windows/http/foo.rb"],
    null,
    [vulnRef({ publishedDate: sixYearsAgo }), vulnRef({ id: "CVE-2026-2", publishedDate: oneYearAgo })],
    [],
    NOW
  );
  expect(result.priority).toBe("standard");
});

it("does not demote for age when any referenced CVE has an unknown publish date", () => {
  const result = classify(
    ["modules/exploits/windows/http/foo.rb"],
    null,
    [vulnRef({ publishedDate: sixYearsAgo }), vulnRef({ id: "CVE-2026-2", publishedDate: null })],
    [],
    NOW
  );
  expect(result.priority).toBe("standard");
});

it("lets KEV-driven expedited status win over an old CVE", () => {
  const result = classify(
    ["modules/exploits/windows/http/foo.rb"],
    null,
    [vulnRef({ publishedDate: sixYearsAgo, knownExploited: true })],
    [],
    NOW
  );
  expect(result.priority).toBe("expedited");
});

it("lets a Linux LPE module stay fast-track despite an old CVE", () => {
  const result = classify(["modules/exploits/linux/local/example_lpe.rb"], null, [vulnRef({ publishedDate: sixYearsAgo })], [], NOW);
  expect(result.priority).toBe("fast-track");
});

it("does not expedite a KEV listing added to the catalog more than 3 years ago", () => {
  const result = classify(
    ["modules/exploits/windows/http/foo.rb"],
    null,
    [vulnRef({ knownExploited: true, kevDateAdded: sixYearsAgo })],
    [],
    NOW
  );
  expect(result.priority).not.toBe("expedited");
});

it("falls through a stale KEV listing to best-effort when the CVE itself is also old", () => {
  const result = classify(
    ["modules/exploits/windows/smb/ms17_010_eternalblue.rb"],
    null,
    [vulnRef({ knownExploited: true, kevDateAdded: sixYearsAgo, publishedDate: sixYearsAgo })],
    [],
    NOW
  );
  expect(result.priority).toBe("best-effort");
});

it("falls through a stale KEV listing to standard when the CVE disclosure date is unknown or recent", () => {
  expect(
    classify(["modules/exploits/windows/http/foo.rb"], null, [vulnRef({ knownExploited: true, kevDateAdded: sixYearsAgo })], [], NOW).priority
  ).toBe("standard");
  expect(
    classify(
      ["modules/exploits/windows/http/foo.rb"],
      null,
      [vulnRef({ knownExploited: true, kevDateAdded: sixYearsAgo, publishedDate: oneYearAgo })],
      [],
      NOW
    ).priority
  ).toBe("standard");
});

it("expedites when any referenced KEV listing is still recent, even if another is stale", () => {
  const result = classify(
    ["modules/exploits/windows/http/foo.rb"],
    null,
    [vulnRef({ knownExploited: true, kevDateAdded: sixYearsAgo }), vulnRef({ id: "CVE-2026-2", knownExploited: true, kevDateAdded: oneYearAgo })],
    [],
    NOW
  );
  expect(result.priority).toBe("expedited");
});

it("treats an unknown KEV dateAdded as not stale", () => {
  const result = classify(["modules/exploits/windows/http/foo.rb"], null, [vulnRef({ knownExploited: true, kevDateAdded: null })], [], NOW);
  expect(result.priority).toBe("expedited");
});
