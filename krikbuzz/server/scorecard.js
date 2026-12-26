
import { totals, TEAMS } from './cricket.js';

export function scorecard(balls) {
  return [1, 2].flatMap(n => {
    const list = balls.filter(b => b.innings === n);
    if (!list.length) return [];
    const batters = new Map(), bowlers = new Map(), overs = new Map();
    for (const b of list) {
      const bat = batters.get(b.batter) ?? { name: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0, out: null };
      bat.runs += b.runs;
      if (b.extra !== 'wide') bat.balls++;
      if (b.runs === 4) bat.fours++;
      if (b.runs === 6) bat.sixes++;
      if (b.wicket) bat.out = `b ${b.bowler}`;
      batters.set(b.batter, bat);
      const bowl = bowlers.get(b.bowler) ?? { name: b.bowler, legal: 0, runs: 0, wickets: 0 };
      if (!b.extra) bowl.legal++;
      bowl.runs += b.total;
      if (b.wicket) bowl.wickets++;
      bowlers.set(b.bowler, bowl);
      const over = overs.get(b.over) ?? { over: b.over, bowler: b.bowler, runs: 0, balls: [] };
      over.runs += b.total;
      over.balls.push(b.wicket ? 'W' : b.extra ? (b.extra === 'wide' ? 'Wd' : 'Nb') : String(b.runs));
      overs.set(b.over, over);
    }
    return [{
      innings: n, team: TEAMS[n - 1].name, ...totals(list),
      extras: list.reduce((a, b) => a + b.total - b.runs, 0),
      batters: [...batters.values()].map(p => ({ ...p, strikeRate: p.balls ? +(p.runs * 100 / p.balls).toFixed(1) : 0 })),
      bowlers: [...bowlers.values()].map(p => ({ ...p, overs: `${Math.floor(p.legal / 6)}.${p.legal % 6}`,
        economy: p.legal ? +(p.runs * 6 / p.legal).toFixed(2) : 0 })),
      overList: [...overs.values()].reverse()
    }];
  });
}