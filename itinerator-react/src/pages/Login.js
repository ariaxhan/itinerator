import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { logIn, signUp } from '../services/account';
import '../css/dashboard.css';

export default function Login({ mode = 'login' }) {
  const creating = mode === 'signup';
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { await (creating ? signUp : logIn)(email, password); navigate('/dashboard'); }
    catch (e) { setError(e.message); setBusy(false); }
  }
  return <div className="library"><main>
    <Link className="brand" to="/">Itinerator</Link>
    <h1>{creating ? 'Create your account' : 'Welcome back'}</h1>
    <p>{creating ? 'Save itineraries to your account and open them on any device.' : 'Sign in to see every itinerary saved to your account.'}</p>
    <form className="auth-form" onSubmit={submit}>
      <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>Password<input type="password" autoComplete={creating ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>{busy ? 'One moment' : creating ? 'Create account' : 'Sign in'}</button>
    </form>
    <p>{creating ? <>Already have an account? <Link to="/login">Sign in</Link></> : <>New here? <Link to="/signup">Create an account</Link></>}</p>
    <p><Link to="/dashboard">View trips on this device</Link></p>
    {!creating && <p className="fine">Accounts from the old sign-in system did not carry over. Create a new account with the same email.</p>}
  </main></div>;
}
