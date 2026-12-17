import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ActiveWorkoutScreen } from '../components/ActiveWorkoutScreen';
import { useProfile } from '../hooks/useProfile';
import { formatWeight } from '../lib/units';
import { INITIAL_WORKOUT_SESSION } from '../data/mockData';

interface WorkoutStats {
  durationMinutes: number;
  tonnageKg: number;
  prCount: number;
}

/** Hosts the existing logger. Stage 2 replaces the mock session with the real :id row. */
export const LiveWorkoutPage: React.FC = () => {
  const navigate = useNavigate();
  const { unit } = useProfile();
  const [stats, setStats] = useState<WorkoutStats | null>(null);

  return (
    <div className="min-h-screen bg-[#131315]">
      <ActiveWorkoutScreen
        session={INITIAL_WORKOUT_SESSION}
        onBack={() => navigate('/workouts')}
        onFinish={setStats}
      />
      {stats && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
          <div className="bg-[#1c1b1d] border border-[#f97316]/50 rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-[0_0_32px_rgba(249,115,22,0.3)] text-center">
            <div className="w-14 h-14 rounded-full bg-[#94de2d]/20 border border-[#94de2d]/40 mx-auto flex items-center justify-center text-[#94de2d]">
              <span className="material-symbols-outlined text-3xl">emoji_events</span>
            </div>
            <div>
              <h3 className="font-['Space_Grotesk'] text-xl font-bold text-[#e5e1e4]">
                Session Recorded!
              </h3>
              <p className="text-xs text-[#e0c0b1]/80 mt-1">
                {formatWeight(stats.tonnageKg, unit, 0)} volume accumulated. {stats.prCount > 0 ? `${stats.prCount} new Personal Record verified!` : 'Session committed to Supabase.'}
              </p>
            </div>

            <div className="bg-[#0e0e10] p-3 rounded-xl border border-[#201f22] grid grid-cols-3 gap-2 text-center font-['Space_Grotesk'] text-xs">
              <div>
                <span className="text-[#a78b7d] block text-[10px]">TIME</span>
                <span className="font-bold text-[#e5e1e4]">{stats.durationMinutes}m</span>
              </div>
              <div>
                <span className="text-[#a78b7d] block text-[10px]">TONNAGE</span>
                <span className="font-bold text-[#94de2d]">{formatWeight(stats.tonnageKg, unit, 0)}</span>
              </div>
              <div>
                <span className="text-[#a78b7d] block text-[10px]">BURNT</span>
                <span className="font-bold text-[#f97316]">{Math.round(stats.durationMinutes * 9.5)} kcal</span>
              </div>
            </div>

            <button
              onClick={() => navigate('/analytics')}
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#f97316] to-[#94de2d] font-['Space_Grotesk'] text-xs font-bold uppercase tracking-wider text-[#341100] shadow-lg cursor-pointer"
            >
              Sync with Kinetics
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
