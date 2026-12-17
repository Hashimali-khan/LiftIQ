import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AnalyticsScreen } from './components/AnalyticsScreen';
import { AppLayout } from './components/AppLayout';
import { AuthScreen } from './components/AuthScreen';
import { CoachScreen } from './components/CoachScreen';
import { NutritionScreen } from './components/NutritionScreen';
import { GuestOnly, RequireOnboarded, RequireUser } from './components/RouteGuards';
import { TodayScreen } from './components/TodayScreen';
import { WorkoutsScreen } from './components/WorkoutsScreen';
import { AuthProvider } from './context/AuthContext';
import { ExercisesPage } from './pages/ExercisesPage';
import { NutritionPlanPage } from './pages/NutritionPlanPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkoutHistoryPage } from './pages/WorkoutHistoryPage';
import { WorkoutPage } from './pages/WorkoutPage';

export default function App() {
  const navigate = useNavigate();

  return (
    <AuthProvider>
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
              <Route
                path="/today"
                element={<TodayScreen onStartWorkout={() => navigate('/workouts')} onNavigateTab={(tab) => navigate(`/${tab}`)} />}
              />
              <Route path="/workouts" element={<WorkoutsScreen />} />
              <Route path="/workouts/history" element={<WorkoutHistoryPage />} />
              <Route path="/exercises" element={<ExercisesPage />} />
              <Route path="/nutrition" element={<NutritionScreen />} />
              <Route path="/nutrition/plan" element={<NutritionPlanPage />} />
              <Route path="/analytics" element={<AnalyticsScreen />} />
              <Route path="/reports" element={<PlaceholderPage title="Reports" />} />
              <Route path="/coach" element={<CoachScreen />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/today" replace />} />
      </Routes>
    </AuthProvider>
  );
}
