// Runs the API server and the Vite client side by side with prefixed output.
import { spawn } from 'node:child_process';

const procs = [
  { name: 'server', color: '\x1b[35m', cmd: 'npm run dev --workspace server' },
  { name: 'client', color: '\x1b[36m', cmd: 'npm run dev --workspace client' },
];

const children = procs.map(({ name, color, cmd }) => {
  // A single command string avoids Node's warning about unescaped args with `shell: true`.
  const child = spawn(cmd, { stdio: ['ignore', 'pipe', 'pipe'], shell: true });
  const prefix = `${color}[${name}]\x1b[0m `;
  const pipe = (stream, out) =>
    stream.on('data', (buf) => {
      for (const line of buf.toString().split(/\r?\n/)) if (line.trim()) out.write(prefix + line + '\n');
    });
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => console.log(`${prefix}exited with code ${code}`));
  return child;
});

const shutdown = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
