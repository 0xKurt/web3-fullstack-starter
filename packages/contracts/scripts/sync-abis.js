#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contractsOut = path.join(__dirname, '../out');
const sharedAbis = path.join(__dirname, '../../shared/src/abis');

const CONTRACTS = ['MockToken']; // add new contracts here

fs.mkdirSync(sharedAbis, { recursive: true });

for (const name of CONTRACTS) {
  const src = path.join(contractsOut, `${name}.sol`, `${name}.json`);
  if (!fs.existsSync(src)) {
    console.error(`ABI not found: ${src} — run forge build first`);
    process.exit(1);
  }
  const { abi, bytecode } = JSON.parse(fs.readFileSync(src, 'utf8'));
  fs.writeFileSync(
    path.join(sharedAbis, `${name}.json`),
    JSON.stringify({ abi, bytecode: bytecode?.object ?? '' }, null, 2)
  );
  console.log(`Synced: ${name}`);
}
console.log('ABI sync complete.');
