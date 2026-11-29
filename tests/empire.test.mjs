import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GRAND_PROJECTS_CONFIG, GLOBAL_WORLD_PROJECT, LEVEL_XP_TABLE } from '../shared/economy.js';
import worker from '../worker/src/index.js';

// 1. Economy & Grand Projects integrity
assert.equal(LEVEL_XP_TABLE.length, 50, '50 levels must be configured');
assert.equal(GRAND_PROJECTS_CONFIG.length, 5, '5 Grand Projects must be configured');
assert.ok(GLOBAL_WORLD_PROJECT.targetAmount >= 100000, 'Global World Project target configured');

// 2. DOM IDs integrity
const html = fs.readFileSync('index.html', 'utf8');
const mainJs = fs.readFileSync('js/main.js', 'utf8');
const domIds = [...mainJs.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
const dynamicIds = new Set(['claim-streak-btn', 'referral-count-line']);
const missingIds = domIds.filter((id) => !html.includes(`id="${id}"`) && !dynamicIds.has(id));
assert.deepEqual(missingIds, [], `Missing DOM IDs: ${missingIds.join(', ')}`);

// 3. Worker endpoint checks
const cfgRes = await worker.fetch(new Request('https://example.com/api/config'), {});
const cfg = await cfgRes.json();
assert.equal(cfg.ok, true);
assert.equal(cfg.grandProjects.length, 5);

const unauthTask = await worker.fetch(
  new Request('https://example.com/api/projects/claim-task', { method: 'POST', body: '{}' }),
  { DB: {}, BOT_TOKEN: 'secret' }
);
assert.equal(unauthTask.status, 401, 'Unauthorized claim-task must return 401');

const unauthGlobal = await worker.fetch(
  new Request('https://example.com/api/global/contribute', { method: 'POST', body: '{}' }),
  { DB: {}, BOT_TOKEN: 'secret' }
);
assert.equal(unauthGlobal.status, 401, 'Unauthorized global contribute must return 401');

// 4. FarmGame Grand Projects + Global World simulation
globalThis.window = {};
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; } };
const { FarmGame } = await import('../js/game.js?v=20261129c');
const g = new FarmGame();
await g.init();

let gp = g.getGrandProjectsState();
assert.equal(gp.activeProject.id, 'project_1');
assert.equal(gp.activeProject.completedCount, 0);

// Complete all tasks for Project 1
g.state.coins = 20000;
while (g.getNextPlotCost() !== null && g.state.plots.length < 6) g.unlockNextPlot();
g.state.stats.vegetables_collected = 100;
g.buyAnimal('chicken');
g.upgradeAnimalHouse('coop');
g.buyAnimal('chicken');
g.state.stats.eggs_collected = 6;
g.state.stats.flour_produced = 20;
g.state.stats.coinsEarned = 5000;

gp = g.getGrandProjectsState();
assert.equal(gp.activeProject.completedCount, 6, 'All 6 tasks of Project 1 should be completed');
assert.equal(gp.activeProject.status, 'Completed');

// Claim task reward once and verify duplicate is blocked
const taskClaim1 = g.claimProjectTask('project_1', 'p1_plots');
assert.equal(taskClaim1.ok, true);
const taskClaimDup = g.claimProjectTask('project_1', 'p1_plots');
assert.equal(taskClaimDup.ok, false, 'Duplicate task reward claim must be blocked');

// Claim Project 1 reward and verify Project 2 unlocks
const coinsBefore = g.state.coins;
const projClaim = g.claimGrandProject('project_1');
assert.equal(projClaim.ok, true);
assert.ok(g.state.coins >= coinsBefore + 3000);
assert.equal(g.getGrandProjectsState().activeProject.id, 'project_2', 'Project 2 should now be active');

// Global world contribution
g.state.inventory.carrot = 10;
const contrib = g.contributeGlobalProject('carrot', 5);
assert.equal(contrib.ok, true);
assert.equal(g.state.inventory.carrot, 5);
assert.equal(g.getGlobalProjectState().myContribution, 5);

console.log('ALL EMPIRE TESTS PASSED:', {
  domIdsChecked: domIds.length,
  projects: gp.projects.length,
  activeAfterClaim: g.getGrandProjectsState().activeProject.id,
  globalContrib: g.getGlobalProjectState().myContribution,
});
