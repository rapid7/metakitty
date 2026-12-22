import { describe, expect, it } from "vitest";
import { getRecentlyMergedPrs, toLegacyMergedPr } from "../src/lib/stats/commits-merged";
import { historicalIssue } from "./helpers";

describe("getRecentlyMergedPrs", () => {
  const now = Date.parse("2026-10-24T12:00:00Z");

  it("includes only PRs closed in the last 30 days, most recent first, capped at the limit", () => {
    const prs = getRecentlyMergedPrs(
      [
        historicalIssue({ number: 1, pullRequest: true, closedAt: "2026-08-01T00:00:00Z" }), // too old
        historicalIssue({ number: 2, pullRequest: true, closedAt: "2026-10-20T00:00:00Z" }),
        historicalIssue({ number: 3, pullRequest: true, closedAt: "2026-10-23T00:00:00Z" }),
        historicalIssue({ number: 4, pullRequest: false, closedAt: "2026-10-23T00:00:00Z" }), // not a PR
        historicalIssue({ number: 5, pullRequest: true, closedAt: null }), // not closed
      ],
      6,
      now
    );
    expect(prs.map((pr) => pr.number)).toEqual([3, 2]);
  });

  it("respects the limit", () => {
    const issues = Array.from({ length: 10 }, (_, index) =>
      historicalIssue({ number: index, pullRequest: true, closedAt: "2026-10-23T00:00:00Z" })
    );
    expect(getRecentlyMergedPrs(issues, 3, now)).toHaveLength(3);
  });
});

describe("toLegacyMergedPr", () => {
  it("nests author into a user object and turns labels into {name} objects, matching the shape metasploit-website expects", () => {
    expect(
      toLegacyMergedPr({ number: 1, title: "Fix thing", author: "alice", url: "https://github.com/rapid7/metasploit-framework/pull/1", project: "metasploit-framework", labels: ["bug", "module"], closedAt: "2026-10-23T00:00:00Z" })
    ).toEqual({
      title: "Fix thing",
      html_url: "https://github.com/rapid7/metasploit-framework/pull/1",
      labels: [{ name: "bug" }, { name: "module" }],
      user: { login: "alice", html_url: "https://github.com/alice" },
    });
  });
});
