import { parentPort } from 'node:worker_threads';
import { compactRun, analyzeRun, analyzePressure, runRaw } from './lib.mjs';

const YIELD_MS = Math.max(0, Number(process.env.TEAM57_YIELD_MS || 0));
const yieldTick = () => YIELD_MS ? new Promise((r) => setTimeout(r, YIELD_MS)) : Promise.resolve();

parentPort.on('message', async (msg) => {
  try {
    if (msg.type === 'search') {
      const results = [];
      for (const job of msg.jobs) {
        try {
          const r = compactRun(job.spec, { tier: '0+1' });
          results.push({ jobId: job.jobId, ok: true, total: r.total, avgDpr: r.avgDpr, outcome: r.outcome });
        } catch (e) {
          results.push({ jobId: job.jobId, ok: false, error: String(e && e.message || e) });
        }
        await yieldTick();
      }
      parentPort.postMessage({ type: 'searchResult', id: msg.id, results });
    } else if (msg.type === 'analyze') {
      const results = [];
      for (const job of msg.jobs) {
        try {
          const run = analyzeRun(job.spec, { tier: job.tier });
          const pressure = analyzePressure(job.spec, { tier: job.tier });
          results.push({ jobId: job.jobId, ok: true, run, pressure });
        } catch (e) {
          results.push({ jobId: job.jobId, ok: false, error: String(e && e.stack || e) });
        }
        await yieldTick();
      }
      parentPort.postMessage({ type: 'analyzeResult', id: msg.id, results });
    } else if (msg.type === 'analyzeFast') {
      // task-86：只跑 analyzeRun（DPR/成员/辅助/机制），用于全档快速重评；pressure 另跑或按需补。
      const results = [];
      for (const job of msg.jobs) {
        try {
          const run = analyzeRun(job.spec, { tier: job.tier });
          results.push({ jobId: job.jobId, ok: true, run });
        } catch (e) {
          results.push({ jobId: job.jobId, ok: false, error: String(e && e.stack || e) });
        }
        await yieldTick();
      }
      parentPort.postMessage({ type: 'analyzeFastResult', id: msg.id, results });
    } else if (msg.type === 'pressureOnly') {
      const results = [];
      for (const job of msg.jobs) {
        try {
          const pressure = analyzePressure(job.spec, { tier: job.tier });
          results.push({ jobId: job.jobId, ok: true, pressure });
        } catch (e) {
          results.push({ jobId: job.jobId, ok: false, error: String(e && e.stack || e) });
        }
        await yieldTick();
      }
      parentPort.postMessage({ type: 'pressureResult', id: msg.id, results });
    } else if (msg.type === 'flexSearch') {
      const results = [];
      for (const job of msg.jobs) {
        try {
          const { battle } = runRaw(job.spec, { tier: job.tier });
          const byOwner = {};
          const owners = {};
          for (const u of battle.units || battle.snapshot().units || []) {
            if (u && u.id && (u.isSummon || u.kind === 'summon') && u.ownerId) owners[u.id] = u.ownerId;
          }
          for (const r of battle.damageLog || []) {
            const k = owners[r.actorId] || r.actorId || 'unattributed';
            byOwner[k] = (byOwner[k] || 0) + (Number(r.value) || 0);
          }
          const total = battle.snapshot().ledger.total || 0;
          results.push({ jobId: job.jobId, ok: true, total, avgDpr: total / 10, byOwner, outcome: battle.outcome || null });
        } catch (e) {
          results.push({ jobId: job.jobId, ok: false, error: String(e && e.stack || e) });
        }
        await yieldTick();
      }
      parentPort.postMessage({ type: 'flexSearchResult', id: msg.id, results });
    }
  } catch (e) {
    parentPort.postMessage({ type: 'fatal', id: msg.id, error: String(e && e.stack || e) });
  }
});
