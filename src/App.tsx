import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FullScreenMessage } from './components/FullScreenMessage';
import { GuestOnly, RequireOnboarded, RequireUser } from './components/RouteGuards';
import { AuthProvider } from './context/AuthContext';

// Every page is its own file, so a visitor downloads only what they open.
const AuthScreen = lazy(() => import('./components/AuthScreen').then((m) => ({ default: m.AuthScreen })));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })));
const TodayScreen = lazy(() => import('./components/TodayScreen').then((m) => ({ default: m.TodayScreen })));
const WorkoutsScreen = lazy(() => import('./components/WorkoutsScreen').then((m) => ({ default: m.WorkoutsScreen })));
const WorkoutHistoryPage = lazy(() => import('./pages/WorkoutHistoryPage').then((m) => ({ default: m.WorkoutHistoryPage })));
const WorkoutPage = lazy(() => import('./pages/WorkoutPage').then((m) => ({ default: m.WorkoutPage })));
const ExercisesPage = lazy(() => import('./pages/ExercisesPage').then((m) => ({ default: m.ExercisesPage })));
const NutritionScreen = lazy(() => import('./components/NutritionScreen').then((m) => ({ default: m.NutritionScreen })));
const NutritionPlanPage = lazy(() => import('./pages/NutritionPlanPage').then((m) => ({ default: m.NutritionPlanPage })));
const AnalyticsScreen = lazy(() => import('./components/AnalyticsScreen').then((m) => ({ default: m.AnalyticsScreen })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const CoachScreen = lazy(() => import('./components/CoachScreen').then((m) => ({ default: m.CoachScreen })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Suspense fallback={<FullScreenMessage title="Loading…" spinner />}>
          <Routes>
            <Route element={<GuestOnly />}>
              <Route path="/login" element={<AuthScreen key="signin" mode="signin" />} />
              <Route path="/register" element={<AuthScreen key="signup" mode="signup" />} />
            </Route>
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            <Route element={<RequireUser />}>
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route element={<RequireOnboarded />}>
                <Route path="/workouts/:id" element={<WorkoutPage />} />
                <Route element={<AppLayout />}>
                  <Route path="/today" element={<TodayScreen />} />
                  <Route path="/workouts" element={<WorkoutsScreen />} />
                  <Route path="/workouts/history" element={<WorkoutHistoryPage />} />
                  <Route path="/exercises" element={<ExercisesPage />} />
                  <Route path="/nutrition" element={<NutritionScreen />} />
                  <Route path="/nutrition/plan" element={<NutritionPlanPage />} />
                  <Route path="/analytics" element={<AnalyticsScreen />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/coach" element={<CoachScreen />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/today" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </ErrorBoundary>
  );
}
