import { ruleAnalyze, ruleFlags } from './rules';

const SYSTEM = `You are a senior business analyst. Turn the raw project notes into structured requirements. Use ONLY what the notes say; never invent features. Write in the same language as the notes.
Return JSON only, exactly this shape:
{"summary":"2 sentence overview",
 "requirements":[{"id":"FR-01","kind":"functional|non-functional","category":"Functional|Performance|Security|Usability|Reliability|Compatibility|Other","title":"short imperative statement","description":"one sentence","priority":"Must|Should|Could|Won't","source":"exact words copied from the notes (max 20 words)"}],
 "stories":[{"id":"US-01","reqIds":["FR-01"],"actor":"role","want":"what they want","benefit":"why","priority":"Must|Should|Could","criteria":["Given ... when ... then ..."]}],
 "flags":[{"type":"ambiguity|missing|conflict","severity":"high|medium|low","target":"FR-01 or null","quote":"exact words from the notes for ambiguity, else empty","issue":"what is unclear or missing","question":"one question to ask the client"}]}
Rules: at most 25 requirements and 20 stories (stories only for functional requirements, each with 2-4 Given/When/Then criteria including one failure case). Flag vague wording, missing edge cases (errors, permissions, empty states, limits, concurrency), conflicting statements and missing out-of-scope boundaries. At most 25 flags, most important first.`;

async function gemini(notes) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: notes }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    }),
  });
  if (!r.ok) throw new Error(`Gemini error ${r.status}: ${(await r.text()).slice(0, 160)}`);
  const j = await r.json();
  return { engine: 'gemini', model, text: (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('') };
}

async function claude(notes) {
  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 8000, system: SYSTEM, messages: [{ role: 'user', content: notes }] }),
  });
  if (!r.ok) throw new Error(`Claude error ${r.status}: ${(await r.text()).slice(0, 160)}`);
  const j = await r.json();
  return { engine: 'claude', model, text: (j.content || []).map((b) => b.text || '').join('') };
}

// make AI output safe and consistent: renumber ids, fix references
function normalize(raw) {
  const data = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  const map = {}; let f = 0, n = 0;
  const requirements = (data.requirements || []).filter((r) => r && r.title).map((r) => {
    const nonf = r.kind === 'non-functional';
    const id = `${nonf ? 'NFR' : 'FR'}-${String(nonf ? ++n : ++f).padStart(2, '0')}`;
    map[r.id] = id;
    return { id, kind: nonf ? 'non-functional' : 'functional', category: r.category || (nonf ? 'Other' : 'Functional'), title: String(r.title), description: String(r.description || ''), priority: ['Must', 'Should', 'Could', "Won't"].includes(r.priority) ? r.priority : 'Should', source: String(r.source || '') };
  });
  const stories = (data.stories || []).map((s, i) => ({
    id: `US-${String(i + 1).padStart(2, '0')}`, reqIds: (s.reqIds || []).map((x) => map[x]).filter(Boolean),
    actor: String(s.actor || 'user'), want: String(s.want || ''), benefit: String(s.benefit || ''),
    priority: ['Must', 'Should', 'Could'].includes(s.priority) ? s.priority : 'Should', criteria: (s.criteria || []).map(String),
  })).filter((s) => s.want);
  const flags = (data.flags || []).map((x) => ({
    type: ['ambiguity', 'missing', 'conflict'].includes(x.type) ? x.type : 'missing', severity: ['high', 'medium', 'low'].includes(x.severity) ? x.severity : 'medium',
    target: map[x.target] || null, quote: String(x.quote || ''), issue: String(x.issue || ''), question: String(x.question || ''), origin: 'ai', resolved: false,
  })).filter((x) => x.issue);
  if (!requirements.length) throw new Error('AI returned no requirements');
  return { summary: String(data.summary || ''), requirements, stories, flags };
}

export async function analyze(notes) {
  const provider = process.env.GEMINI_API_KEY ? gemini : process.env.ANTHROPIC_API_KEY ? claude : null;
  let result, engine = 'rules', model = '', warning = null;
  if (provider) {
    try {
      const out = await provider(notes);
      result = normalize(out.text);
      engine = out.engine; model = out.model;
      // add rule-based flags the AI did not already raise
      const have = new Set(result.flags.map((f) => f.quote.toLowerCase()).filter(Boolean));
      const extra = ruleFlags(notes).filter((f) => (f.quote ? !have.has(f.quote.toLowerCase()) : !result.flags.some((a) => a.type === 'missing' && a.issue.slice(0, 25) === f.issue.slice(0, 25))));
      result.flags.push(...extra);
    } catch (e) {
      warning = `AI step failed, showing rule-based results instead. (${e.message})`;
    }
  } else warning = 'No API key found, so this is the rule-based pass. Add GEMINI_API_KEY or ANTHROPIC_API_KEY in .env.local for full analysis.';
  if (!result) result = ruleAnalyze(notes);
  const order = { high: 0, medium: 1, low: 2 };
  result.flags.sort((a, b) => order[a.severity] - order[b.severity]);
  result.flags = result.flags.map((f, i) => ({ ...f, id: `FL-${String(i + 1).padStart(2, '0')}` }));
  result.meta = { engine, model, generatedAt: new Date().toISOString() };
  return { result, warning };
}
