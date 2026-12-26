import { useRef, useState } from 'react';
import { api } from './api.js';

export default function Forgot() {
  const dialog = useRef(null);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setNote('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const r = await api(`/api/auth/${sent ? 'reset' : 'forgot'}`, { email, ...data });
      setNote(r.message);
      setSent(!sent);
    } catch (err) { setNote(err.message); }
    setBusy(false);
  }

  return <div className="forgot">
    <button className="link" onClick={() => { setSent(false); setNote(''); dialog.current.showModal(); }}>Forgot password?</button>
    <dialog ref={dialog} aria-label="Reset password">
      <h2>Reset password</h2>
      <form className="stack" onSubmit={submit}>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} readOnly={sent} required /></label>
        {sent && <>
          <label key="code">6-digit code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength="6" required /></label>
          <label key="password">New password<input name="password" type="password" minLength="6" autoComplete="new-password" required /></label>
        </>}
        <button disabled={busy}>{sent ? 'Change password' : 'Send code'}</button>
      </form>
      <p role="status">{note}</p>
      <button className="link" onClick={() => dialog.current.close()}>Close</button>
    </dialog>
  </div>;
}
