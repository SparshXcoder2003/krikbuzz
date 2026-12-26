// Pure cricket rules: no database, easy to test.
export const TEAMS = [
  { name: 'Bengaluru Blasters', players: ['Arjun','Kiran','Dev','Rohan','Sameer','Vikram','Nikhil','Farhan','Joel','Manu','Tarun'] },
  { name: 'Mumbai Mariners', players: ['Ishaan','Yash','Pranav','Aditya','Karan','Sahil','Neel','Harsh','Imran','Ravi','Om'] }
];
export const bucketOf = r => r <= 5 ? '0-5' : r <= 10 ? '6-10' : '11+';
export const BUCKETS = ['0-5', '6-10', '11+'];
export const points = (guess, actual) => [10, 3, 0][Math.abs(BUCKETS.indexOf(guess) - BUCKETS.indexOf(actual))];
export const totals = balls => {
  const runs = balls.reduce((a, b) => a + b.total, 0);
  const wickets = balls.filter(b => b.wicket).length;
  const legal = balls.filter(b => !b.extra).length;
  return { runs, wickets, legal, overs: `${Math.floor(legal / 6)}.${legal % 6}`, runRate: legal ? +(runs * 6 / legal).toFixed(2) : 0 };
};
export const inningsOver = (balls, target) => {
  const t = totals(balls);
  return t.legal >= 120 || t.wickets >= 10 || (target != null && t.runs >= target);
};
// balls = every ball of the current game, in seq order
export function nextBall(balls, game = 1, rand = Math.random) {
  let innings = balls.at(-1)?.innings ?? 1;
  const first = balls.filter(b => b.innings === 1);
  const target = () => innings === 2 ? totals(first).runs + 1 : null;
  if (balls.length && inningsOver(balls.filter(b => b.innings === innings), target())) {
    if (innings === 1) innings = 2; else { game++; innings = 1; balls = []; }
  }
  const mine = balls.filter(b => b.innings === innings);
  const bat = TEAMS[innings - 1].players, field = TEAMS[2 - innings].players;
  let striker = 0, other = 1, next = 2, legal = 0;
  for (const b of mine) {
    if (b.wicket) striker = next++;
    else if ((b.extra ? b.total - 1 : b.runs) % 2) [striker, other] = [other, striker];
    if (!b.extra && ++legal % 6 === 0) [striker, other] = [other, striker];
  }
  const r = rand();
  const extra = r < 0.03 ? 'wide' : r < 0.05 ? 'noball' : null;
  const wicket = !extra && rand() < 0.05;
  const runs = extra || wicket ? 0 : [0,0,0,1,1,1,1,2,2,3,4,4,6][Math.floor(rand() * 13)];
  const over = Math.floor(legal / 6) + 1;
  const ball = { game, innings, over, ball: legal % 6 + 1, batter: bat[striker], bowler: field[10 - (over - 1) % 5],
    runs, extra, total: runs + (extra ? 1 : 0), wicket };
  const all = [...mine, ball];
  const goal = innings === 2 ? totals(first).runs + 1 : null;
  const done = inningsOver(all, goal);
  const t = totals(all);
  ball.score = { game, innings, team: TEAMS[innings - 1].name, runs: t.runs, wickets: t.wickets, overs: t.overs, runRate: t.runRate, target: goal,
    next: done ? { game: innings === 2 ? game + 1 : game, innings: innings === 1 ? 2 : 1, over: 1 } : { game, innings, over: over + 1 } };
  return { ball, overDone: done || (!extra && t.legal % 6 === 0), overRuns: all.filter(b => b.over === over).reduce((a, b) => a + b.total, 0) };
}
export const template = b => `${b.over - 1}.${b.ball} ${b.bowler} to ${b.batter}: ` +
  (b.wicket ? 'OUT!' : b.extra ? `${b.extra}, ${b.total} run(s).` : b.runs === 6 ? 'SIX!' : b.runs === 4 ? 'FOUR!' : b.runs ? `${b.runs} run(s).` : 'no run.');
