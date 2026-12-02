import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';

export async function POST(req, { params }) {
  const { id } = await params;
  const b = await req.json();
  if (!b.title?.trim()) return Response.json({ error: 'Give the change request a title.' }, { status: 400 });
  db.prepare('INSERT INTO change_requests(project_id, title, description, requested_by, type, effort_days) VALUES(?,?,?,?,?,?)')
    .run(id, b.title.trim(), b.description || '', b.requested_by || '', b.type || 'New feature', Number(b.effort_days) || 0);
  return Response.json({ ok: true });
}
