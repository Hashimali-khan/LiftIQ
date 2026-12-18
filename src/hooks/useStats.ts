import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { AI_TIMEOUT_MS, api, apiBlob } from '../lib/api';
import { localDateISO, timeZone } from '../lib/dates';
import type {
  Dashboard, ExerciseTrend, MuscleVolumes, Period, RangeKey, Report, ReportSummary, TrainedExercise, WeekVolume, WeightTrend,
} from '../types/stats';
import { useDebounced } from './useDebounced';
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

/** Long enough to page past a report without spending an AI request on it. */
const SUMMARY_DELAY_MS = 1200;

/** The AI summary of a finished report. Written the first time it is asked for, so it may take a while. */
export function useReportSummary(report: Report) {
  const userId = useUserId();
  const { current } = report.metrics;
  const wanted = report.id !== null && report.ai_summary === null
    && current.sessions + current.logged_food_days + current.weigh_ins > 0;
  const settledId = useDebounced(report.id, SUMMARY_DELAY_MS);
  const { data, isFetching } = useQuery({
    queryKey: [...statsKey(userId), 'summary', report.id],
    enabled: wanted && settledId === report.id,
    queryFn: () => api<ReportSummary | null>(`/reports/${report.id}/summary`, { method: 'POST', timeoutMs: AI_TIMEOUT_MS }),
    // Null means "not now". Asking again straight away would only use up the AI limit.
    staleTime: 10 * 60_000,
    retry: false,
  });
  return { summary: report.ai_summary ?? data ?? null, writing: isFetching };
}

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
