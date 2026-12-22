import { REGIONS } from '../src/data/regions';
import { muscleActivity } from '../src/engine/rules';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../src/engine/actions';
import { exportBackup, importBackup, resetAll } from '../src/engine/backup';
import * as R from '../src/engine/rules';
import { EXERCISES } from '../src/data/exercises';
import { DEFAULT_ROUTINES } from '../src/data/program';
import { SKILLS } from '../src/data/skills';
import { db } from '../src/lib/db';
import { sleepMinutes, today, weekStart } from '../src/lib/dates';
import type { Session } from '../src/lib/types';
// @ts-expect-error Node types are not installed; this only runs under Vitest.
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { createBody, poser, type BodyData } from '../src/three/body';
import { ANIMS, L, len, poseAt, sub } from '../src/three/pose';

/** Noon in Manila on a date. 2026-12-22 is a Tuesday. */
const at = (d: string, time = '12:00') => new Date(`${d}T${time}:00+08:00`);
const player = { name: 'Tester', age: 25, heightCm: 175, goals: ['Build muscle'], equipment: ['parallettes' as const, 'pullupBar' as const], experience: 'Beginner' as const };
const onboard = (d = '2026-12-22') => A.createPlayer(player, [2, 3, 4, 5, 0], {}, at(d));
const xp = () => A.totalXp();
async function train(d: string, routine = 'full-a', time = '12:00') {
  const s = await A.startSession(routine, at(d, time));
  s.items.forEach((i) => { i.done = Array(i.sets).fill(i.max); });
  await A.finishSession(s, at(d, time));
  return s;
}

beforeEach(async () => { await resetAll(); });

describe('dates', () => {
  it('uses the Manila calendar date', () => {
    expect(today(new Date('2026-12-22T15:59:00Z'))).toBe('2026-12-22');
    expect(today(new Date('2026-12-22T16:00:00Z'))).toBe('2026-12-23');
  });
  it('handles overnight sleep and Monday weeks', () => {
    expect(sleepMinutes('23:15', '06:45')).toBe(450);
    expect(sleepMinutes('01:00', '08:00')).toBe(420);
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
  });
});

describe('schedule', () => {
  it('rests Monday and Saturday and alternates A/B weekly', async () => {
    await onboard();
    const p = (await db.profile.get('me'))!;
    const f = (d: string) => R.routineFor(d, p);
    expect([f('2026-12-21'), f('2026-12-26')]).toEqual([null, null]);
    expect([f('2026-12-22'), f('2026-12-23'), f('2026-12-24'), f('2026-12-25'), f('2026-12-27')]).toEqual(['full-a', 'mobility', 'full-b', 'cardio', 'full-a']);
    expect([f('2026-12-29'), f('2026-12-31'), f('2027-01-03')]).toEqual(['full-b', 'full-a', 'full-b']);
  });
  it('uses one set in the introductory week and swaps missing equipment', () => {
    const a = DEFAULT_ROUTINES[0];
    const none = { equipment: [], startDate: '2026-12-22' };
    const intro = R.planSession(a, none, '2026-12-22');
    expect(intro.every((i) => i.sets === 1)).toBe(true);
    expect(intro.map((i) => i.exId)).toContain('superman');
    expect(intro.map((i) => i.exId)).not.toContain('assisted-pullup');
    expect(R.planSession(a, none, '2026-12-29')[0].sets).toBe(2);
  });
});

describe('daily reset', () => {
  it('reconciles several missed days once, without stacking quests', async () => {
    await onboard();
    await train('2026-12-22');
    await A.reconcile(at('2026-12-28'));
    await A.reconcile(at('2026-12-28'));
    const days = await db.days.orderBy('date').toArray();
    expect(days.map((d) => d.status)).toEqual(['completed', 'missed', 'missed', 'missed', 'rest', 'missed', 'rest']);
    expect(new Set(days.map((d) => d.date)).size).toBe(7);
    expect((await db.progress.get('p'))!.comeback).toBe(true);
    expect(await db.sessions.count()).toBe(1);
  });
  it('keeps the streak across rest days and pauses', async () => {
    await onboard('2026-12-24');
    await train('2026-12-24');
    await train('2026-12-25', 'cardio');
    await A.startPause('Illness', at('2026-12-27'));
    await A.reconcile(at('2026-12-29'));
    expect(R.streak(await db.days.toArray())).toBe(2);
  });
  it('expires an old unfinished session but allows one crossing midnight', async () => {
    await onboard();
    const s = await A.startSession('full-a', at('2026-12-22', '23:50'));
    await A.reconcile(at('2026-12-23', '00:10'));
    expect((await db.sessions.get(s.id))!.status).toBe('active');
    await A.reconcile(at('2026-12-23', '09:00'));
    expect((await db.sessions.get(s.id))!.status).toBe('abandoned');
  });
  it('forgives only the latest gap', async () => {
    await onboard();
    await train('2026-12-22');
    await train('2026-12-24');
    await A.reconcile(at('2026-12-31'));
    const s = await A.startSession('comeback', at('2026-12-31'), true);
    s.items.forEach((i) => { i.done = [i.max]; });
    await A.finishSession(s, at('2026-12-31'));
    expect((await db.days.get('2026-12-23'))!.recovered).toBeUndefined();
    expect((await db.days.get('2026-12-25'))!.recovered).toBe(true);
  });
  it('restores the streak after a comeback quest', async () => {
    await onboard();
    await train('2026-12-22');
    await A.reconcile(at('2026-12-27'));
    const s = await A.startSession('comeback', at('2026-12-27'), true);
    s.items.forEach((i) => { i.done = [i.max]; });
    await A.finishSession(s, at('2026-12-27'));
    expect((await db.progress.get('p'))!.comeback).toBe(false);
    expect(R.streak(await db.days.toArray())).toBe(2);
  });
});

describe('rewards', () => {
  it('cannot be farmed twice on the same day', async () => {
    await onboard();
    await train('2026-12-22');
    const before = await xp();
    await train('2026-12-22');
    expect(await xp()).toBe(before);
  });
  it('requires half the sets', async () => {
    await onboard();
    const s = await A.startSession('full-a', at('2026-12-22'));
    s.items[0].done = [8];
    expect((await A.finishSession(s, at('2026-12-22'))).counted).toBe(false);
    expect(await db.xp.where('key').equals('workout:2026-12-22').count()).toBe(0);
  });
  it('removes the water reward when the log is undone, and resets next day', async () => {
    await onboard();
    for (let i = 0; i < 4; i++) await A.addWater(500, at('2026-12-22'));
    expect(await db.xp.get('water:2026-12-22')).toBeTruthy();
    await A.undoWater(at('2026-12-22'));
    expect(await db.xp.get('water:2026-12-22')).toBeUndefined();
    expect(await db.water.where('date').equals('2026-12-23').count()).toBe(0);
  });
  it('rewards three meal slots and one sleep entry', async () => {
    await onboard();
    for (const slot of ['Breakfast', 'Lunch', 'Dinner'] as const) await A.addMeal({ slot, name: 'Rice and eggs' }, at('2026-12-22'));
    await A.saveSleep({ bed: '23:00', wake: '06:00', quality: 4, energy: 3 }, at('2026-12-22'));
    await A.saveSleep({ bed: '22:00', wake: '06:00', quality: 4, energy: 3 }, at('2026-12-22'));
    expect((await db.sleep.get('2026-12-22'))!.minutes).toBe(480);
    expect(await db.xp.get('meals:2026-12-22')).toBeTruthy();
    expect((await db.xp.toArray()).filter((e) => e.key.startsWith('sleep:'))).toHaveLength(1);
  });
  it('levels up with increasing requirements', () => {
    expect(R.xpToNext(2)).toBeGreaterThan(R.xpToNext(1));
    expect(R.levelFor(0).level).toBe(1);
    expect(R.levelFor(R.xpToNext(1) + R.xpToNext(2)).level).toBe(3);
  });
});

describe('workouts and rank', () => {
  it('resumes the active session', async () => {
    await onboard();
    const s = await A.startSession('full-a', at('2026-12-22'));
    s.items[0].done = [7]; s.index = 1;
    await A.saveSession(s);
    const again = await A.startSession('full-b', at('2026-12-22'));
    expect(again.id).toBe(s.id);
    expect(again.items[0].done).toEqual([7]);
  });
  it('blocks painful movements until cleared', async () => {
    await onboard();
    const s = await A.startSession('full-a', at('2026-12-22'));
    await A.setFeedback(s, 0, 'pain');
    await A.abandonSession(s);
    const next = await A.startSession('full-a', at('2026-12-22'));
    expect(next.items.map((i) => i.exId)).not.toContain('incline-pushup');
  });
  it('only promotes through demonstrated ability, one rank at a time', async () => {
    await onboard();
    expect((await A.attemptRank({ incline: 20, squat: 40, plank: 90 }, at('2026-12-22'))).ok).toBe(false); // level too low
    await db.xp.add({ key: 'seed', date: '2026-12-22', amount: 1000, label: 'test' });
    expect((await A.attemptRank({ incline: 2, squat: 40, plank: 90 }, at('2026-12-22'))).ok).toBe(false);
    expect((await A.attemptRank({ incline: 8, squat: 12, plank: 20 }, at('2026-12-22'))).ok).toBe(true);
    expect((await db.progress.get('p'))!.rank).toBe(1);
  });
  it('suggests changes only from feedback', () => {
    const item = { exId: 'incline-pushup', sets: 2, min: 6, max: 10, rest: 60 };
    const h = (f: 'easy' | 'hard') => ({ ...item, done: [10], feedback: f });
    expect(R.suggest(item, [h('easy')], [])).toBeNull();
    expect(R.suggest(item, [h('easy'), h('easy')], [])!.change).toEqual({ min: 8, max: 12 });
    expect(R.suggest(item, [h('hard'), h('hard')], [])!.change).toEqual({ exId: 'wall-pushup' });
  });
  it('masters a skill after two good sessions', () => {
    const s = (n: number) => ({ id: `${n}`, status: 'completed', startedAt: n, date: `2026-12-${20 + n}`, items: [{ exId: 'wall-pushup', done: [12] }] }) as unknown as Session;
    expect(R.skillStates([])['incline-pushup']).toBe('locked');
    expect(R.skillStates([s(1)])['wall-pushup']).toBe('learning');
    expect(R.skillStates([s(1), s(2)])['incline-pushup']).toBe('available');
  });
});

describe('backup', () => {
  it('round-trips and rejects bad files without losing data', async () => {
    await onboard();
    await train('2026-12-22');
    const text = await exportBackup();
    const before = await xp();
    await expect(importBackup('nonsense')).rejects.toThrow();
    await expect(importBackup('{"app":"ascension","schema":99,"tables":{}}')).rejects.toThrow();
    expect(await xp()).toBe(before);
    await resetAll();
    await importBackup(text);
    expect(await xp()).toBe(before);
    expect((await db.profile.get('me'))!.name).toBe('Tester');
  });
});

describe('photos', () => {
  it('survive a backup round-trip', async () => {
    await onboard();
    await db.photos.add({ date: '2026-12-22', view: 'front', blob: new Blob([new Uint8Array([1, 2, 250])], { type: 'image/jpeg' }) });
    const text = await exportBackup();
    await resetAll();
    await importBackup(text);
    const [p] = await db.photos.toArray();
    expect(p.blob.type).toBe('image/jpeg');
    expect([...new Uint8Array(await p.blob.arrayBuffer())]).toEqual([1, 2, 250]);
  });
});

describe('content and animation', () => {
  it('every exercise has its own animation and every reference resolves', () => {
    for (const e of EXERCISES) {
      expect(ANIMS[e.id], e.id).toBeTruthy();
      for (const link of [e.easier, e.harder]) if (link) expect(EXERCISES.some((x) => x.id === link), link).toBe(true);
    }
    for (const k of SKILLS) for (const id of [k.id, ...k.pre]) expect(ANIMS[id], id).toBeTruthy();
    for (const r of DEFAULT_ROUTINES) for (const i of r.items) expect(ANIMS[i.exId], i.exId).toBeTruthy();
    const frames = EXERCISES.map((e) => JSON.stringify([poseAt(e.id, 0.25), poseAt(e.id, 0.6)]));
    expect(new Set(frames).size).toBe(EXERCISES.length);
  });
  it('keeps limb lengths constant and the body above the floor', () => {
    for (const e of EXERCISES) for (let t = 0; t < 1; t += 0.05) {
      const p = poseAt(e.id, t);
      expect(len(sub(p.lKnee, p.lHip)), e.id).toBeCloseTo(L.thigh, 2);
      expect(len(sub(p.lElbow, p.lShoulder)), e.id).toBeCloseTo(L.upper, 2);
      for (const v of Object.values(p).slice(0, 4)) expect(v.every(Number.isFinite), e.id).toBe(true);
      for (const j of [p.pelvis, p.head, p.lKnee, p.rKnee, p.lWrist, p.rWrist, p.lAnkle, p.rAnkle]) expect(j[1], `${e.id} @${t.toFixed(2)}`).toBeGreaterThan(-0.03);
    }
  });
});

describe('human body mesh', () => {
  const file = readFileSync(new URL('../public/body/body.bin', import.meta.url));
  const data: BodyData = {
    meta: JSON.parse(readFileSync(new URL('../public/body/body.json', import.meta.url), 'utf8')),
    bin: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
  };
  it('is fully weighted and follows every pose', () => {
    const body = createBody(data);
    body.highlight(['chest'], ['triceps']);
    body.apply(poseAt('pushup', 0.5));
    body.dispose();
    const solve = poser(data);
    for (const e of EXERCISES) {
      const p = poseAt(e.id, 0.5), m = solve(p);
      // The model's wrist and ankle joints must land on the skeleton's, so hands and feet keep contact.
      for (const [seg, joint, target] of [['handL', 'hand_l', p.lWrist], ['footR', 'foot_r', p.rAnkle]] as const) {
        const at = new Vector3(...data.meta.bones.find((b) => b.n === joint)!.h).applyMatrix4(m[seg]);
        expect(at.distanceTo(new Vector3(...target)), `${e.id} ${joint}`).toBeLessThan(0.001);
      }
    }
  });
  it('gives every muscle used by an exercise a region', () => {
    for (const e of EXERCISES) for (const m of [...e.primary, ...e.secondary]) expect(REGIONS.some((r) => r.muscle === m), m).toBe(true);
  });
  it('counts only completed sets in the muscle map', () => {
    const s = { date: '2026-03-02', items: [{ exId: 'pushup', done: [8, 7] }, { exId: 'squat', done: [] }] } as unknown as Session;
    const a = muscleActivity([s], '2026-03-01');
    expect(a.chest?.primary).toBe(2);
    expect(a.triceps?.secondary).toBe(2);
    expect(a.quads).toBeUndefined();
    expect(muscleActivity([s], '2026-03-03').chest).toMatchObject({ primary: 0, last: '2026-03-02' });
  });
});
