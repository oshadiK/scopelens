import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(db.prepare('SELECT id, name FROM projects ORDER BY id DESC').all());
}
export async function POST(req) {
  const { name, baseline_days } = await req.json();
  if (!name?.trim()) return Response.json({ error: 'Give the project a name.' }, { status: 400 });
  const r = db.prepare('INSERT INTO projects(name, baseline_days) VALUES(?, ?)').run(name.trim(), Number(baseline_days) || null);
  return Response.json({ id: Number(r.lastInsertRowid) });
}
