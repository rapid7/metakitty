import type { RawModuleCommit } from "./module-commits-client";

export interface LandedModuleCommit {
  message: string;
  author: string;
  htmlUrl: string;
  date: string;
}

/** Filters to commits whose message references a landed PR ("Land #"), first 6 — metakitty's `commits_modules.json`. */
export function getLandedModuleCommits(commits: RawModuleCommit[], limit = 6): LandedModuleCommit[] {
  return commits
    .filter((commit) => commit.commit.message.includes("Land #"))
    .slice(0, limit)
    .map((commit) => ({
      message: commit.commit.message,
      author: commit.author?.login ?? commit.commit.author.name,
      htmlUrl: commit.html_url,
      date: commit.commit.author.date,
    }));
}

export interface LegacyLandedModuleCommit {
  message: string;
  html_url: string;
  date: string;
  author: { login: string; html_url: string };
}

/** Serializes to the pre-rewrite `html_url`/nested `author` shape that metasploit-website's templates (the published `commits_modules.json` feed's only known consumer) expect. */
export function toLegacyLandedModuleCommit(commit: LandedModuleCommit): LegacyLandedModuleCommit {
  return {
    message: commit.message,
    html_url: commit.htmlUrl,
    date: commit.date,
    author: { login: commit.author, html_url: `https://github.com/${commit.author}` },
  };
}
