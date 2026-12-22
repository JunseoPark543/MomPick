import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

// 로컬 시험에서는 외부 예약 호출을 등록하지 않고 기존 자동 가입 시험을 유지한다.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'supabase');
const sandbox = path.join(root, 'local-data', 'ulbebe-sandbox', 'supabase');
fs.mkdirSync(path.join(sandbox, 'migrations'), { recursive: true });
fs.mkdirSync(path.join(sandbox, 'functions', 'ulbebe-agent'), { recursive: true });
fs.mkdirSync(path.join(sandbox, '.temp'), { recursive: true });

const config = fs.readFileSync(path.join(source, 'config.toml'), 'utf8');
assert.ok(config.includes('project_id = "mompick"'));
fs.writeFileSync(path.join(sandbox, 'config.toml'), config
  .replace('project_id = "mompick"', 'project_id = "mompick_ulbebe_local"')
  .replace('enable_confirmations = true', 'enable_confirmations = false'));

// Mirror only the service version pins; never copy the linked project or database URL.
for (const name of ['gotrue-version', 'postgres-version', 'rest-version', 'storage-version']) {
  const versionFile = path.join(source, '.temp', name);
  if (fs.existsSync(versionFile)) fs.copyFileSync(versionFile, path.join(sandbox, '.temp', name));
}

const fileNames = fs.readdirSync(path.join(source, 'migrations')).filter((name) => name.endsWith('.sql'));
for (const name of fileNames) {
  let content = fs.readFileSync(path.join(source, 'migrations', name), 'utf8');
  content = content.replace(/select cron\.schedule\([\s\S]*?\$job\$[\s\S]*?\$job\$\s*\);/gi,
    '-- Local test: scheduled jobs disabled.');
  assert.doesNotMatch(content, /cron\.schedule\s*\(/i);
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
