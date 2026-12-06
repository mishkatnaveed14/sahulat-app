import { spawn } from 'node:child_process';

const mode = process.argv[2];
if (mode !== 'development' && mode !== 'production') {
  throw new Error('Backend mode must be "development" or "production".');
}

const args = mode === 'development' ? ['--watch', 'index.js'] : ['index.js'];
const child = spawn(process.execPath, args, {
  env: { ...process.env, NODE_ENV: mode },
  stdio: 'inherit',
});

child.on('error', (error) => {
  console.error('Unable to start Sahulat Backend:', error.message);
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});

process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
