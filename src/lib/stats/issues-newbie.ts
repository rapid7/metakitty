import type { HistoricalIssue } from "./types";

export interface NewbieIssue {
  number: number;
  title: string;
  reporter: string;
  url: string;
  project: string;
  createdAt: string;
  labels: string[];
}

/** Open issues labeled "newbie-friendly" across all repos — metakitty's `issues_newbie.json`. Derived from the already-fetched history, no extra fetch needed. */
export function getNewbieFriendlyIssues(issues: HistoricalIssue[], limit = 10): NewbieIssue[] {
  return issues
    .filter((issue) => !issue.pullRequest && issue.state === "open" && issue.labels.includes("newbie-friendly"))
    .slice(0, limit)
    .map((issue) => ({ number: issue.number, title: issue.title, reporter: issue.reporter, url: issue.url, project: issue.project, createdAt: issue.createdAt, labels: issue.labels }));
}

export interface LegacyNewbieIssue {
  title: string;
  html_url: string;
  labels: Array<{ name: string }>;
  user: { login: string; html_url: string };
}

/** Serializes to the pre-rewrite `html_url`/nested `user` shape that metasploit-website's templates (the published `issues_newbie.json` feed's only known consumer) expect. */
export function toLegacyNewbieIssue(issue: NewbieIssue): LegacyNewbieIssue {
  return {
    title: issue.title,
    html_url: issue.url,
    labels: issue.labels.map((name) => ({ name })),
    user: { login: issue.reporter, html_url: `https://github.com/${issue.reporter}` },
  };
}
