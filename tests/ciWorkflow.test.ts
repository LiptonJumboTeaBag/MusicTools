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

  it('keeps github-pages strictly locked to non-PR deploys while capturing PR preview screenshots', () => {
    const pagesYml = readFileSync(join(WORKFLOWS_DIR, 'deploy-pages.yml'), 'utf8');

    expect(pagesYml).toContain('pull_request:');
    expect(pagesYml).toContain('npm test');
    expect(pagesYml).toContain('npm run lint');
    expect(pagesYml).toContain('npm run build');
    expect(pagesYml).toContain('scripts/capture-pr-preview.mjs');
    expect(pagesYml).toContain('actions/upload-artifact@v4');
    // Least-privilege security: never write repo contents and never deploy PRs to github-pages
    expect(pagesYml).not.toContain('contents: write');
    expect(pagesYml).toMatch(/if:\s*github\.event_name\s*!=\s*'pull_request'/);
    expect(existsSync(join(REPO_ROOT, 'scripts', 'capture-pr-preview.mjs'))).toBe(true);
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
