import { useEffect, useState } from 'react';
import { api } from './api.js';

const Table = ({ head, rows }) => <div className="scroll"><table>
  <thead><tr>{head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
  <tbody>{rows.map((r, row) => <tr key={row}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
</table></div>;

export default function Scorecard({ tick }) {
  const [card, setCard] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/matches/demo/scorecard').then(d => { setCard(d.innings); setError(''); }).catch(e => setError(e.message));
  }, [tick]);

  if (!card) return <p>{error || 'Loading scorecard…'}</p>;
  if (!card.length) return <p>No balls yet.</p>;
  return card.map(n => <article key={n.innings}>
    <h2>{n.team}: {n.runs}/{n.wickets} ({n.overs})</h2>
    <p>Run rate {n.runRate}, extras {n.extras}</p>
    <Table head={['Batter', 'R', 'B', '4s', '6s', 'SR']} rows={n.batters.map(p =>
      [<>{p.name}<small>{p.out ?? 'not out'}</small></>, p.runs, p.balls, p.fours, p.sixes, p.strikeRate])} />
    <Table head={['Bowler', 'O', 'R', 'W', 'Econ']} rows={n.bowlers.map(p => [p.name, p.overs, p.runs, p.wickets, p.economy])} />
    <h3>Over by over</h3>
    <ul>{n.overList.map(o => <li key={o.over}><b>Over {o.over}</b> {o.bowler}, {o.runs} runs<br />{o.balls.join('  ·  ')}</li>)}</ul>
  </article>);
}
