import { Ball } from './models.js';
import { totals } from './cricket.js';

export async function llm(system, user) {
  const { LLM_URL, LLM_API_KEY, LLM_MODEL } = process.env;
  if (!LLM_API_KEY) return null;
  try {
    const r = await fetch(LLM_URL, {
      method: 'POST', signal: AbortSignal.timeout(4000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LLM_API_KEY}` },
      body: JSON.stringify({ model: LLM_MODEL, temperature: 0.3, max_tokens: 80,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }] })
    });
    return r.ok ? (await r.json()).choices[0].message.content.trim() : null;
  } catch { return null; }
}

const BAD = /\b(idiot|moron|stupid|bastard|asshole|fuck\w*|shit\w*|bitch|chutiya|madarchod|bhenchod|kill yourself)\b/i;
export async function isAbusive(text) {
  if (BAD.test(text)) return true;
  const v = await llm('You moderate a cricket fan chat. Reply only BLOCK for insults, hate, threats or sexual abuse in any language, otherwise ALLOW.', text);
  return /^block/i.test(v || '');
}

// The model only picks an intent. Every number comes from stored balls.
const INTENTS = ['score', 'top_scorer', 'top_bowler', 'run_rate', 'wickets', 'sixes', 'fours', 'none'];
const RULES = [['none', /\b(will|predict|who.*win|yesterday|last (match|season)|career|average|strike rate|economy)\b/i],
  ['top_scorer', /top.?scor|most runs|highest scor/i], ['top_bowler', /most wickets|top (bowler|wicket)|best bowler/i],
  ['run_rate', /run.?rate/i], ['sixes', /six/i], ['fours', /four|boundar/i], ['wickets', /wicket/i], ['score', /score|total|how many runs/i]];

export async function ask(matchId, question) {
  const refuse = "I can't answer that from this match's data.";
  let intent = RULES.find(([, re]) => re.test(question))?.[0];
  if (!intent) {
    const v = await llm(`Classify a question about the current cricket match. Reply with one of: ${INTENTS.join(', ')}. Use none if unsure or if it asks anything else.`, question);
    intent = INTENTS.includes(v?.toLowerCase()) ? v.toLowerCase() : 'none';
  }
  const last = await Ball.findOne({ matchId }).sort({ seq: -1 }).lean();
  if (intent === 'none' || !last) return refuse;
  const balls = await Ball.find({ matchId, game: last.game, innings: last.innings }).lean();
  // Questions narrowed to a player, over or team are outside these intents, so refuse.
  const names = (await Ball.distinct('batter', { matchId })).concat(await Ball.distinct('bowler', { matchId }));
  if (names.some(n => new RegExp(`\\b${n}\\b`, 'i').test(question)) || /\b(over|innings|\d+)\b|bengaluru|mumbai/i.test(question)) return refuse;
  const t = totals(balls), where = `in innings ${last.innings}`;
  const top = (key, value) => {
    const m = {};
    for (const b of balls) m[b[key]] = (m[b[key]] || 0) + value(b);
    const max = Math.max(...Object.values(m));
    return max ? [Object.keys(m).filter(k => m[k] === max).join(' and '), max] : null;
  };
  if (intent === 'top_scorer') { const x = top('batter', b => b.runs); return x ? `${x[0]}: ${x[1]} runs ${where}.` : `No batter has scored yet ${where}.`; }
  if (intent === 'top_bowler') { const x = top('bowler', b => +b.wicket); return x ? `${x[0]}: ${x[1]} wicket(s) ${where}.` : `No wickets yet ${where}.`; }
  return {
    score: `${last.score.team} are ${t.runs}/${t.wickets} after ${t.overs} overs.`,
    run_rate: `The run rate is ${t.runRate} ${where}.`,
    wickets: `${t.wickets} wicket(s) have fallen ${where}.`,
    sixes: `${balls.filter(b => b.runs === 6).length} six(es) ${where}.`,
    fours: `${balls.filter(b => b.runs === 4).length} four(s) ${where}.`
  }[intent];
}
