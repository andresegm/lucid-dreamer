import { lazy, Suspense, type ComponentType } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { SettingsProvider } from '@/lib/settings'
import { AuthProvider, useAuth } from '@/lib/auth'
import { PrivacyProvider } from '@/lib/privacy'
import { configError } from '@/lib/supabase'
import { Layout } from '@/components/Layout'
import { LoginPage } from '@/pages/LoginPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { DreamsPage } from '@/pages/DreamsPage'
import { DreamDetailPage } from '@/pages/DreamDetailPage'
import { CapturePage } from '@/pages/CapturePage'
import { Spinner } from '@/components/ui'
import { ErrorBoundary } from '@/lib/monitoring'

const RELOADED = 'ldj.chunkReload'

/**
 * A page loaded on first visit. After a deploy, a tab still running the old build asks for files that
 * no longer exist; reload once to pick up the new build instead of showing the crash screen.
 */
function page<M, K extends keyof M>(load: () => Promise<M>, name: K) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Page = M[K] & ComponentType<any>
  return lazy<Page>(async () => {
    try {
      const m = await load()
      try { sessionStorage.removeItem(RELOADED) } catch { /* ignore */ }
      return { default: m[name] as Page }
    } catch (e) {
      let reloaded = false
      try { reloaded = sessionStorage.getItem(RELOADED) === '1'; sessionStorage.setItem(RELOADED, '1') } catch { /* ignore */ }
      if (!reloaded) {
        window.location.reload()
        return new Promise<never>(() => {})
      }
      throw e
    }
  })
}

// The morning path (Home → Write now → the saved dream) ships in the first download.
// Everything else, Stats and its charting library above all, loads when first opened.
const LandingPage = page(() => import('@/pages/LandingPage'), 'LandingPage')
const PrivacyPage = page(() => import('@/pages/PrivacyPage'), 'PrivacyPage')
const ImportPage = page(() => import('@/pages/ImportPage'), 'ImportPage')
const DreamFormPage = page(() => import('@/pages/DreamFormPage'), 'DreamFormPage')
const StatsPage = page(() => import('@/pages/StatsPage'), 'StatsPage')
const TagsPage = page(() => import('@/pages/TagsPage'), 'TagsPage')
const TagPage = page(() => import('@/pages/TagPage'), 'TagPage')
const SettingsPage = page(() => import('@/pages/SettingsPage'), 'SettingsPage')
const LearnPage = page(() => import('@/pages/LearnPage'), 'LearnPage')
const SleepPage = page(() => import('@/pages/SleepPage'), 'SleepPage')
const PracticePage = page(() => import('@/pages/PracticePage'), 'PracticePage')
const NightPage = page(() => import('@/pages/NightPage'), 'NightPage')

function PageLoading() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-muted">
      <Spinner />
    </div>
  )
}

function Gate() {
  const { session, loading, recovery, linkNotice } = useAuth()
  if (loading)
    return (
      <div className="min-h-full flex items-center justify-center text-muted">
        <Spinner />
      </div>
    )
  if (recovery || (!session && linkNotice)) return <LoginPage />
  if (!session) {
    return (
      <Routes>
        <Route path="/" element={<Suspense fallback={<PageLoading />}><LandingPage /></Suspense>} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/privacy" element={<Suspense fallback={<PageLoading />}><PrivacyPage /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="dreams" element={<DreamsPage />} />
        <Route path="dream/:id" element={<DreamDetailPage />} />
        <Route path="dream/:id/edit" element={<DreamFormPage mode="edit" />} />
        <Route path="new" element={<DreamFormPage mode="new" />} />
        <Route path="capture" element={<CapturePage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="tags" element={<TagsPage />} />
        <Route path="tag/:id" element={<TagPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="learn" element={<LearnPage />} />
        <Route path="sleep" element={<SleepPage />} />
        <Route path="practice" element={<PracticePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      {/* Outside the layout: nothing on screen at 4 a.m. but the session */}
      <Route path="/night" element={<Suspense fallback={<PageLoading />}><NightPage /></Suspense>} />
      <Route path="/privacy" element={<Suspense fallback={<PageLoading />}><PrivacyPage /></Suspense>} />
      <Route path="/login" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function CrashScreen() {
  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <div className="card max-w-md">
        <div className="font-semibold mb-1">Something went wrong</div>
        <p className="text-sm text-muted">Your journal is safe. Reload to pick up where you left off.</p>
        <button className="btn btn-primary mt-4" onClick={() => window.location.reload()}>Reload</button>
      </div>
    </div>
  )
}

function ConfigError({ message }: { message: string }) {
  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <div className="card max-w-md">
        <div className="font-semibold text-danger mb-1">App not configured</div>
        <p className="text-sm text-muted">{message}</p>
        <p className="text-sm text-muted mt-3">
          Copy <code>.env.example</code> to <code>.env</code> in the <code>app/</code> folder, fill in your Supabase values, and restart the dev server.
        </p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <SettingsProvider>
      {configError ? (
        <ConfigError message={configError} />
      ) : (
        <ErrorBoundary fallback={<CrashScreen />}>
          <AuthProvider>
            <PrivacyProvider>
              <BrowserRouter>
                <Gate />
              </BrowserRouter>
            </PrivacyProvider>
          </AuthProvider>
        </ErrorBoundary>
      )}
    </SettingsProvider>
  )
}
