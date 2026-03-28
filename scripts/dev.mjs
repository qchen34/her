// Root dev runner: starts API and Web workspaces together and handles graceful shutdown.
import { spawn } from 'node:child_process';

const run = (name, args) => {
  const child = spawn('npm', args, { stdio: 'inherit', shell: true });
  child.on('exit', (code) => {
    if (code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
      process.exitCode = code;
    }
  });
  return child;
};

const api = run('api', ['run', 'dev', '--workspace', 'apps/api']);
const web = run('web', ['run', 'dev', '--workspace', 'apps/web']);

const shutdown = () => {
  api.kill('SIGTERM');
  web.kill('SIGTERM');
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
