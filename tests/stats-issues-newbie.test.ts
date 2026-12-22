import { describe, expect, it } from "vitest";
import { getNewbieFriendlyIssues, toLegacyNewbieIssue } from "../src/lib/stats/issues-newbie";
import { historicalIssue } from "./helpers";

describe("getNewbieFriendlyIssues", () => {
  it("includes only open, non-PR issues labeled newbie-friendly", () => {
    const items = getNewbieFriendlyIssues([
      historicalIssue({ number: 1, labels: ["newbie-friendly"], state: "open", pullRequest: false }),
      historicalIssue({ number: 2, labels: ["newbie-friendly"], state: "closed", pullRequest: false }),
      historicalIssue({ number: 3, labels: ["newbie-friendly"], state: "open", pullRequest: true }),
      historicalIssue({ number: 4, labels: ["bug"], state: "open", pullRequest: false }),
    ]);
    expect(items.map((item) => item.number)).toEqual([1]);
  });

  it("respects the limit", () => {
    const issues = Array.from({ length: 15 }, (_, index) => historicalIssue({ number: index, labels: ["newbie-friendly"], state: "open", pullRequest: false }));
    expect(getNewbieFriendlyIssues(issues, 10)).toHaveLength(10);
  });

  it("carries the issue's labels through", () => {
    const items = getNewbieFriendlyIssues([historicalIssue({ number: 1, labels: ["newbie-friendly", "docs"], state: "open", pullRequest: false })]);
    expect(items[0].labels).toEqual(["newbie-friendly", "docs"]);
  });
});

describe("toLegacyNewbieIssue", () => {
  it("nests reporter into a user object and turns labels into {name} objects, matching the shape metasploit-website expects", () => {
    expect(
      toLegacyNewbieIssue({ number: 1, title: "Add a thing", reporter: "alice", url: "https://github.com/rapid7/metasploit-framework/issues/1", project: "metasploit-framework", createdAt: "2026-10-14T12:00:00Z", labels: ["newbie-friendly"] })
    ).toEqual({
      title: "Add a thing",
      html_url: "https://github.com/rapid7/metasploit-framework/issues/1",
      labels: [{ name: "newbie-friendly" }],
      user: { login: "alice", html_url: "https://github.com/alice" },
    });
  });
});
