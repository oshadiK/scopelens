import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';

export async function GET(req, { params }) {
  const { id } = await params;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!project) return Response.json({ error: 'Project not found.' }, { status: 404 });
  const versions = db.prepare('SELECT id, version_no, engine, req_count, created_at FROM versions WHERE project_id = ? ORDER BY version_no DESC').all(id);
  const wanted = new URL(req.url).searchParams.get('v') || versions[0]?.id;
  const row = wanted ? db.prepare('SELECT * FROM versions WHERE id = ? AND project_id = ?').get(wanted, id) : null;
  const prev = row ? db.prepare('SELECT result FROM versions WHERE project_id = ? AND version_no = ?').get(id, row.version_no - 1) : null;
  return Response.json({
    project, versions,
    version: row && { ...row, result: JSON.parse(row.result) },
    prev: prev ? JSON.parse(prev.result) : null,
    baselineCount: versions.length ? versions[versions.length - 1].req_count : 0,
    currentCount: versions.length ? versions[0].req_count : 0,
    changes: db.prepare('SELECT * FROM change_requests WHERE project_id = ? ORDER BY id DESC').all(id),
  });
}
export async function PATCH(req, { params }) {
  const { id } = await params;
  const { baseline_days } = await req.json();
  db.prepare('UPDATE projects SET baseline_days = ? WHERE id = ?').run(Number(baseline_days) || null, id);
  return Response.json({ ok: true });
}
export async function DELETE(req, { params }) {
  const { id } = await params;
  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  return Response.json({ ok: true });
}
