import { spawn } from 'node:child_process';
import { chmod, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';

const port = process.env.PORT ?? '10320';
const directory = join(homedir(), '.cache', 'bracket-clash', 'mongo');
const localMongo = 'mongodb://127.0.0.1:27017';
let mongo;
if (!process.env.MONGODB_URI) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
  mongo = await MongoMemoryServer.create({
    instance: { ip: '127.0.0.1', port: 27017, portGeneration: false, dbPath: directory, storageEngine: 'wiredTiger' }
  });
}

const vite = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js', 'dev', '--host', '127.0.0.1', '--port', port, '--strictPort'
], {
  stdio: 'inherit',
  env: { ...process.env, MONGODB_URI: process.env.MONGODB_URI ?? localMongo }
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => vite.kill(signal));
vite.once('close', async (code) => {
  await mongo?.stop({ doCleanup: false });
  process.exitCode = code ?? 0;
});
