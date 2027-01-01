import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, User, Mail, UserCheck, ArrowRight } from 'lucide-react';
import { loginUser, registerUser, getCurrentUser } from '../../services/api';
import drishtiFullLogo from '../../assets/branding/drishti-logo-full.png';

function FieldError({ id, error }) {
  return error?.field === id
    ? <p className="auth-error" id={id + '-error'} role="alert">{error.message}</p>
    : null;
}

function fieldFeedback(id, error, hint) {
  const invalid = error?.field === id;
  return {
    'aria-invalid': invalid || undefined,
    'aria-describedby': [hint, invalid && id + '-error'].filter(Boolean).join(' ') || undefined,
  };
}

function RegistrationPassword({ id, label, value, onChange, disabled, error }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-slate-700">
        {label} {id === 'new-password' && <span className="font-normal text-slate-600">(min 8 characters)</span>}
      </label>
      <div className="relative">
        <input id={id} {...fieldFeedback(id, error)} autoComplete="new-password" type={visible ? 'text' : 'password'}
          required minLength={8} value={value} onChange={onChange}
          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 pr-20 text-base" />
        <button type="button" disabled={disabled} aria-controls={id}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          onClick={() => setVisible(previous => !previous)}
          className="absolute inset-y-0 right-0 rounded-xl px-4 text-sm font-bold text-[#102a43] focus-visible:ring-2 focus-visible:ring-teal-700">
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      <FieldError id={id} error={error} />
    </div>
  );
}

export default function AuthPortal({ onAuthSuccess }) {
  const [authMode, setAuthMode] = useState('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [signInForm, setSignInForm] = useState({ username: '', password: '' });
  const [signUpForm, setSignUpForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (error) document.getElementById(error.field || 'auth-message')?.focus();
  }, [error]);

  const showError = (message, field = null) => setError({ message, field });
  const clearFieldError = (event) => {
    if (error?.field === event.target.id) setError(null);
  };
  const [successMessage, setSuccessMessage] = useState('');

  const handleSignIn = async (e) => {
    setShowPassword(false);
    e.preventDefault();
    setError(null);
    setSuccessMessage('');
    if (!signInForm.username.trim() || !signInForm.password) {
      showError('Please enter both your username/email and password.', signInForm.username.trim() ? 'login-password' : 'login-user');
      return;
    }
    setLoading(true);
    try {
      await loginUser({ username: signInForm.username.trim(), password: signInForm.password });
      const user = await getCurrentUser();
      if (onAuthSuccess) onAuthSuccess(user);
    } catch (err) {
      showError(err.response?.status === 429 ? 'Too many sign-in attempts. Wait one minute and try again.'
        : typeof err.response?.data?.detail === 'string' ? err.response.data.detail : 'Sign-in failed. Check your connection and credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage('');

    const fullName = signUpForm.fullName.trim();
    const username = signUpForm.username.trim();
    const email = signUpForm.email.trim();
    const password = signUpForm.password;
    const confirmPassword = signUpForm.confirmPassword;

    if (!fullName) {
      showError('Full name is required.', 'full-name');
      return;
    }
    if (Array.from(fullName).length > 100) {
      showError('Full name must be 100 characters or fewer.', 'full-name');
      return;
    }
    if (Array.from(username).length > 50) {
      showError('Username must be 50 characters or fewer.', 'new-username');
      return;
    }
    if (!username || username.length < 3) {
      showError('Username must be at least 3 characters.', 'new-username');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      showError('Please enter a valid email address.', 'official-email');
      return;
    }
    if (!password || password.length < 8) {
      showError('Password must be at least 8 characters long.', 'new-password');
      return;
    }
    if (password !== confirmPassword) {
      showError('Passwords do not match. Please re-enter.', 'confirm-password');
      return;
    }

    setLoading(true);
    try {
      await registerUser({ full_name: fullName, username, email, password });
      setSuccessMessage('Account created successfully. Sign in to continue.');
      setSignInForm({ username, password: '' });
      setSignUpForm({ fullName: '', username: '', email: '', password: '', confirmPassword: '' });
      setAuthMode('signin');
    } catch (err) {
      showError(err.response?.status === 429 ? 'Too many registration attempts. Wait one minute and try again.'
        : typeof err.response?.data?.detail === 'string' ? err.response.data.detail : 'Registration failed. Check the details and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-portal">
      <div className="auth-masthead">
        PACKAGED COMMODITY INSPECTION &amp; DECISION SUPPORT · LEGAL METROLOGY PORTAL
      </div>

      <div className="auth-layout">
        <aside className="auth-context">
          <div>
            <p className="border-l-2 border-[#087f83] pl-3 text-[11px] font-bold uppercase tracking-[0.14em] text-teal-200">
              Government Regulatory Workspace
            </p>
            <p className="mt-5 text-3xl font-extrabold leading-[1.15] tracking-tight">
              Consistent inspection.<br />Defensible decisions.
            </p>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-200">
              A secure officer portal for packaged commodity capture, statutory review, traceable evidence, and approved inspection reports.
            </p>

            <ul className="mt-8 space-y-3 border-t border-white/15 pt-6 text-xs leading-5 text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#087f83]" />
                <span><strong className="text-white">Evidence first:</strong> Machine observations stay linked to photographs and officer review.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#087f83]" />
                <span><strong className="text-white">Officer controlled:</strong> Final findings remain subject to inspector confirmation and approval.</span>
              </li>
            </ul>
          </div>

          <div className="border-t border-white/15 pt-5 text-xs leading-5 text-slate-300">
            Legal Metrology and food-labelling checks remain deterministic. Unclear evidence is routed to review rather than treated as a violation.
          </div>
        </aside>

        <div className="auth-panel">
          <div className="mb-4 flex justify-center">
            <img src={drishtiFullLogo} alt="DRISHTI — Packaged Commodity Inspection Portal — Every Label Counts" className="h-auto w-full max-w-[290px] object-contain" />
          </div>

          <div className="mb-4 text-center">
            <p className="text-xs font-bold uppercase tracking-wide text-teal-800">Secure officer access</p>
            <h1 id="auth-title" className="mt-1 text-2xl font-extrabold tracking-tight text-[#102a43]">{authMode === 'signin' ? 'Inspector Sign In' : 'Create Inspector Account'}</h1>
            <p className="mt-1 text-xs leading-5 text-slate-500">{authMode === 'signin' ? 'Sign in to continue to your inspection workspace.' : 'All fields are required. Use your official email address.'}</p>
          </div>

          {error && !error.field && (
            <div tabIndex={-1} id="auth-message" role="alert" className="mb-4 flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error.message}</span>
            </div>
          )}

          {successMessage && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /><span role="status">{successMessage}</span>
            </div>
          )}

          {authMode === 'signin' ? (
            <form key="signin" aria-labelledby="auth-title" aria-busy={loading} onChange={clearFieldError} onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label htmlFor="login-user" className="mb-1.5 block text-xs font-bold text-slate-700">Username or Email</label>
                <div className="relative">
                  <input id="login-user" autoComplete="username" autoCapitalize="none" spellCheck={false} {...fieldFeedback('login-user', error)} type="text" required autoFocus value={signInForm.username} onChange={(e) => setSignInForm({ ...signInForm, username: e.target.value })} placeholder="Enter your username or email" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm placeholder:text-slate-400" />
                  <User className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-slate-400" />
                </div>
                <FieldError id="login-user" error={error} />
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-bold text-slate-700">Password</label>
                <div className="relative">
                  <input id="login-password" {...fieldFeedback('login-password', error)} autoComplete="current-password" type={showPassword ? 'text' : 'password'} required value={signInForm.password} onChange={(e) => setSignInForm({ ...signInForm, password: e.target.value })} placeholder="••••••••••••" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-20 text-sm placeholder:text-slate-400" />
                  <button type="button" disabled={loading} aria-controls="login-password"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(visible => !visible)}
                    className="absolute inset-y-0 right-0 rounded-xl px-4 text-sm font-bold text-[#102a43] focus-visible:ring-2 focus-visible:ring-teal-700">
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <FieldError id="login-password" error={error} />
              </div>

              <button type="submit" disabled={loading} className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#102a43] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#163a5f] disabled:opacity-60">
                {loading ? <><div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div><span>Signing in...</span></> : <><span>Sign In</span><ArrowRight size={16} /></>}
              </button>

              <div className="auth-switch">
                <p className="text-xs text-slate-500">Don't have an account?{' '}
                  <button type="button" disabled={loading} onClick={() => { setShowPassword(false); setError(null); setSuccessMessage(''); setAuthMode('signup'); }} className="ml-1 font-extrabold text-[#087f83] hover:underline">Create account</button>
                </p>
              </div>
            </form>
          ) : (
            <form key="signup" aria-labelledby="auth-title" aria-busy={loading} onChange={clearFieldError} onSubmit={handleSignUp} className="space-y-3.5">
              <div>
                <label htmlFor="full-name" className="mb-1.5 block text-xs font-bold text-slate-700">Full Name</label>
                <div className="relative">
                  <input id="full-name" autoComplete="name" {...fieldFeedback('full-name', error)} type="text" required autoFocus value={signUpForm.fullName} onChange={(e) => setSignUpForm({ ...signUpForm, fullName: e.target.value })} placeholder="Enter your full name" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 pr-10 text-sm placeholder:text-slate-400" />
                  <UserCheck className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                </div>
                <FieldError id="full-name" error={error} />
              </div>

              <div>
                <label htmlFor="new-username" className="mb-1.5 block text-xs font-bold text-slate-700">Username</label>
                <p id="username-help" className="mb-1 text-xs text-slate-600">3 to 50 characters</p>
                <div className="relative">
                  <input id="new-username" autoComplete="username" autoCapitalize="none" spellCheck={false} {...fieldFeedback('new-username', error, 'username-help')} type="text" required value={signUpForm.username} onChange={(e) => setSignUpForm({ ...signUpForm, username: e.target.value })} placeholder="Choose a username" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 pr-10 text-sm placeholder:text-slate-400" />
                  <User className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                </div>
                <FieldError id="new-username" error={error} />
              </div>

              <div>
                <label htmlFor="official-email" className="mb-1.5 block text-xs font-bold text-slate-700">Official Email</label>
                <div className="relative">
                  <input id="official-email" autoComplete="email" autoCapitalize="none" spellCheck={false} {...fieldFeedback('official-email', error)} type="email" required value={signUpForm.email} onChange={(e) => setSignUpForm({ ...signUpForm, email: e.target.value })} placeholder="Enter your official email address" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 pr-10 text-sm placeholder:text-slate-400" />
                  <Mail className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                </div>
                <FieldError id="official-email" error={error} />
              </div>

              <RegistrationPassword error={error} id="new-password" label="Password" disabled={loading}
                value={signUpForm.password} onChange={e => setSignUpForm({ ...signUpForm, password: e.target.value })} />
              <RegistrationPassword error={error} id="confirm-password" label="Confirm Password" disabled={loading}
                value={signUpForm.confirmPassword} onChange={e => setSignUpForm({ ...signUpForm, confirmPassword: e.target.value })} />

              <button type="submit" disabled={loading} className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#102a43] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#163a5f] disabled:opacity-60">
                {loading ? <><div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div><span>Creating account...</span></> : <><span>Create Account</span><ArrowRight size={16} /></>}
              </button>

              <div className="auth-switch">
                <p className="text-xs text-slate-500">Already have an account?{' '}
                  <button type="button" disabled={loading} onClick={() => { setError(null); setSuccessMessage(''); setAuthMode('signin'); }} className="ml-1 font-extrabold text-[#087f83] hover:underline">Sign in</button>
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
