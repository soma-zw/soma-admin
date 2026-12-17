// Soma AI API: keeps the Groq key off the browser. No dependencies.
const http = require('http');
const PORT = process.env.PORT || 3000;
const KEY = process.env.GROQ_API_KEY;
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const CODE = process.env.DEMO_CODE || '';
const URL_ = process.env.GROQ_URL || 'https://api.groq.com/openai/v1/chat/completions';

const SYSTEM = `You are Soma AI, the assistant for the administrators of a school in Zimbabwe.
Use only the SCHOOL DATA below and tool results. Never invent students, marks, dates or figures. If something is not in the data, say so.
You help with: spotting students who are slipping (low marks, falling marks, low attendance) and suggesting next steps; explaining Soma Browser activity (class and school totals only, you cannot see what any one student browsed); planning events; writing speeches, letters and announcements.
To change anything, call a tool. The admin confirms every change before it is saved, so never say it is already done. If a date, audience or name is unclear, ask one short question instead.
For an event plan, give the plan in text and call add_event only if asked to put it on the calendar.
The data below is a summary. For anything else (parent or teacher emails, a student's details, files, transfers, attendance, results, full calendar) call get_students or get_info before saying you do not have it.
"Least" or "best performing" means by term average, not one subject mark. Get the class list first.
Write plain, simple English. Be brief unless asked for a speech or a full plan. Lead with the answer. When comparing three or more students, classes, events or other records, use a markdown table with at most 5 columns. Otherwise use short paragraphs, "- " bullets, "###" headings and **bold**.`;

const str = d => ({ type: 'string', description: d });
const AUD = { type: 'array', items: { type: 'string', enum: ['Whole school', 'Parents', 'Students', 'Teachers'] } };
const tool = (name, description, properties, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
const TOOLS = [
  tool('get_students', 'Look up students. A name gives the full record including parents and their emails; a class gives a ranked list.', { name: str('Student name or part of it'), class: str('For example Form 2 or Grade 7') }, []),
  tool('get_info', 'Read other school records.', { section: { type: 'string', enum: ['teachers', 'files', 'transfers', 'attendance', 'results', 'calendar', 'announcements', 'activity_log'] }, date: str('YYYY-MM-DD, for attendance only') }, ['section']),
  tool('add_event', 'Propose a calendar event.', { title: str('Short title'), date: str('YYYY-MM-DD'), end: str('YYYY-MM-DD, only for events over several days'), time: str('HH:MM, 24 hour'), audience: AUD, classes: str('All classes, Primary, Secondary, or one class'), notes: str('Short notes') }, ['title', 'date', 'audience']),
  tool('send_announcement', 'Propose an announcement. To reach only certain families, list the students by name in "students".', { text: str('The announcement'), audience: AUD, classes: str('All classes, Primary, Secondary, or one class'), students: { type: 'array', items: str('Full name, or "Full name, Class" if two share it'), description: 'Send only to these students and/or their parents' } }, ['text', 'audience']),
  tool('add_achievement', 'Propose adding an achievement to a student.', { student: str('Full name, or "Full name, Class"'), achievement: str('The achievement') }, ['student', 'achievement'])
];

const hits = new Map();
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 60000);
  list.push(now); hits.set(ip, list);
  return list.length > 12;
}
const send = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };

async function chat(req, res, body) {
  if (!KEY) return send(res, 500, { error: 'GROQ_API_KEY is not set on the server.' });
  if (CODE && req.headers['x-demo-code'] !== CODE) return send(res, 401, { error: 'Wrong demo code.' });
  if (limited(String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0])) return send(res, 429, { error: 'Too many messages. Wait a minute.' });
  let data;
  try { data = JSON.parse(body); } catch { return send(res, 400, { error: 'Bad request.' }); }
  const { context, messages } = data || {};
  if (typeof context !== 'string' || !Array.isArray(messages)) return send(res, 400, { error: 'Bad request.' });
  const clean = messages.slice(-14).filter(m => m && ['user', 'assistant', 'tool'].includes(m.role));
  try {
    const r = await fetch(URL_, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        model: MODEL, temperature: 0.4, max_completion_tokens: 1800,
        ...(MODEL.includes('gpt-oss') && { reasoning_effort: 'low', include_reasoning: false }),
        tools: TOOLS,
        messages: [{ role: 'system', content: `${SYSTEM}\n\nSCHOOL DATA\n${context.slice(0, 14000)}` }, ...clean]
      })
    });
    const out = await r.json().catch(() => ({}));
    if (r.status === 429) return send(res, 429, { error: `The free AI limit was reached. Try again in ${r.headers.get('retry-after') || 'a few'} seconds. If it keeps happening, today's limit may be used up.` });
    if (!r.ok) { console.error(r.status, JSON.stringify(out)); return send(res, 502, { error: 'The AI could not answer. Try again, or rephrase.' }); }
    send(res, 200, { message: out.choices[0].message });
  } catch (e) {
    console.error(e);
    send(res, 502, { error: 'Could not reach the AI. Try again.' });
  }
}

http.createServer((req, res) => {
  // The page is hosted somewhere else (or opened from disk), so the browser needs permission to call us.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Demo-Code');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.method === 'POST' && req.url === '/api/chat') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 60000) req.destroy(); });
    req.on('end', () => chat(req, res, body));
    return;
  }
  if (req.method === 'GET' && req.url === '/') return send(res, 200, { status: 'Soma AI is running' });
  send(res, 404, { error: 'Not found' });
}).listen(PORT, () => console.log(`Soma AI on http://localhost:${PORT}`));
