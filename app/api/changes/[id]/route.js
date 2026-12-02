import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';

export async function PATCH(req, { params }) {
  const { id } = await params;
  const b = await req.json();
  if (b.status) {
    if (!['Proposed', 'Approved', 'Deferred', 'Rejected'].includes(b.status)) return Response.json({ error: 'Bad status.' }, { status: 400 });
    db.prepare('UPDATE change_requests SET status = ? WHERE id = ?').run(b.status, id);
  }
  if (b.effort_days !== undefined) db.prepare('UPDATE change_requests SET effort_days = ? WHERE id = ?').run(Math.max(0, Number(b.effort_days) || 0), id);
  return Response.json({ ok: true });
}
export async function DELETE(req, { params }) {
  const { id } = await params;
  db.prepare('DELETE FROM change_requests WHERE id = ?').run(id);
  return Response.json({ ok: true });
}
