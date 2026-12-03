import { describe, expect, it } from "vitest";
import { getAgeHistogram, getAssignmentStats, getCreationHistogram, getLabelCounts, getPriorityAverageAges, getPriorityHistogram, getQueueStats } from "../src/lib/queue-stats";
import { pr } from "./helpers";

const now = Date.parse("2026-10-24T12:00:00Z");

describe("getQueueStats", () => {
  it("aggregates authorship, assignment, scope, CI, and review buckets", () => {
    const stats = getQueueStats(
      [
        pr({ number: 1, author: "alice", modules: ["exploits/windows/a"], ciStatus: "passing", reviewDecision: "approved", testingEnv: "windows", priority: "fast-track" }),
        pr({ number: 2, author: "bob-r7", assignees: [{ login: "bob-r7", avatarUrl: null }], ciStatus: "failing", reviewDecision: "changes_requested", testingEnv: "linux", createdAt: "2026-09-24T12:00:00Z", priority: "standard" }),
        pr({ number: 3, author: "carol", testingEnv: "unknown", priority: "best-effort" }),
        pr({ number: 4, author: "dave", testingEnv: "macos", priority: "expedited" }),
      ],
      now
    );
    expect(stats.total).toBe(4);
    expect(stats.authors).toBe(4);
    expect(stats.rapid7).toBe(1);
    expect(stats.community).toBe(3);
    expect(stats.unassigned).toBe(3);
    expect(stats.research).toBe(1);
    expect(stats.engineering).toBe(3);
    expect(stats.testing).toMatchObject({ windows: 1, linux: 1, unknown: 1, macos: 1 });
    expect(stats.ci).toMatchObject({ passing: 1, failing: 1, pending: 0, unknown: 2 });
    expect(stats.review).toMatchObject({ approved: 1, changes_requested: 1, review_required: 0, none: 2 });
    expect(stats.priority).toMatchObject({ expedited: 1, "fast-track": 1, standard: 1, "best-effort": 1 });
    expect(stats.olderThan30Days).toBe(1);
  });

  it("handles an empty queue without invalid percentages or ages", () => {
    const stats = getQueueStats([], now);
    expect(stats.total).toBe(0);
    expect(stats.averageAge).toBe(0);
    expect(stats.oldestAge).toBe(0);
  });

  it("excludes invalid creation dates from age calculations", () => {
    const stats = getQueueStats([pr({ createdAt: "invalid" })], now);
    expect(stats.averageAge).toBe(0);
    expect(stats.oldestAge).toBe(0);
  });
});

describe("getPriorityAverageAges", () => {
  it("averages age in days per tier, excluding invalid creation dates", () => {
    const ages = getPriorityAverageAges(
      [
        pr({ number: 1, priority: "fast-track", createdAt: "2026-10-20T12:00:00Z" }), // 4 days old
        pr({ number: 2, priority: "fast-track", createdAt: "2026-10-10T12:00:00Z" }), // 14 days old
        pr({ number: 3, priority: "standard", createdAt: "2026-09-24T12:00:00Z" }), // 30 days old
        pr({ number: 4, priority: "fast-track", createdAt: "invalid" }),
        pr({ number: 5, priority: "expedited", createdAt: "2026-10-22T12:00:00Z" }), // 2 days old
      ],
      now
    );
    expect(ages.expedited).toBe(2);
    expect(ages["fast-track"]).toBe(9);
    expect(ages.standard).toBe(30);
    expect(ages["best-effort"]).toBeNull();
  });

  it("returns null for every tier on an empty queue", () => {
    expect(getPriorityAverageAges([], now)).toEqual({ expedited: null, "fast-track": null, standard: null, "best-effort": null });
  });
});

describe("getAssignmentStats", () => {
  it("counts assigned PRs once and shared PRs toward each person's workload", () => {
    const alice = { login: "alice", avatarUrl: null };
    const bob = { login: "bob", avatarUrl: null };
    const prs = [pr({ assignees: [alice, bob, alice] }), pr({ number: 2, assignees: [alice] }), pr({ number: 3, assignees: [] })];
    expect(getAssignmentStats(prs)).toEqual({
      assigned: 2,
      unassigned: 1,
      coverage: 67,
      shared: 1,
      people: [{ login: "alice", count: 2 }, { login: "bob", count: 1 }],
    });
  });

  it("handles empty queues", () => {
    expect(getAssignmentStats([])).toEqual({ assigned: 0, unassigned: 0, coverage: 0, shared: 0, people: [] });
  });
});

describe("getCreationHistogram", () => {
  it("uses UTC calendar months and includes gaps", () => {
    expect(
      getCreationHistogram([
        pr({ createdAt: "2025-12-31T23:59:59Z" }),
        pr({ createdAt: "2026-01-01T00:30:00+01:00", author: "bob-r7" }),
        pr({ createdAt: "2026-02-01T00:00:00Z" }),
        pr({ createdAt: "invalid" }),
      ])
    ).toEqual([
      { start: "2025-12-01T00:00:00.000Z", end: "2026-01-01T00:00:00.000Z", count: 2, community: 1, rapid7: 1 },
      { start: "2026-01-01T00:00:00.000Z", end: "2026-02-01T00:00:00.000Z", count: 0, community: 0, rapid7: 0 },
      { start: "2026-02-01T00:00:00.000Z", end: "2026-03-01T00:00:00.000Z", count: 1, community: 1, rapid7: 0 },
    ]);
    expect(getCreationHistogram([])).toEqual([]);
  });
});

describe("getPriorityHistogram", () => {
  it("uses UTC calendar months and buckets by priority tier", () => {
    expect(
      getPriorityHistogram([
        pr({ createdAt: "2025-12-31T23:59:59Z", priority: "fast-track" }),
        pr({ createdAt: "2026-01-01T00:30:00+01:00", priority: "standard" }),
        pr({ createdAt: "2026-02-01T00:00:00Z", priority: "best-effort" }),
        pr({ createdAt: "invalid", priority: "fast-track" }),
        pr({ createdAt: "2025-12-15T00:00:00Z", priority: "expedited" }),
      ])
    ).toEqual([
      {
        start: "2025-12-01T00:00:00.000Z",
        end: "2026-01-01T00:00:00.000Z",
        count: 3,
        byTier: { expedited: 1, "fast-track": 1, standard: 1, "best-effort": 0 },
      },
      {
        start: "2026-01-01T00:00:00.000Z",
        end: "2026-02-01T00:00:00.000Z",
        count: 0,
        byTier: { expedited: 0, "fast-track": 0, standard: 0, "best-effort": 0 },
      },
      {
        start: "2026-02-01T00:00:00.000Z",
        end: "2026-03-01T00:00:00.000Z",
        count: 1,
        byTier: { expedited: 0, "fast-track": 0, standard: 0, "best-effort": 1 },
      },
    ]);
    expect(getPriorityHistogram([])).toEqual([]);
  });
});

describe("getAgeHistogram", () => {
  it("buckets PRs by days since creation, relative to `now`, split by affiliation", () => {
    const bins = getAgeHistogram(
      [
        pr({ number: 1, createdAt: "2026-10-20T12:00:00Z" }), // 4 days old
        pr({ number: 2, createdAt: "2026-10-10T12:00:00Z", author: "bob-r7" }), // 14 days old
        pr({ number: 3, createdAt: "2025-10-24T12:00:00Z" }), // 365 days old, lands in the open-ended last bucket
        pr({ number: 4, createdAt: "invalid" }),
      ],
      now
    );
    expect(bins[0]).toMatchObject({ minDays: 0, maxDays: 7, label: "0–6 days", count: 1, community: 1, rapid7: 0 });
    expect(bins[1]).toMatchObject({ minDays: 7, maxDays: 30, label: "7–29 days", count: 1, community: 0, rapid7: 1 });
    const lastBin = bins[bins.length - 1];
    expect(lastBin).toMatchObject({ minDays: 365, maxDays: null, label: "365+ days", count: 1, community: 1, rapid7: 0 });
    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(3);
  });

  it("clamps negative ages (future createdAt) into the youngest bucket instead of dropping them", () => {
    const bins = getAgeHistogram([pr({ createdAt: "2026-10-25T12:00:00Z" })], now);
    expect(bins[0].count).toBe(1);
  });
});

describe("getLabelCounts", () => {
  it("counts labels across PRs, most frequent first", () => {
    const counts = getLabelCounts([
      pr({ labels: [{ name: "bug", color: "d73a4a" }, { name: "module", color: "0e8a16" }] }),
      pr({ number: 2, labels: [{ name: "module", color: "0e8a16" }] }),
    ]);
    expect(counts).toEqual([
      { name: "module", color: "0e8a16", count: 2 },
      { name: "bug", color: "d73a4a", count: 1 },
    ]);
  });
});
