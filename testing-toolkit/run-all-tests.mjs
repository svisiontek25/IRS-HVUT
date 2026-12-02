import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const TMP_DIR = path.resolve('.tmp-test-build');

console.log('==========================================================');
console.log(' IRS-HVUT v1.1 - Automated Unit & Integration Test Suite');
console.log('==========================================================');

try {
  console.log('[1/3] Running TypeScript typecheck (tsc --noEmit)...');
  execSync('node node_modules/typescript/bin/tsc --noEmit', { stdio: 'inherit' });

  console.log('\n[2/3] Compiling test suites...');
  execSync(
    'node node_modules/typescript/bin/tsc --outDir .tmp-test-build --module commonjs --moduleResolution node --target es2022 --esModuleInterop --skipLibCheck src/lib/hvut/hvut-engine.test.ts src/lib/hvut/hvut-integration.test.ts',
    { stdio: 'inherit' },
  );

  console.log('\n[3/3] Executing automated tests...');
  execSync(
    'node --test .tmp-test-build/hvut/hvut-engine.test.js .tmp-test-build/hvut/hvut-integration.test.js',
    { stdio: 'inherit' },
  );

  console.log('\nALL AUTOMATED TESTS PASSED!');
} finally {
  if (fs.existsSync(TMP_DIR)) {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}
