/**
 * Reset Script — restores the database cleanly back to the exact Seed List state.
 * Usage:
 *   cd backend
 *   node eval-scripts/reset-eval.js --date=2026-12-14
 */
const { execFileSync } = require('child_process');
const path = require('path');

const args = process.argv.slice(2);
const hasDate = args.some((a) => a.startsWith('--date='));
const finalArgs = hasDate ? args : ['--date=2026-12-14', ...args];

console.log('Resetting evaluation database with args:', finalArgs.join(' '));
execFileSync(process.execPath, [path.join(__dirname, 'seed-eval.js'), ...finalArgs], {
  stdio: 'inherit',
});
