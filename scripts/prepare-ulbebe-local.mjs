import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

// The normal migration schedules requests to production. Copy only code and version pins,
// then omit that single schedule so this project remains isolated from the hosted service.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'supabase');
const sandbox = path.join(root, 'local-data', 'ulbebe-sandbox', 'supabase');
fs.mkdirSync(path.join(sandbox, 'migrations'), { recursive: true });
fs.mkdirSync(path.join(sandbox, 'functions', 'ulbebe-agent'), { recursive: true });
fs.mkdirSync(path.join(sandbox, '.temp'), { recursive: true });

const config = fs.readFileSync(path.join(source, 'config.toml'), 'utf8');
assert.ok(config.includes('project_id = "mompick"'));
fs.writeFileSync(path.join(sandbox, 'config.toml'), config.replace('project_id = "mompick"', 'project_id = "mompick_ulbebe_local"'));

// Mirror only the service version pins; never copy the linked project or database URL.
for (const name of ['gotrue-version', 'postgres-version', 'rest-version', 'storage-version']) {
  const versionFile = path.join(source, '.temp', name);
  if (fs.existsSync(versionFile)) fs.copyFileSync(versionFile, path.join(sandbox, '.temp', name));
}

const fileNames = fs.readdirSync(path.join(source, 'migrations')).filter((name) => name.endsWith('.sql'));
for (const name of fileNames) {
  let content = fs.readFileSync(path.join(source, 'migrations', name), 'utf8');
  if (name === '20261205165429_instagram_dm_schedule.sql') {
    const pattern = /select cron\.schedule\(\s*'instagram-dm-scheduler',[\s\S]*?\$job\$\s*\);/g;
    const matches = [...content.matchAll(pattern)];
    assert.equal(matches.length, 1, 'Could not safely isolate the production scheduler');
    assert.ok(matches[0][0].includes('net.http_post'));
    content = content.replace(pattern, '-- Local test: omit the scheduler that calls the production endpoint.');
    assert.ok(!content.includes('net.http_post'));
  }
  fs.writeFileSync(path.join(sandbox, 'migrations', name), content);
}
for (const directory of fs.readdirSync(path.join(source, 'functions'), { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
  const sourceDir = path.join(source, 'functions', directory.name);
  const targetDir = path.join(sandbox, 'functions', directory.name);
  fs.mkdirSync(targetDir, { recursive: true });
  for (const name of fs.readdirSync(sourceDir)) {
    if (name.endsWith('.ts')) fs.copyFileSync(path.join(sourceDir, name), path.join(targetDir, name));
  }
}
console.log(`Prepared isolated local project with ${fileNames.length} migrations; production scheduler excluded.`);
