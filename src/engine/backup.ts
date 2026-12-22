import { db, SCHEMA_VERSION } from '../lib/db';

const toDataUrl = async (b: Blob) => {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${b.type};base64,${btoa(s)}`;
};
const fromDataUrl = (u: string) => {
  const m = /^data:(image\/[a-z+.-]+);base64,(.*)$/.exec(u);
  if (!m) throw new Error('A photo in the backup is damaged.');
  return new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] });
};

export async function exportBackup() {
  const tables: Record<string, unknown[]> = {};
  for (const t of db.tables) {
    const rows = await t.toArray();
    tables[t.name] = t.name === 'photos' ? await Promise.all(rows.map(async (p) => ({ ...p, blob: await toDataUrl(p.blob) }))) : rows;
  }
  return JSON.stringify({ app: 'ascension', schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables });
}

/** Validates everything first, then replaces data in one transaction (all or nothing). */
export async function importBackup(text: string) {
  let data: any;
  try { data = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
  if (data?.app !== 'ascension' || typeof data.tables !== 'object') throw new Error('That is not an ASCENSION backup.');
  if (typeof data.schema !== 'number' || data.schema > SCHEMA_VERSION) throw new Error('This backup comes from a newer version of the app.');
  const rows: Record<string, any[]> = {};
  for (const t of db.tables) {
    const list = data.tables[t.name] ?? [];
    const key = t.schema.primKey.name;
    if (!Array.isArray(list) || list.some((r) => !r || typeof r !== 'object' || r[key] === undefined)) throw new Error(`Backup section "${t.name}" is damaged.`);
    rows[t.name] = t.name === 'photos' ? list.map((p) => ({ ...p, blob: fromDataUrl(p.blob) })) : list;
  }
  if (!rows.profile.length || !rows.progress.length || !rows.settings.length) throw new Error('Backup has no player data.');
  if (!Array.isArray(rows.profile[0].schedule) || rows.profile[0].schedule.length !== 7) throw new Error('Backup profile is damaged.');
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) { await t.clear(); await t.bulkPut(rows[t.name]); }
  });
}

export async function resetAll() {
  await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear(); });
}
