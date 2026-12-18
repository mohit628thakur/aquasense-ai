import React, { useState } from 'react';
import { Droplets, ShieldCheck, User, UserPlus } from 'lucide-react';

export default function LoginView({ onAuthSuccess }) {
  const [mode, setMode] = useState('user'); // 'user' | 'admin' | 'register'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const isReg = mode === 'register';
      const url = isReg ? '/api/auth/register' : '/api/auth/login';
      const body = isReg
        ? { username, password, full_name: fullName }
        : { username, password, expected_role: mode };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || 'Authentication failed.');
      } else {
        onAuthSuccess(data.token, data.user);
      }
    } catch (err) {
      setError(`Network error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role) => {
    setMode(role);
    setError('');
    if (role === 'admin') {
      setUsername('admin');
      setPassword('admin123');
    } else {
      setUsername('user');
      setPassword('user123');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
      }}
    >
      <div className="card" style={{ width: '100%', maxWidth: '440px', padding: '1.75rem' }}>
        <div className="brand" style={{ marginBottom: '1.25rem' }}>
          <div className="brand-icon">
            <Droplets size={22} />
          </div>
          <div>
            <div className="brand-title">AquaSense AI</div>
            <div className="brand-tagline">
              Smart Monitoring for a Sustainable Water Future.
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '0.4rem',
            marginBottom: '1.25rem',
            background: '#f1f5f9',
            padding: '0.3rem',
            borderRadius: '12px',
          }}
        >
          <button
            type="button"
            className={`nav-btn ${mode === 'user' ? 'active' : ''}`}
            style={{ justifyContent: 'center', padding: '0.45rem 0.5rem', fontSize: '0.8rem' }}
            onClick={() => {
              setMode('user');
              setError('');
            }}
          >
            <User size={14} /> User
          </button>
          <button
            type="button"
            className={`nav-btn ${mode === 'admin' ? 'active' : ''}`}
            style={{ justifyContent: 'center', padding: '0.45rem 0.5rem', fontSize: '0.8rem' }}
            onClick={() => {
              setMode('admin');
              setError('');
            }}
          >
            <ShieldCheck size={14} /> Admin
          </button>
          <button
            type="button"
            className={`nav-btn ${mode === 'register' ? 'active' : ''}`}
            style={{ justifyContent: 'center', padding: '0.45rem 0.5rem', fontSize: '0.8rem' }}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            <UserPlus size={14} /> Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.85rem' }}>
          {mode === 'register' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.3rem' }}>
                Full Name
              </label>
              <input
                className="input"
                style={{ width: '100%' }}
                required
                placeholder="e.g. Priya Sharma"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              Username
            </label>
            <input
              className="input"
              style={{ width: '100%' }}
              required
              placeholder={mode === 'admin' ? 'admin' : 'user'}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              Password
            </label>
            <input
              type="password"
              className="input"
              style={{ width: '100%' }}
              required
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <div className="alert-item danger">
              <div className="alert-msg" style={{ color: '#9f1239', fontWeight: 600 }}>
                {error}
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%' }}>
            {loading
              ? 'Please wait...'
              : mode === 'register'
              ? 'Create User Account'
              : mode === 'admin'
              ? 'Sign In as Admin'
              : 'Sign In as User'}
          </button>
        </form>

        {mode !== 'register' && (
          <div
            style={{
              marginTop: '1.15rem',
              paddingTop: '1rem',
              borderTop: '1px solid #e2e8f0',
              fontSize: '0.78rem',
              color: '#475569',
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: '0.45rem' }}>Demo Credentials:</div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: 1, fontSize: '0.75rem', padding: '0.4rem' }}
                onClick={() => fillDemo('user')}
              >
                Fill User (user / user123)
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: 1, fontSize: '0.75rem', padding: '0.4rem' }}
                onClick={() => fillDemo('admin')}
              >
                Fill Admin (admin / admin123)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
