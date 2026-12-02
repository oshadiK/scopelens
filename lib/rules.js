// Rule-based analyzer: works with no API key, and also adds checks on top of AI output.

const VAGUE = [
  [/\b(fast|quick(ly)?|rapid(ly)?|slow|instant(ly)?|real[- ]?time)\b/gi, 'high', 'Speed is not measurable.', 'How fast exactly? Give a number (e.g. page loads in under 2 seconds with 100 users).'],
  [/\b(user[- ]friendly|easy|easily|simple|intuitive|modern|clean|beautiful)\b/gi, 'medium', 'Ease or look is subjective.', 'What would "easy" mean in a test? (e.g. a new user finishes the task in 3 minutes without help)'],
  [/\b(etc\.?|and so on|and more|and others|things like)/gi, 'high', 'Open-ended list, so the scope has no edge.', 'Can the full list be written down? Anything not listed will count as out of scope.'],
  [/\b(as needed|as required|if necessary|where appropriate|appropriate(ly)?|suitable|adequate|reasonable|sufficient)\b/gi, 'medium', 'Depends on someone\'s judgement.', 'Who decides what is appropriate, and by which rule?'],
  [/\b(flexible|scalable|robust|seamless(ly)?|efficient(ly)?|optimal|optimi[sz]ed|powerful|reliable|stable)\b/gi, 'medium', 'Quality word with no target.', 'What target proves it? (a number, a standard or a test)'],
  [/\b(some|several|many|few|lots of|a lot of|multiple)\b/gi, 'low', 'Quantity is not stated.', 'How many, at minimum and at maximum?'],
  [/\b(tbd|tbc|to be decided|not sure|maybe|probably|perhaps|might|we will see)\b/gi, 'high', 'Decision is still pending.', 'Who decides this, and by what date?'],
  [/\b(and\/or)\b/gi, 'low', 'Unclear whether "and" or "or".', 'Is it both, either one, or exactly one?'],
  [/\b(always|never|every|all users|any user|anyone)\b/gi, 'low', 'Absolute claim; exceptions are likely.', 'Are there exceptions (guests, admins, offline, old data)?'],
];

// [topic present, companion that should also be present, severity, issue, question]
const GAPS = [
  [/log ?in|sign ?in|account|register|authenticat/i, /password|reset|forgot|lock|verif|otp|2fa|sso/i, 'high', 'Login is mentioned but password reset, lockout or verification is not.', 'How do users recover a lost password, and what happens after repeated failed logins?'],
  [/admin|manager|staff|customer|teacher|student|role|owner/i, /permission|access|authori[sz]|can only|cannot|restrict|role/i, 'high', 'Several user types are mentioned but nobody\'s permissions are defined.', 'What can each user type see and do? Who can delete or approve things?'],
  [/pay|invoice|checkout|billing|price|fee/i, /refund|declin|fail|currency|receipt|tax|vat|partial/i, 'high', 'Money is involved but failures, refunds or receipts are not covered.', 'What happens when a payment fails or must be refunded? Which currencies and taxes apply?'],
  [/upload|attachment|image|photo|document|pdf/i, /size|format|type|limit|virus|extension/i, 'medium', 'Uploads are mentioned without size or format limits.', 'Which file types and maximum size are allowed?'],
  [/search|filter|list|table/i, /empty|no result|sort|paginat|page size/i, 'low', 'Lists or search have no empty state, sorting or paging rules.', 'What shows when there are no results, and how are long lists sorted and paged?'],
  [/notif|e-?mail|sms|alert|remind/i, /opt[- ]?out|retry|template|fail|unsubscribe|language/i, 'medium', 'Notifications are mentioned without failure handling or opt-out.', 'What if the message cannot be sent? Can users turn notifications off?'],
  [/report|export|dashboard|analytics/i, /format|date range|filter|schedule|permission|csv|excel|pdf/i, 'medium', 'Reports are mentioned without format, period or access rules.', 'Which format, which date ranges, and who may see them?'],
  [/delete|remove|cancel/i, /undo|archive|soft|confirm|retention|restore|recover/i, 'medium', 'Deleting is mentioned without confirmation, undo or retention.', 'Is deletion permanent? Can it be undone, and is a confirmation needed?'],
  [/integrat|third[- ]party|api|sync|import/i, /timeout|retry|rate limit|fail|down|error|credential/i, 'medium', 'An outside system is involved but its failure is not considered.', 'What should happen when the other system is down or returns an error?'],
  [/concurrent|simultaneous|multi[- ]user|at the same time|edit/i, /conflict|lock|overwrite|concurren|version/i, 'medium', 'More than one person may edit at once, with no conflict rule.', 'If two people change the same record, who wins?'],
  [/form|enter|input|submit|fill/i, /validat|required|invalid|error|mandatory/i, 'medium', 'Data entry is mentioned without validation rules.', 'Which fields are mandatory, and what counts as a valid value?'],
  [/mobile|phone|app\b|tablet/i, /offline|android|ios|screen|responsive|browser|device/i, 'low', 'Mobile use is mentioned without devices or offline behaviour.', 'Which devices and OS versions, and must it work offline?'],
];
const GLOBAL = [
  [/./, /out of scope|not included|excluded|won'?t|will not|phase 2|later phase/i, 'high', 'No "out of scope" list. This is the easiest place for scope creep to start.', 'What is clearly NOT included in this project? Write it down and have the client agree.'],
  [/./, /\b\d+\s*(ms|sec|second|minute|min|user|%|gb|mb|day)/i, 'medium', 'No measurable targets (time, users, size) anywhere.', 'What numbers define "good enough" for speed, number of users and uptime?'],
  [/./, /error|fail|invalid|exception|wrong|unavailable/i, 'medium', 'No error handling is described.', 'What should users see when something goes wrong?'],
  [/./, /accessib|wcag|screen reader|font size|colou?r blind/i, 'low', 'Accessibility is not mentioned.', 'Are there accessibility needs (large text, screen readers, Sinhala/Tamil support)?'],
  [/./, /backup|restore|retention|recover/i, 'low', 'Backup and data retention are not mentioned.', 'How often is data backed up and how long is it kept?'],
  [/./, /accept|success|done when|definition of done|sign[- ]off|approved by/i, 'medium', 'No success or acceptance criteria for the project as a whole.', 'Who signs off, and what must be true for the client to call it finished?'],
];

const CUE = /\b(must|shall|should|need(s)?|want(s)?|require[sd]?|has to|have to|will|can|could|able to|allow(s)?|support(s)?|wish)\b/i;
const NFR = [
  ['Performance', /\b(fast|quick|second|speed|load|concurrent|simultaneous|response time|performance|real[- ]?time)\b/i],
  ['Security', /secur|encrypt|privacy|gdpr|permission|access control|2fa|audit/i],
  ['Reliability', /uptime|availab|backup|reliab|recover|24\/7|crash/i],
  ['Usability', /user[- ]friendly|easy to use|intuitive|accessib|sinhala|tamil|language|responsive design/i],
  ['Compatibility', /browser|android|ios|windows|device|mobile/i],
];
const ROLE = /\b(admin(istrator)?|manager|customer|client|teacher|student|staff|cashier|doctor|patient|owner|employee|member|supplier|driver|guest|receptionist|user)s?\b/i;

const uid = (p, n) => `${p}-${String(n).padStart(2, '0')}`;

export function ruleFlags(notes) {
  const flags = [];
  const seen = new Set();
  for (const [re, severity, issue, question] of VAGUE) {
    let count = 0;
    for (const m of notes.matchAll(re)) {
      const key = m[0].toLowerCase() + issue;
      if (seen.has(key) || count >= 3) continue;
      seen.add(key); count++;
      flags.push({ type: 'ambiguity', severity, target: null, quote: m[0], issue: `"${m[0]}": ${issue}`, question, origin: 'rule', resolved: false });
    }
  }
  for (const [topic, companion, severity, issue, question] of [...GAPS, ...GLOBAL]) {
    if (topic.test(notes) && !companion.test(notes)) {
      flags.push({ type: 'missing', severity, target: null, quote: '', issue, question, origin: 'rule', resolved: false });
    }
  }
  return flags;
}

export function ruleAnalyze(notes) {
  const lines = notes.split(/\n+|(?<=[.!?])\s+/).map((s) => s.replace(/^[\s\-*•\d.)]+/, '').trim()).filter((s) => s.length >= 18 && CUE.test(s)).slice(0, 30);
  const requirements = [], stories = [];
  let fr = 0, nfr = 0;
  for (const s of lines) {
    const cat = NFR.find(([, re]) => re.test(s));
    const priority = /\b(must|shall|need|require|has to|have to|critical|essential)/i.test(s) ? 'Must' : /\b(could|nice|optional|maybe|wish)\b/i.test(s) ? 'Could' : 'Should';
    const title = s.length > 110 ? s.slice(0, 107) + '...' : s;
    const id = cat ? uid('NFR', ++nfr) : uid('FR', ++fr);
    requirements.push({ id, kind: cat ? 'non-functional' : 'functional', category: cat ? cat[0] : 'Functional', title, description: s, priority, source: s.slice(0, 120) });
    if (!cat) {
      const actor = (s.match(ROLE)?.[0] || 'user').toLowerCase().replace(/s$/, '');
      const want = title.replace(/^(the\s+)?(system|app|application|website|platform)\s+(must|should|shall|will|needs? to|has to|can|could)\s+(be able to\s+)?/i, '').replace(/^(we|i|they|users?|customers?|clients?)\s+(want|need|wish|would like)s?\s+(to\s+)?/i, '').replace(/\.$/, '');
      stories.push({ id: uid('US', stories.length + 1), reqIds: [id], actor, want, benefit: '', priority,
        criteria: [`Given the ${actor} can reach this feature, when they ${want.charAt(0).toLowerCase() + want.slice(1)}, then the system completes it and confirms the result.`, `Given missing or invalid input, when the ${actor} tries this, then the system shows a clear error and changes nothing.`] });
    }
  }
  return { summary: requirements.length ? `Rule-based pass found ${requirements.length} requirement-like statements. Add an API key for deeper analysis.` : 'No requirement-like sentences found. Try writing full sentences such as "The system must ...".', requirements, stories, flags: ruleFlags(notes) };
}
