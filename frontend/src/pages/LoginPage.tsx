import { useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, CalendarClock, Eye, EyeOff, Trophy, TrendingUp } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import type { ApiError } from '../api/client'
import { Avatar } from '../components/ui'
import './LoginPage.css'

const DEMO = [
  { label: 'Admin', name: 'Ava Mitchell', email: 'admin@leadflow.io', password: 'admin123' },
  { label: 'Sarah', name: 'Sarah Chen', email: 'sarah@leadflow.io', password: 'sales123' },
  { label: 'Marcus', name: 'Marcus Reed', email: 'marcus@leadflow.io', password: 'sales123' },
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type FieldErrors = { email?: string; password?: string }

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {}
  if (!email.trim()) errors.email = 'Enter your email address.'
  else if (!EMAIL_RE.test(email.trim())) errors.email = 'Enter a valid email address, like name@company.com.'
  if (!password) errors.password = 'Enter your password.'
  return errors
}

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null) // 'form' or the demo email being signed in
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/'
  if (user) return <Navigate to={redirectTo} replace />

  // Same auth flow as before: AuthContext.login() then redirect to where the user was heading.
  async function signIn(emailValue: string, passwordValue: string, source: string) {
    setBusy(source)
    setError(null)
    try {
      await login(emailValue.trim(), passwordValue)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError((err as ApiError).message)
      setBusy(null)
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    const errors = validate(email, password)
    setFieldErrors(errors)
    if (errors.email) { emailRef.current?.focus(); return }
    if (errors.password) { passwordRef.current?.focus(); return }
    signIn(email, password, 'form')
  }

  // After the first submit attempt, re-validate as the user types so errors clear as soon as they are fixed.
  function onEmail(value: string) {
    setEmail(value)
    setError(null)
    if (submitted) setFieldErrors(validate(value, password))
  }
  function onPassword(value: string) {
    setPassword(value)
    setError(null)
    if (submitted) setFieldErrors(validate(email, value))
  }

  function demoSignIn(d: (typeof DEMO)[number]) {
    setEmail(d.email)
    setPassword(d.password)
    setFieldErrors({})
    signIn(d.email, d.password, d.email)
  }

  const disabled = busy !== null

  return (
    <div className="auth">
      <div className="auth-card">
        <main className="auth-form-panel">
          <div className="auth-form-wrap">
            <div className="auth-brand auth-brand-mobile">
              <span className="brand-mark"><TrendingUp size={16} strokeWidth={2.5} /></span>
              LeadFlow
            </div>

            <header className="auth-head">
              <h1>Welcome back</h1>
              <p>Sign in to your LeadFlow account</p>
            </header>

            <form onSubmit={submit} noValidate className="auth-form" aria-describedby={error ? 'auth-error' : undefined}>
              {error && (
                <div className="alert" role="alert" id="auth-error">
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <div className="field">
                <label htmlFor="email">Email</label>
                <input
                  ref={emailRef}
                  id="email"
                  className="input"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoFocus
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => onEmail(e.target.value)}
                  aria-invalid={!!fieldErrors.email}
                  aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                  disabled={disabled}
                />
                {fieldErrors.email && (
                  <span className="field-error" id="email-error"><AlertCircle size={13} aria-hidden />{fieldErrors.email}</span>
                )}
              </div>

              <div className="field">
                <label htmlFor="password">Password</label>
                <div className="password-wrap">
                  <input
                    ref={passwordRef}
                    id="password"
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => onPassword(e.target.value)}
                    aria-invalid={!!fieldErrors.password}
                    aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                    disabled={disabled}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    aria-controls="password"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <span className="field-error" id="password-error"><AlertCircle size={13} aria-hidden />{fieldErrors.password}</span>
                )}
              </div>

              <button type="submit" className="auth-submit" disabled={disabled}>
                {busy === 'form' ? (
                  <><span className="spinner" aria-hidden /> Signing in…</>
                ) : (
                  <>Sign in <ArrowRight size={17} aria-hidden /></>
                )}
              </button>
            </form>

            <section className="auth-demo" aria-labelledby="demo-title">
              <div className="auth-divider"><span id="demo-title">Quick demo</span></div>
              <div className="demo-chips">
                {DEMO.map((d) => (
                  <button
                    key={d.email}
                    type="button"
                    className="demo-chip"
                    onClick={() => demoSignIn(d)}
                    disabled={disabled}
                    aria-label={`Sign in as ${d.name} (${d.label === 'Admin' ? 'admin' : 'sales rep'})`}
                  >
                    {busy === d.email ? <span className="spinner" aria-hidden /> : <Avatar name={d.name} size="sm" />}
                    {d.label}
                  </button>
                ))}
              </div>
              <p className="auth-demo-note">Seeded accounts: one admin and two sales reps.</p>
            </section>
          </div>
        </main>

        <aside className="auth-story" aria-label="About LeadFlow">
          <div className="auth-brand">
            <span className="brand-mark"><TrendingUp size={16} strokeWidth={2.5} /></span>
            LeadFlow
          </div>
          <div className="auth-story-copy">
            <h2>Turn Every Lead<br />Into an <em>Opportunity.</em></h2>
            <p>Manage leads, follow-ups and your sales pipeline from one place.</p>
          </div>
          <ProductVisual />
        </aside>
      </div>
    </div>
  )
}

/** Decorative, product-styled composition. Hidden from assistive tech; it carries no information. */
function ProductVisual() {
  const stages = [
    { label: 'New', count: 12, width: 92, color: 'var(--st-new-bar)' },
    { label: 'Contacted', count: 8, width: 68, color: 'var(--st-contacted-bar)' },
    { label: 'Qualified', count: 5, width: 46, color: 'var(--st-qualified-bar)' },
    { label: 'Proposal Sent', count: 3, width: 30, color: 'var(--st-proposal-bar)' },
  ]
  return (
    <div className="pv" aria-hidden>
      <div className="pv-card pv-pipeline">
        <div className="pv-card-head">
          <span>Pipeline</span>
          <span className="pv-muted">This quarter</span>
        </div>
        <div className="pv-stages">
          {stages.map((s) => (
            <div key={s.label} className="pv-stage">
              <span className="pv-stage-label">{s.label}</span>
              <span className="pv-track"><span style={{ width: `${s.width}%`, background: s.color }} /></span>
              <span className="pv-stage-count">{s.count}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="pv-card pv-deal">
        <div className="pv-deal-top">
          <span className="badge stage-QUALIFIED"><span className="badge-dot" />Qualified</span>
          <span className="pv-up"><TrendingUp size={12} /> 18%</span>
        </div>
        <div className="pv-deal-value">₹2,50,000</div>
        <div className="pv-muted">Open pipeline value</div>
        <svg className="pv-spark" viewBox="0 0 160 44" preserveAspectRatio="none">
          <defs>
            <linearGradient id="pv-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#5b5bf0" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#5b5bf0" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 38 L22 33 L44 35 L66 26 L88 28 L110 18 L132 14 L160 6 L160 44 L0 44 Z" fill="url(#pv-fill)" />
          <path d="M0 38 L22 33 L44 35 L66 26 L88 28 L110 18 L132 14 L160 6" fill="none" stroke="#5b5bf0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      <div className="pv-card pv-followup">
        <span className="pv-icon pv-icon-warn"><CalendarClock size={15} /></span>
        <div>
          <div className="pv-title">Follow-up Today</div>
          <div className="pv-muted">Proposal Sent · Harbor &amp; Finch</div>
        </div>
      </div>

      <div className="pv-card pv-won">
        <span className="pv-icon pv-icon-won"><Trophy size={15} /></span>
        <div>
          <div className="pv-title">Won · ₹3,80,000</div>
          <div className="pv-muted">Lumen Retail Group</div>
        </div>
      </div>
    </div>
  )
}
