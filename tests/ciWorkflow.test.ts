import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(process.cwd());
const WORKFLOWS_DIR = join(REPO_ROOT, '.github', 'workflows');

function getRepoObjectFormat(): string | null {
  try {
    return execFileSync('git', ['rev-parse', '--show-object-format'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
  } catch {
    return null;
  }
}

function extractJobBlock(yml: string, jobName: string): string {
  const jobsSectionIdx = yml.indexOf('\njobs:');
  expect(jobsSectionIdx, 'Expected top-level jobs: section').toBeGreaterThanOrEqual(0);
  const jobsSection = yml.slice(jobsSectionIdx + 1);
  const jobHeaderRegex = new RegExp(`^  ${jobName}:\\s*$`, 'm');
  const match = jobHeaderRegex.exec(jobsSection);
  expect(match, `Expected job "${jobName}" to exist`).not.toBeNull();
  const start = match!.index;
  const headerEnd = start + match![0].length;
  const rest = jobsSection.slice(headerEnd);
  const nextJobMatch = /\n  [a-zA-Z0-9_-]+:\s*(?:\n|$)/.exec(rest);
  return nextJobMatch ? jobsSection.slice(start, headerEnd + nextJobMatch.index) : jobsSection.slice(start);
}

describe('CI & GitHub Pages workflow guards', () => {
  it('ensures workflows that check out code are compatible with SHA-256 repositories', () => {
    const objectFormat = getRepoObjectFormat();
    expect(existsSync(WORKFLOWS_DIR)).toBe(true);

    const workflowFiles = readdirSync(WORKFLOWS_DIR).filter(
      (f) => f.endsWith('.yml') || f.endsWith('.yaml'),
    );
    expect(workflowFiles.length).toBeGreaterThan(0);

    for (const file of workflowFiles) {
      const content = readFileSync(join(WORKFLOWS_DIR, file), 'utf8');

      if (objectFormat === 'sha256') {
        // actions/checkout@v1..v4 runs plain `git init` (SHA-1) and fails on SHA-256 repos
        expect(
          content,
          `${file} uses actions/checkout@v1-v4 which breaks on SHA-256 repos`,
        ).not.toMatch(/uses:\s*actions\/checkout@v[1-4]\b/);

        const checksOutCode = /checkout|git\s+(clone|fetch|init)/i.test(content);
        if (checksOutCode) {
          expect(
            content,
            `${file} must explicitly handle SHA-256 checkout (--object-format=sha256 or git clone)`,
          ).toMatch(/--object-format=sha256|git\s+clone/);
        }
      }
    }
  });

  it('enforces two-job least-privilege separation and inline PR screenshot previews', () => {
    const pagesYml = readFileSync(join(WORKFLOWS_DIR, 'deploy-pages.yml'), 'utf8');

    expect(pagesYml).toContain('pull_request:');
    expect(pagesYml).toContain('opened');
    expect(pagesYml).toContain('synchronize');
    expect(pagesYml).toContain('reopened');
    expect(pagesYml).toContain('closed');
    expect(existsSync(join(REPO_ROOT, 'scripts', 'capture-pr-preview.mjs'))).toBe(true);

    // Every `git init` invocation in deploy-pages.yml must explicitly enable SHA-256 object format
    const gitInitMatches = pagesYml.match(/git(?:\s+-C\s+\S+)?\s+init[^\n]*/g) ?? [];
    expect(gitInitMatches.length).toBeGreaterThanOrEqual(3);
    for (const cmd of gitInitMatches) {
      expect(cmd).toContain('--object-format=sha256');
    }

    // Job 1: build (executes PR code strictly read-only)
    const buildJob = extractJobBlock(pagesYml, 'build');
    expect(buildJob).toMatch(/if:\s*github\.event\.action\s*!=\s*'closed'/);
    expect(buildJob).toContain('contents: read');
    expect(buildJob).not.toContain('contents: write');
    expect(buildJob).not.toContain('pull-requests: write');
    expect(buildJob).not.toContain('gh api');
    expect(buildJob).not.toContain('git push');
    expect(buildJob).toContain('npm test');
    expect(buildJob).toContain('npm run lint');
    expect(buildJob).toContain('npm run build');
    expect(buildJob).toContain('scripts/capture-pr-preview.mjs');
    expect(buildJob).toContain('actions/upload-artifact@v4');
    expect(buildJob).toContain('retention-days: 1');

    // Job 2: pr-preview-comment (never checks out or runs PR code; publishes PNGs to orphan branch)
    const previewJob = extractJobBlock(pagesYml, 'pr-preview-comment');
    expect(previewJob).toMatch(/needs:\s*build/);
    expect(previewJob).toContain("github.event_name == 'pull_request'");
    expect(previewJob).toContain("github.event.action != 'closed'");
    expect(previewJob).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(previewJob).toContain('contents: write');
    expect(previewJob).toContain('pull-requests: write');
    expect(previewJob).toContain('group: pr-preview-assets');
    expect(previewJob).toContain('cancel-in-progress: false');
    expect(previewJob).toContain('actions/download-artifact@v4');
    expect(previewJob).toContain('89504e470d0a1a0a');
    expect(previewJob).toContain('--object-format=sha256');
    expect(previewJob).toContain('pr-preview-assets');
    expect(previewJob).toContain('https://raw.githubusercontent.com/');
    expect(previewJob).toMatch(/!\[[^\]]+\]\(%s\)|!\[.*\]\(https:\/\/raw\.githubusercontent\.com/);
    expect(previewJob).not.toContain('#artifacts');
    expect(previewJob).not.toContain('workflow run artifacts');
    expect(previewJob).not.toContain('GITHUB_SHA');
    expect(previewJob).not.toContain('GITHUB_REF');
    expect(previewJob).not.toMatch(/\bnpm\b/);

    // Job 3: cleanup-pr-preview (cleans up pr-<number>/ on PR close/merge)
    const cleanupJob = extractJobBlock(pagesYml, 'cleanup-pr-preview');
    expect(cleanupJob).toContain("github.event_name == 'pull_request'");
    expect(cleanupJob).toContain("github.event.action == 'closed'");
    expect(cleanupJob).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(cleanupJob).toContain('contents: write');
    expect(cleanupJob).toContain('group: pr-preview-assets');
    expect(cleanupJob).toContain('cancel-in-progress: false');
    expect(cleanupJob).toContain('--object-format=sha256');
    expect(cleanupJob).toContain('pr-preview-assets');

    // Job 4: deploy (strictly locked to non-PR pushes)
    const deployJob = extractJobBlock(pagesYml, 'deploy');
    expect(deployJob).toMatch(/if:\s*github\.event_name\s*!=\s*'pull_request'/);
    expect(deployJob).toMatch(/needs:\s*build/);
    expect(deployJob).toContain('actions/deploy-pages@v4');
  });

  it('restricts issue-triage auto-labeling strictly to repository owner', () => {
    const triageYml = readFileSync(join(WORKFLOWS_DIR, 'issue-triage.yml'), 'utf8');

    expect(triageYml).toContain('issues:');
    expect(triageYml).toContain('github.event.issue.user.login == github.repository_owner');
    expect(triageYml).toContain('agent-ready');
  });

  it('keeps relative Vite base path so GitHub Pages subpath assets load cleanly', () => {
    const viteCfg = readFileSync(join(REPO_ROOT, 'vite.config.ts'), 'utf8');
    expect(viteCfg).toMatch(/base:\s*['"]\.\/['"]/);
  });
});
