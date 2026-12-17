import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { api, apiBlob } from '../lib/api';
import { localDateISO, timeZone } from '../lib/dates';
import type {
  Dashboard, ExerciseTrend, MuscleVolumes, Period, RangeKey, Report, TrainedExercise, WeekVolume, WeightTrend,
} from '../types/stats';
import { useUserId } from './useUserId';

/** Everything the server calculates from the logs. Every change to a log invalidates all of it. */
export const statsKey = (userId: string) => ['stats', userId] as const;

const withZone = (params: Record<string, string> = {}) => new URLSearchParams({ ...params, tz: timeZone() });

function useStats<T>(key: string, path: string, params?: Record<string, string>, enabled = true) {
  const userId = useUserId();
  return useQuery({
    // The date is part of the key, so nothing from yesterday is shown after midnight.
    queryKey: [...statsKey(userId), key, path, params, localDateISO()],
    enabled: enabled && userId !== '',
    queryFn: () => api<T>(`${path}?${withZone(params)}`),
    // Keeps the old chart on screen while another range or period loads.
    placeholderData: keepPreviousData,
  });
}

export const useDashboard = () => useStats<Dashboard>('dashboard', '/reports/dashboard');
export const useWeightTrend = (range: RangeKey) => useStats<WeightTrend>('weight', '/weights/trend', { range });
export const useTrainedExercises = () => useStats<TrainedExercise[]>('trained', '/analytics/exercises');
export const useExerciseTrend = (id: string | undefined, range: RangeKey) =>
  useStats<ExerciseTrend>('exercise', `/analytics/exercise/${id}`, { range }, id !== undefined);
export const useMuscleVolume = (range: RangeKey) => useStats<MuscleVolumes>('muscles', '/analytics/muscle-volume', { range });
export const useWeeklyVolume = (weeks: number) =>
  useStats<WeekVolume[]>('weeks', '/analytics/weekly-volume', { weeks: String(weeks) });

const reportPath = (period: Period) => (period === 'week' ? '/reports/weekly' : '/reports/monthly');
/** Any day of the period selects it. */
const reportParams = (period: Period, day: string): Record<string, string> =>
  period === 'week' ? { start: day } : { month: day.slice(0, 7) };

export const useReport = (period: Period, day: string) =>
  useStats<Report>('report', reportPath(period), reportParams(period, day));

export function useDownloadReport() {
  return useMutation({
    mutationFn: async ({ period, start }: Pick<Report, 'period' | 'start'>) => {
      const file = await apiBlob(`${reportPath(period)}/pdf?${withZone(reportParams(period, start))}`);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `liftiq-${period}-${start}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000); // Safari still reads it after the click
    },
  });
}
