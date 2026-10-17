import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API_DIR = `${ROOT}apps/api`;
const WEB_DIR = `${ROOT}apps/web`;
const API_PORT = 4199;
const WEB_PORT = 5199;
// Node runs each server itself (no npx in between), so stopping the process stops the server.
const TSX = ['--import', 'tsx'];
const VITE = `${ROOT}node_modules/vite/bin/vite.js`;

function run(args: string[], cwd: string, env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout?.on('data', (d) => (output += String(d)));
  child.stderr?.on('data', (d) => (output += String(d)));
  return { child, output: () => output };
}

async function waitFor(url: string, what: string, proc: ReturnType<typeof run>) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (proc.child.exitCode !== null) throw new Error(`${what} exited early:\n${proc.output()}`);
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${what} did not start in time:\n${proc.output()}`);
}

export default async function globalSetup() {
  const mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = mongo.getUri('inventory_e2e');
  // No AI key: the assistant must show how to turn it on, and nothing is sent anywhere.
  const env = { MONGODB_URI: uri, NODE_ENV: 'development', LOG_LEVEL: 'warn', GEMINI_API_KEY: '' };
  const children: ChildProcess[] = [];
  const stop = async () => {
    for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
    await mongo.stop();
  };

  try {
    const seed = run([...TSX, 'src/seed/cli.ts', '--reset', '--days', '120'], API_DIR, env);
    children.push(seed.child);
    const code = await new Promise<number | null>((resolve) => seed.child.on('exit', resolve));
    if (code !== 0) throw new Error(`Seeding failed:\n${seed.output()}`);

    const api = run([...TSX, 'src/server.ts'], API_DIR, { ...env, PORT: String(API_PORT) });
    children.push(api.child);
    await waitFor(`http://localhost:${API_PORT}/api/health`, 'The API', api);

    const web = run([VITE, '--port', String(WEB_PORT), '--strictPort'], WEB_DIR, {
      API_PROXY_TARGET: `http://localhost:${API_PORT}`,
    });
    children.push(web.child);
    await waitFor(`http://localhost:${WEB_PORT}/login`, 'The web app', web);
  } catch (err) {
    await stop();
    throw err;
  }
  return stop;
}
