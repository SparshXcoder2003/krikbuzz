import { Ball, Prediction } from './models.js';
import { nextBall, template, bucketOf, points, TEAMS } from './cricket.js';
import { broadcast, watching } from './hub.js';
import { llm } from './ai.js';

export const NAME = `${TEAMS[0].name} vs ${TEAMS[1].name}`;
export const latest = matchId => Ball.findOne({ matchId }, '-_id').sort({ seq: -1 }).lean();
let chain = Promise.resolve(); // one delivery at a time keeps seq in order
export const bowl = matchId => (chain = chain.catch(() => {}).then(async () => {
  const last = await latest(matchId);
  const balls = last ? await Ball.find({ matchId, game: last.game }).sort({ seq: 1 }).lean() : [];
  const { ball, overDone, overRuns } = nextBall(balls, last?.game ?? 1);
  const doc = { ...ball, matchId, seq: (last?.seq ?? 0) + 1, commentary: template(ball) };
  await Ball.create(doc);
  broadcast(matchId, { type: 'ball', ...doc });
  if (overDone) {
    const actual = bucketOf(overRuns);
    const preds = await Prediction.find({ matchId, game: ball.game, innings: ball.innings, over: ball.over });
    for (const p of preds) { p.points = points(p.bucket, actual); await p.save(); }
    broadcast(matchId, { type: 'leaderboard' });
  }
  if (watching(matchId)) commentate(doc); // not awaited: never blocks the feed
  return doc;
}));
async function commentate({ matchId, seq, batter, bowler, runs, extra, total, wicket }) {
  const line = await llm('Write one short cricket commentary line using only the given ball data. Do not add facts, scores or numbers.',
    JSON.stringify({ batter, bowler, runs, extra, total, wicket }));
  if (!line) return;
  await Ball.updateOne({ matchId, seq }, { commentary: line });
  broadcast(matchId, { type: 'commentary', seq, commentary: line });
}
