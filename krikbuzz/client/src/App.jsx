import { useEffect, useRef, useState } from 'react';
import Auth from './Auth.jsx';
import Result from './Result.jsx';
import Scorecard from './Scorecard.jsx';
import Forgot from './Forgot.jsx';
import { Avatar, PhotoPicker } from './Photo.jsx';
import { api } from './api.js';

const base = '/api/matches/demo';
export default function App() {
  const [session, setSession] = useState(() => JSON.parse(localStorage.getItem('kb') || 'null'));
  const [balls, setBalls] = useState([]), [chat, setChat] = useState([]), [board, setBoard] = useState(null);
  const [status, setStatus] = useState('Loading the match…'), [tab, setTab] = useState('Feed');
  const [note, setNote] = useState(''), [answer, setAnswer] = useState('');
  const [guest, setGuest] = useState(false);
  const isAdmin = session?.user.role === 'admin';
  const seq = useRef(null);
  const loadBoard = () => api(`${base}/leaderboard`).then(d => setBoard(d.leaderboard)).catch(e => setNote(e.message));

  useEffect(() => {
    let ws, timer, stopped = false;
    async function connect() {
      try {
        if (seq.current === null) seq.current = Math.max(0, (await api('/api/matches')).matches[0].seq - 30);
        const history = await api(`${base}/chat`);
        if (stopped) return;
        setChat(history.messages); loadBoard();
        ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?matchId=demo&since=${seq.current}`);
        ws.onopen = () => setStatus('Live');
        ws.onclose = () => { if (!stopped) { setStatus('Reconnecting…'); timer = setTimeout(connect, 1500); } };
        ws.onmessage = e => {
          const m = JSON.parse(e.data);
          if (m.type === 'ball' && m.seq > seq.current) { seq.current = m.seq; setBalls(a => [m, ...a].slice(0, 60)); }
          if (m.type === 'commentary') setBalls(a => a.map(b => b.seq === m.seq ? { ...b, commentary: m.commentary } : b));
          if (m.type === 'chat') setChat(a => [...a, m].slice(-50));
          if (m.type === 'leaderboard') loadBoard();
        };
      } catch { if (!stopped) { setStatus('Offline. Retrying…'); timer = setTimeout(connect, 3000); } }
    }
    connect();
    return () => { stopped = true; clearTimeout(timer); ws?.close(); };
  }, []);

  const score = balls[0]?.score;
  const save = s => { s ? localStorage.setItem('kb', JSON.stringify(s)) : localStorage.removeItem('kb'); setSession(s); };
  const submit = fn => async e => {
    e.preventDefault(); setNote('');
    const form = e.currentTarget, data = Object.fromEntries(new FormData(form, e.nativeEvent.submitter));
    try { await fn(data); form.reset(); } catch (err) { setNote(err.message); }
  };

  if (!session && !guest) return <><Auth onDone={s => { save(s); setTab('Feed'); setNote(''); }} onGuest={() => setGuest(true)} /><Forgot /></>;

  return <main>
    <Result token={session?.token} tick={board} />
    <div className="userbar">
      {session && <PhotoPicker session={session} onError={setNote} />}
      <span>{session ? `${session.user.name} (${isAdmin ? 'Admin' : 'Fan'})` : 'Watching as guest'}</span>
      <button onClick={() => { save(null); setGuest(false); setTab('Feed'); }}>{session ? 'Log out' : 'Log in / Sign up'}</button>
    </div>
    <header aria-live="polite">
      <p>{status}</p>
      {score ? <>
        <h1>{score.team}</h1>
        <p className="score">{score.runs}/{score.wickets}</p>
        <p>{score.overs} overs, run rate {score.runRate}{score.target ? `, target ${score.target}` : ''}</p>
        <ol className="balls" aria-label="Latest six deliveries">{balls.slice(0, 6).reverse().map(b =>
          <li key={b.seq} className={b.wicket ? 'out' : b.runs >= 4 ? 'big' : ''}>{b.wicket ? 'W' : b.extra ? (b.extra === 'wide' ? 'Wd' : 'Nb') : b.runs}</li>)}</ol>
      </> : <h1>Waiting for the first ball</h1>}
    </header>
    <nav>{['Feed', 'Scorecard', 'Predict', 'Chat', 'Ask', ...(isAdmin ? ['Admin'] : [])].map(t =>
      <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); setNote(''); }}>{t}</button>)}</nav>
    <p role="alert">{note}</p>
    <section>
      {tab === 'Feed' && (balls.length ? <ul>{balls.map(b => <li key={b.seq}>{b.commentary}</li>)}</ul> : <p>No balls yet.</p>)}

      {tab === 'Scorecard' && <Scorecard tick={balls[0]?.seq} />}

      {tab === 'Predict' && <>
        {!session ? <p>Log in to predict.</p> : score && <form onSubmit={submit(async d => {
          await api(`${base}/predictions`, { innings: score.next.innings, over: score.next.over, bucket: d.bucket }, session.token);
          setNote('Prediction saved');
        })}>
          <fieldset><legend>Runs in innings {score.next.innings}, over {score.next.over}</legend>
            {['0-5', '6-10', '11+'].map(b => <button key={b} name="bucket" value={b}>{b}</button>)}</fieldset>
        </form>}
        <h2>Leaderboard</h2>
        {!board ? <p>Loading…</p> : board.length ? <ol>{board.map(r => <li key={r._id}>{r.name}: {r.points}</li>)}</ol> : <p>No points yet. Predict the next over.</p>}
      </>}

      {tab === 'Chat' && <>
        {chat.length ? <ul aria-live="polite">{chat.map(c => <li key={c._id}><Avatar id={c.userId} name={c.name} /> <b>{c.name}</b> {c.text}</li>)}</ul> : <p>Say something first.</p>}
        {session ? <form onSubmit={submit(d => api(`${base}/chat`, d, session.token))}>
          <input name="text" aria-label="Message" maxLength="300" required /><button>Send</button></form> : <p>Log in to chat.</p>}
      </>}

      {tab === 'Ask' && <>
        <form onSubmit={submit(async d => { setAnswer('Checking…'); setAnswer((await api(`${base}/ask`, d)).answer); })}>
          <input name="question" aria-label="Question about the match" placeholder="Who is the top scorer?" required /><button>Ask</button></form>
        <p aria-live="polite">{answer}</p>
      </>}

      {tab === 'Admin' && isAdmin && <>
        <p>Admin controls. The demo match also runs on its own.</p>
        <button onClick={() => api(`${base}/simulate`, {}, session.token).then(d => setNote(`Bowled ball ${d.ball.seq}`)).catch(e => setNote(e.message))}>Bowl next ball</button>
      </>}
    </section>
  </main>;
}
