import { useState, type FormEvent, type ReactNode } from 'react';
import { KeyRound, Loader2, Smartphone, UserPlus } from 'lucide-react';
import { login, pairDevice, setupOwner } from '../../api/auth';
import { navigate } from '../../app/route';
import { useLang, useT } from '../../i18n/context';
import { useAction } from '../../lib/hooks';
import { ErrorNote, Field } from '../../ui/primitives';
import { useAuth } from './authContext';

function AuthCard({ icon, title, lead, children }: { icon: ReactNode; title: string; lead: string; children: ReactNode }) {
  const t = useT();
  const { lang, setLang } = useLang();
  return (
    <div className="auth-screen">
      <div className="auth-card surface-panel">
        <div className="auth-brand">
          <div className="brand-mark">DT</div>
          <div>
            <div className="auth-brand-title">DoTo OmniGrowth</div>
            <div className="field-hint">{t('auth.brandLead')}</div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm auth-lang" onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')}>
            {lang === 'vi' ? 'EN' : 'VI'}
          </button>
        </div>
        <div className="auth-title-row">
          <span className="auth-icon">{icon}</span>
          <div>
            <h1 className="page-h1 auth-h1">{title}</h1>
            <p className="page-lead">{lead}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Splash({ text }: { text: string }) {
  return (
    <div className="auth-screen">
      <div className="splash">
        <Loader2 size={18} className="spin" /> {text}
      </div>
    </div>
  );
}

export function SetupScreen() {
  const t = useT();
  const auth = useAuth();
  const action = useAction();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mismatch || password.length < 8) return;
    const status = await action.run('setup', () => setupOwner(username.trim(), password));
    if (status) auth.signedIn(status);
  };

  return (
    <AuthCard icon={<UserPlus size={20} />} title={t('auth.setupTitle')} lead={t('auth.setupLead')}>
      <form onSubmit={(e) => void submit(e)} id="form-setup">
        <Field label={t('auth.username')} htmlFor="setup-username">
          <input id="setup-username" className="input-box" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} />
        </Field>
        <Field label={t('auth.password')} hint={t('auth.passwordHint')} htmlFor="setup-password">
          <input id="setup-password" type="password" className="input-box" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
        </Field>
        <Field label={t('auth.passwordConfirm')} hint={mismatch ? t('auth.passwordMismatch') : undefined} htmlFor="setup-confirm">
          <input id="setup-confirm" type="password" className="input-box" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </Field>
        {action.error && <ErrorNote error={action.error} />}
        <button type="submit" id="btn-setup-submit" className="btn btn-primary auth-submit" disabled={action.busy !== null || mismatch || password.length < 8 || username.trim().length < 3}>
          {t('auth.setupSubmit')}
        </button>
      </form>
    </AuthCard>
  );
}

export function LoginScreen() {
  const t = useT();
  const auth = useAuth();
  const action = useAction();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const status = await action.run('login', () => login(username.trim(), password));
    if (status) auth.signedIn(status);
  };

  return (
    <AuthCard icon={<KeyRound size={20} />} title={t('auth.loginTitle')} lead={t('auth.loginLead')}>
      <form onSubmit={(e) => void submit(e)} id="form-login">
        <Field label={t('auth.username')} htmlFor="login-username">
          <input id="login-username" className="input-box" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </Field>
        <Field label={t('auth.password')} htmlFor="login-password">
          <input id="login-password" type="password" className="input-box" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {action.error && <ErrorNote error={action.error} />}
        <button type="submit" id="btn-login-submit" className="btn btn-primary auth-submit" disabled={action.busy !== null}>
          {t('auth.loginSubmit')}
        </button>
      </form>
      <button type="button" className="btn btn-secondary auth-submit" onClick={() => navigate('pair')}>
        <Smartphone size={14} /> {t('auth.pairInstead')}
      </button>
    </AuthCard>
  );
}

function defaultDeviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac OS X/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows PC';
  return 'Browser';
}

export function PairScreen({ initialCode }: { initialCode: string }) {
  const t = useT();
  const auth = useAuth();
  const action = useAction();
  const [code, setCode] = useState(initialCode);
  const [deviceName, setDeviceName] = useState(defaultDeviceName);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const status = await action.run('pair', () => pairDevice(code.trim(), deviceName.trim() || defaultDeviceName()));
    if (status) {
      auth.signedIn(status);
      navigate('overview');
    }
  };

  return (
    <AuthCard icon={<Smartphone size={20} />} title={t('auth.pairTitle')} lead={t('auth.pairLead')}>
      <form onSubmit={(e) => void submit(e)} id="form-pair">
        <Field label={t('auth.pairCode')} htmlFor="pair-code">
          <input id="pair-code" className="input-box mono pair-code-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required autoComplete="one-time-code" />
        </Field>
        <Field label={t('auth.deviceName')} htmlFor="pair-device">
          <input id="pair-device" className="input-box" value={deviceName} onChange={(e) => setDeviceName(e.target.value)} maxLength={60} />
        </Field>
        {action.error && <ErrorNote error={action.error} />}
        <button type="submit" id="btn-pair-submit" className="btn btn-primary auth-submit" disabled={action.busy !== null || !code.trim()}>
          {t('auth.pairSubmit')}
        </button>
      </form>
      {auth.phase !== 'setup' && (
        <button type="button" className="btn btn-secondary auth-submit" onClick={() => navigate('overview')}>
          {t('auth.backToLogin')}
        </button>
      )}
    </AuthCard>
  );
}
