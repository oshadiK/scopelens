'use client';
import { useCallback, useEffect, useState } from 'react';
import { diffReqs } from '@/lib/diff';

const api = async (url, opts) => {
  const r = await fetch(url, opts && { method: opts.method, headers: { 'Content-Type': 'application/json' }, body: opts.body && JSON.stringify(opts.body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
};

const SAMPLE = `Client meeting: Green Leaf Clinic booking system

The clinic wants a website where patients can book appointments easily. Patients must be able to log in and see their upcoming visits. The receptionist should be able to manage the doctors' schedules and cancel bookings if necessary.

The system should be fast and work on mobile phones. We will send reminders to patients before the visit, probably by SMS. Doctors need a daily report with the patient list, etc.

Payment for the consultation can be done online or at the clinic. The admin must be able to add new doctors. The clinic may want Sinhala and Tamil later. Everything should be very user-friendly.`;

const TABS = [['notes', 'Notes'], ['reqs', 'Requirements'], ['stories', 'User stories'], ['gaps', 'Gaps & questions'], ['scope', 'Scope & changes'], ['versions', 'Versions']];

function Marked({ text, flags, onPick }) {
  const low = text.toLowerCase(), ranges = [];
  flags.filter((f) => f.type === 'ambiguity' && f.quote).forEach((f) => {
    const q = f.quote.toLowerCase();
    let from = 0, i;
    while ((i = low.indexOf(q, from)) >= 0) {
      if (!ranges.some((r) => i < r.e && i + q.length > r.s)) { ranges.push({ s: i, e: i + q.length, f }); break; }
      from = i + 1;
    }
  });
  ranges.sort((a, b) => a.s - b.s);
  const out = []; let p = 0;
  ranges.forEach((r, k) => {
    out.push(text.slice(p, r.s));
    out.push(<mark key={k} className={`amb ${r.f.severity}`} title={r.f.issue} onClick={onPick}>{text.slice(r.s, r.e)}</mark>);
    p = r.e;
  });
  out.push(text.slice(p));
  return <div className="marked">{out}</div>;
}

export default function App() {
  const [projects, setProjects] = useState([]);
  const [pid, setPid] = useState(null);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('notes');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [np, setNp] = useState({ name: '', days: '' });
  const [filter, setFilter] = useState('all');
  const [cr, setCr] = useState({ title: '', description: '', requested_by: '', type: 'New feature', effort_days: '' });

  const fail = (e) => setMsg({ err: e.message });
  const loadList = useCallback(() => api('/api/projects').then(setProjects).catch(fail), []);
  const refresh = useCallback((id, v) => api(`/api/projects/${id}${v ? `?v=${v}` : ''}`).then((d) => { setData(d); return d; }).catch(fail), []);

  useEffect(() => { loadList(); }, [loadList]);

  const open = async (id) => {
    setPid(id); setTab('notes'); setMsg(null); setData(null);
    const d = await refresh(id);
    setNotes(d?.version?.notes || '');
  };
  const createProject = async () => {
    try {
      const r = await api('/api/projects', { method: 'POST', body: { name: np.name, baseline_days: np.days } });
      setNp({ name: '', days: '' }); await loadList(); open(r.id);
    } catch (e) { fail(e); }
  };
  const analyze = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await api(`/api/projects/${pid}/analyze`, { method: 'POST', body: { notes } });
      await refresh(pid); await loadList();
      setMsg(r.warning ? { warn: r.warning } : null);
      setTab('reqs');
    } catch (e) { fail(e); }
    setBusy(false);
  };
  const removeProject = async () => {
    if (!confirm('Delete this project and all its versions?')) return;
    await api(`/api/projects/${pid}`, { method: 'DELETE' });
    setPid(null); setData(null); loadList();
  };
  const pickVersion = async (v) => { const d = await refresh(pid, v); setNotes(d?.version?.notes || ''); };
  const addCr = async () => {
    try { await api(`/api/projects/${pid}/changes`, { method: 'POST', body: cr }); setCr({ ...cr, title: '', description: '', effort_days: '' }); refresh(pid, data?.version?.id); }
    catch (e) { fail(e); }
  };
  const patchCr = async (id, body) => { await api(`/api/changes/${id}`, { method: 'PATCH', body }); refresh(pid, data?.version?.id); };
  const delCr = async (id) => { await api(`/api/changes/${id}`, { method: 'DELETE' }); refresh(pid, data?.version?.id); };
  const setBaseline = async (days) => { await api(`/api/projects/${pid}`, { method: 'PATCH', body: { baseline_days: days } }); refresh(pid, data?.version?.id); };

  const res = data?.version?.result;
  const flags = res?.flags || [];
  const reqs = res?.requirements || [];

  /* scope numbers */
  const base = data?.project?.baseline_days || 0;
  const approved = (data?.changes || []).filter((c) => c.status === 'Approved').reduce((n, c) => n + c.effort_days, 0);
  const pending = (data?.changes || []).filter((c) => c.status === 'Proposed').reduce((n, c) => n + c.effort_days, 0);
  const slip = base ? (approved / base) * 100 : 0;
  const bc = data?.baselineCount || 0, cc = data?.currentCount || 0;
  const growth = bc ? ((cc - bc) / bc) * 100 : 0;
  const level = Math.max(slip, growth);
  const state = level > 25 ? 'over' : level > 10 ? 'watch' : 'good';

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><span className="lens" />ScopeLens</div>
        <div>
          <h3>Projects</h3>
          <ul className="plist">
            {projects.map((p) => <li key={p.id} className={p.id === pid ? 'on' : ''}><button onClick={() => open(p.id)}>{p.name}</button></li>)}
          </ul>
          {!projects.length && <p style={{ fontSize: 14, color: '#9FBDB7' }}>No projects yet.</p>}
        </div>
        <div className="newp">
          <h3>New project</h3>
          <input aria-label="Project name" placeholder="Project name" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
          <input aria-label="Planned days" type="number" min="0" placeholder="Planned days (optional)" value={np.days} onChange={(e) => setNp({ ...np, days: e.target.value })} />
          <button className="btn" onClick={createProject}>Create project</button>
        </div>
      </aside>

      <main className="main">
        {!pid && (
          <div className="empty">
            <h2>Turn messy client notes into a clear scope.</h2>
            <p>Paste meeting notes, get requirements, user stories and acceptance criteria. Vague wording and missing edge cases are underlined for you. Then log every change request and see how much it moves your schedule.</p>
            <p>Start by creating a project on the left.</p>
            {msg?.err && <div className="note err">{msg.err}</div>}
          </div>
        )}

        {pid && data && (
          <>
            <div className="top">
              <div>
                <h1>{data.project.name}</h1>
                <p className="sub">{data.version ? `Version ${data.version.version_no} of ${data.versions.length}, analysed by ${data.version.engine === 'rules' ? 'rule-based checks' : data.version.engine}` : 'No analysis yet'}</p>
              </div>
              <button className="btn sm" onClick={removeProject}>Delete project</button>
            </div>

            <nav className="tabs" role="tablist">
              {TABS.map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                  {label}
                  {k === 'reqs' && res && <span className="n">{reqs.length}</span>}
                  {k === 'stories' && res && <span className="n">{res.stories.length}</span>}
                  {k === 'gaps' && res && <span className="n">{flags.length}</span>}
                </button>
              ))}
            </nav>

            {msg?.err && <div className="note err" role="alert">{msg.err}</div>}
            {msg?.warn && <div className="note warn">{msg.warn}</div>}

            {tab === 'notes' && (
              <>
                <textarea aria-label="Project notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Paste meeting notes, interview answers or an email from the client..." />
                <div className="row">
                  <button className="btn pri" onClick={analyze} disabled={busy || notes.trim().length < 30}>{busy ? 'Analysing...' : data.version ? 'Analyse as new version' : 'Analyse notes'}</button>
                  {!notes && <button className="btn" onClick={() => setNotes(SAMPLE)}>Load sample notes</button>}
                  <span className="hint">Each analysis is saved as a new version.</span>
                </div>
                {data.version && flags.some((f) => f.quote) && (
                  <>
                    <p className="marklabel">Marked-up notes (version {data.version.version_no}). Click an underline to see the question.</p>
                    <Marked text={data.version.notes} flags={flags} onPick={() => setTab('gaps')} />
                  </>
                )}
              </>
            )}

            {tab !== 'notes' && tab !== 'scope' && !res && <div className="empty"><h2>Nothing to show yet.</h2><p>Analyse some notes in the Notes tab first.</p></div>}

            {tab === 'reqs' && res && (
              <>
                {res.summary && <p style={{ maxWidth: 680, marginTop: 0 }}>{res.summary}</p>}
                {['functional', 'non-functional'].map((kind) => (
                  <section className="sec" key={kind}>
                    <h2>{kind === 'functional' ? 'Functional' : 'Non-functional'}<small>{reqs.filter((r) => r.kind === kind).length}</small></h2>
                    {reqs.filter((r) => r.kind === kind).map((r) => (
                      <div className="item" key={r.id}>
                        <span className="id">{r.id}</span>
                        <div>
                          <h3>{r.title}</h3>
                          {r.source && <p className="src">&ldquo;{r.source}&rdquo;</p>}
                          <div className="chips">
                            <span className={`chip ${r.priority}`}>{r.priority}</span>
                            {kind === 'non-functional' && <span className="chip">{r.category}</span>}
                            {flags.filter((f) => f.target === r.id).map((f) => <span key={f.id} className={`chip ${f.severity}`}>{f.type === 'missing' ? 'gap' : f.type}</span>)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </section>
                ))}
              </>
            )}

            {tab === 'stories' && res && (
              <section className="sec">
                {res.stories.map((s) => (
                  <div className="item story" key={s.id}>
                    <span className="id">{s.id}</span>
                    <div>
                      <p className="s">As a <b>{s.actor}</b>, I want to <b>{s.want}</b>{s.benefit ? <> so that <b>{s.benefit}</b></> : <span style={{ color: 'var(--muted)' }}> (benefit not stated, ask the client why)</span>}.</p>
                      <ul className="crit">{s.criteria.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      <div className="chips"><span className={`chip ${s.priority}`}>{s.priority}</span>{s.reqIds.map((x) => <span key={x} className="chip">{x}</span>)}</div>
                    </div>
                  </div>
                ))}
                {!res.stories.length && <p>No user stories were produced from these notes.</p>}
              </section>
            )}

            {tab === 'gaps' && res && (
              <>
                <div className="filters">
                  {[['all', 'All'], ['ambiguity', 'Unclear wording'], ['missing', 'Missing cases'], ['conflict', 'Conflicts']].map(([k, l]) => (
                    <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
                  ))}
                </div>
                {flags.filter((f) => filter === 'all' || f.type === filter).map((f) => (
                  <div className={`flag ${f.severity}`} key={f.id}>
                    <div className="chips" style={{ marginTop: 0 }}>
                      <span className={`chip ${f.severity}`}>{f.severity}</span>
                      <span className="chip">{f.type === 'ambiguity' ? 'unclear' : f.type}</span>
                      {f.target && <span className="chip">{f.target}</span>}
                    </div>
                    <p style={{ margin: '8px 0 0', fontWeight: 600 }}>{f.issue}</p>
                    <p className="q"><b>Ask the client:</b> {f.question}</p>
                  </div>
                ))}
                {!flags.length && <p>No gaps found. That is rare, so double-check the notes are complete.</p>}
              </>
            )}

            {tab === 'scope' && (
              <>
                <div className="meters">
                  <div className="meter">
                    <h3>Requirements</h3>
                    <div className="big">{bc} to {cc} <small style={{ fontSize: 16, color: 'var(--muted)' }}>({growth >= 0 ? '+' : ''}{growth.toFixed(0)}%)</small></div>
                    <div className="bar"><i className="a" style={{ width: `${Math.min(100, bc && (bc / Math.max(bc, cc)) * 100)}%` }} /></div>
                    <span className="sub">First version vs latest version</span>
                  </div>
                  <div className="meter">
                    <h3>Schedule</h3>
                    {base ? (
                      <>
                        <div className="big">+{approved} days <small style={{ fontSize: 16, color: 'var(--muted)' }}>({slip.toFixed(0)}% of {base})</small></div>
                        <div className="bar"><i className="a" style={{ width: `${Math.min(100, slip)}%` }} /><i className="p" style={{ width: `${Math.min(100 - Math.min(100, slip), (pending / base) * 100)}%` }} /></div>
                        <span className="sub">Approved changes{pending ? `, plus ${pending} days still waiting for a decision (striped)` : ''}</span>
                      </>
                    ) : (
                      <>
                        <p style={{ margin: '4px 0' }}>Set the planned project length to track slip.</p>
                        <input className="inline" style={{ width: 140 }} type="number" min="1" placeholder="Planned days" onBlur={(e) => e.target.value && setBaseline(e.target.value)} />
                      </>
                    )}
                  </div>
                </div>
                {(bc > 0 || base > 0) && <div className={`status ${state}`}>{state === 'good' ? 'Scope is under control (under 10% growth).' : state === 'watch' ? 'Watch closely: scope has grown 10-25%. Agree what moves out before adding more.' : 'Scope creep: growth is over 25%. Renegotiate time, budget or content with the client.'}</div>}

                <section className="sec">
                  <h2>Log a change request</h2>
                  <div className="form">
                    <input aria-label="Title" placeholder="What is being asked?" value={cr.title} onChange={(e) => setCr({ ...cr, title: e.target.value })} />
                    <input aria-label="Requested by" placeholder="Requested by" value={cr.requested_by} onChange={(e) => setCr({ ...cr, requested_by: e.target.value })} />
                    <select aria-label="Type" value={cr.type} onChange={(e) => setCr({ ...cr, type: e.target.value })}>
                      {['New feature', 'Change existing', 'Remove feature', 'Clarification'].map((t) => <option key={t}>{t}</option>)}
                    </select>
                    <input aria-label="Extra days" type="number" min="0" step="0.5" placeholder="Extra days" value={cr.effort_days} onChange={(e) => setCr({ ...cr, effort_days: e.target.value })} />
                    <textarea aria-label="Details" placeholder="Details, and which requirements it touches" value={cr.description} onChange={(e) => setCr({ ...cr, description: e.target.value })} />
                  </div>
                  <button className="btn pri" onClick={addCr}>Add change request</button>
                </section>

                <section className="sec">
                  <h2>Change log<small>{data.changes.length}</small></h2>
                  {data.changes.map((c) => (
                    <div className="cr" key={c.id}>
                      <div className="h"><b>{c.title}</b><span className="chip">{c.type}</span></div>
                      {(c.description || c.requested_by) && <p>{c.description}{c.requested_by && <em> Requested by {c.requested_by}.</em>}</p>}
                      <div className="ctl">
                        {['Proposed', 'Approved', 'Deferred', 'Rejected'].map((s) => <button key={s} className={`btn sm ${c.status === s ? 'on' : ''}`} onClick={() => patchCr(c.id, { status: s })}>{s}</button>)}
                        <label style={{ marginLeft: 8, fontSize: 14 }}>Extra days <input className="inline" type="number" min="0" step="0.5" defaultValue={c.effort_days} onBlur={(e) => patchCr(c.id, { effort_days: e.target.value })} /></label>
                        <button className="btn sm" onClick={() => delCr(c.id)}>Delete</button>
                      </div>
                    </div>
                  ))}
                  {!data.changes.length && <p style={{ color: 'var(--muted)' }}>No change requests yet. Log every new ask, even small ones.</p>}
                </section>
              </>
            )}

            {tab === 'versions' && res && (() => {
              const d = diffReqs(data.prev?.requirements, reqs);
              return (
                <>
                  <div className="vers">
                    {data.versions.map((v) => (
                      <button key={v.id} className={v.id === data.version.id ? 'on' : ''} onClick={() => pickVersion(v.id)}>
                        <b>Version {v.version_no}</b><span>{v.req_count} requirements</span><span style={{ color: 'var(--muted)' }}>{v.engine}, {v.created_at}</span>
                      </button>
                    ))}
                  </div>
                  <h2 style={{ fontSize: 22, margin: '24px 0 4px' }}>What changed in version {data.version.version_no}</h2>
                  {!data.prev ? <p>This is the first version, so there is nothing to compare.</p> : (
                    <>
                      <p className="diffh add">Added ({d.added.length})</p>{d.added.map((r) => <div key={r.id} className="add">+ {r.title}</div>)}
                      <p className="diffh">Changed ({d.changed.length})</p>{d.changed.map((c) => <div key={c.to.id}>~ {c.from.title} <b>to</b> {c.to.title}</div>)}
                      <p className="diffh" style={{ color: 'var(--red)' }}>Removed ({d.removed.length})</p>{d.removed.map((r) => <div key={r.id} className="rem">- {r.title}</div>)}
                    </>
                  )}
                </>
              );
            })()}
          </>
        )}
      </main>
    </div>
  );
}
