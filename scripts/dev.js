import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function startProcess(name, command, args, cwd) {
  const proc = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, FORCE_COLOR: '1' },
  });

  proc.on('error', (err) => {
    console.error(`[${name}] Failed to start:`, err);
  });

  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] Exited with code ${code}`);
    }
  });

  return proc;
}

console.log('=======================================================');
console.log('🌟 Starting Stellar Lend Services (API :3006, Web :5178)');
console.log('=======================================================');

const api = startProcess('API', 'npm', ['run', 'dev', '-w', 'backend'], rootDir);
const web = startProcess('WEB', 'npm', ['run', 'dev', '-w', 'frontend'], rootDir);

process.on('SIGINT', () => {
  api.kill();
  web.kill();
  process.exit(0);
});

