import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

export default function Auth({ onDone, onGuest }) {
  const [signup, setSignup] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const button = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let cancelled = false;
    api('/api/config').then(({ googleClientId }) => {
      if (cancelled || !googleClientId) return;
      const draw = () => {
        if (cancelled || !button.current) return;
        window.google.accounts.id.initialize({ client_id: googleClientId, callback: ({ credential }) =>
          api('/api/auth/google', { credential }).then(s => { if (s.user.role !== 'fan') throw new Error('Use the Admin option'); done.current(s); }).catch(e => setError(e.message)) });
        window.google.accounts.id.renderButton(button.current, { theme: 'outline', size: 'large', width: 300, text: 'continue_with' });
      };
      if (window.google) return draw();
      const tag = document.createElement('script');
      tag.src = 'https://accounts.google.com/gsi/client';
      tag.onload = draw;
      document.head.append(tag);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const s = await api(`/api/auth/${signup ? 'signup' : 'login'}`, Object.fromEntries(new FormData(e.currentTarget)));
      if ((s.user.role === 'admin') !== admin) throw new Error(admin ? 'This is not an admin account' : 'Use the Admin option');
      onDone(s);
    }
    catch (err) { setError(err.message); setBusy(false); }
  }

  return <main className="auth">
    <h1>Krikbuzz Live</h1>
    <div className="roles">{[false, true].map(a =>
      <button type="button" key={String(a)} aria-pressed={admin === a} onClick={() => { setAdmin(a); setSignup(false); setError(''); }}>{a ? 'Admin' : 'Fan'}</button>)}</div>
    <h2>{admin ? 'Admin log in' : signup ? 'Create your fan account' : 'Fan log in'}</h2>
    <form className="stack" onSubmit={submit}>
      {signup && <label>Name<input name="name" autoComplete="name" required /></label>}
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label htmlFor="password">Password</label>
<div className="password">
  <input id="password" name="password" type={show ? 'text' : 'password'} minLength="6"
    autoComplete={signup ? 'new-password' : 'current-password'} required />
  <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {show && <path d="M3 3l18 18" />}
    </svg>
  </button>
</div>
      <button disabled={busy}>{signup ? 'Sign up' : 'Log in'}</button>
    </form>
    <p role="alert">{error}</p>
    <div ref={button} className="google" style={{ display: admin ? 'none' : undefined }} />
    {admin ? <p>Admin accounts are created by the server, so there is no sign-up.</p> : <>
      <p>{signup ? 'Already have an account?' : "Don't have an account?"}{' '}
        <button className="link" onClick={() => { setSignup(!signup); setError(''); }}>{signup ? 'Log in' : 'Sign up'}</button></p>
      <button className="link" onClick={onGuest}>Watch without logging in</button>
    </>}
  </main>;
}

