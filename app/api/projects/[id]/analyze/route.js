import { db } from '@/lib/db';
import { analyze } from '@/lib/ai';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(req, { params }) {
  const { id } = await params;
  const { notes } = await req.json();
  if (!notes || notes.trim().length < 30) return Response.json({ error: 'Paste at least a few sentences of notes first.' }, { status: 400 });
  const { result, warning } = await analyze(notes.slice(0, 60000));
  const { n } = db.prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS n FROM versions WHERE project_id = ?').get(id);
  db.prepare('INSERT INTO versions(project_id, version_no, notes, result, engine, req_count) VALUES(?,?,?,?,?,?)')
    .run(id, n, notes, JSON.stringify(result), result.meta.engine, result.requirements.length);
  return Response.json({ warning });
}
