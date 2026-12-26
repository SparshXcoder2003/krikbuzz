import { useEffect, useState } from 'react';
import { api } from './api.js';

const TEXT = { 10: ['🎯', 'Nailed it!'], 3: ['🤏', 'So close!'], 0: ['🫠', 'Not this time'] };

export default function Result({ token, tick }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!token) return setResult(null);
    api('/api/matches/demo/predictions/me', null, token).then(({ result: r }) => {
      if (!r || localStorage.getItem('kb-seen') === r._id) return;
      localStorage.setItem('kb-seen', r._id);
      setResult(r);
    }).catch(() => {});
  }, [token, tick]);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 6000);
    return () => clearTimeout(timer);
  }, [result]);

  return <div aria-live="assertive">{result && <>
    {result.points === 10 && <div className="confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) =>
      <i key={i} style={{ left: `${i * 4.2}%`, animationDelay: `${(i % 6) * 0.15}s` }}>{['🎉', '✨', '🏏', '💜'][i % 4]}</i>)}</div>}
    <button className={`result p${result.points}`} onClick={() => setResult(null)}>
      <span>{TEXT[result.points][0]}</span><strong>{TEXT[result.points][1]}</strong>
      Over {result.over}, your pick {result.bucket}: +{result.points} points
    </button>
  </>}</div>;
}
