import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AI_TIMEOUT_MS, api } from '../lib/api';
import { chatHistory } from '../lib/coach';
import { localDateISO, timeZone } from '../lib/dates';
import type { ChatMessage, CoachReply, PlateauAlert, Suggestion, WeeklyPlan } from '../types/coach';
import type { Equipment } from '../types/vocab';
import { statsKey } from './useStats';
import { useUserId } from './useUserId';

// The rules answer at once. Only the wording may come from the AI, so a list is loaded twice:
// first with the rule's own texts, then, on the coach screen only, with the AI's texts.

function useCoachList<T>(path: string, explain: boolean, ids?: string[]) {
  const userId = useUserId();
  const query = (withAi: boolean) => {
    const params = new URLSearchParams({ tz: timeZone(), explain: String(withAi) });
    ids?.forEach((id) => params.append('exercise_id', id));
    return {
      // Below statsKey: every change to a log invalidates it.
      queryKey: [...statsKey(userId), 'coach', path, withAi, ids, localDateISO()],
      queryFn: () => api<T[]>(`${path}?${params}`, withAi ? { timeoutMs: AI_TIMEOUT_MS } : {}),
    };
  };
  const enabled = userId !== '' && ids?.length !== 0;
  const rules = useQuery({ ...query(false), enabled, placeholderData: keepPreviousData });
  // A failure here only means that the rule's own texts stay.
  const explained = useQuery({ ...query(true), enabled: enabled && explain && Boolean(rules.data?.length), retry: false });
  return { ...rules, data: explained.data ?? rules.data, explaining: explained.isFetching && !explained.data };
}

/** The next target of every exercise trained recently. The most interesting one comes first. */
export const useSuggestions = (explain = false) => useCoachList<Suggestion>('/coach/suggestions', explain);

/** The same for the exercises of a workout. Never waits for the AI. */
export const useSuggestionsFor = (exerciseIds: string[]) =>
  useCoachList<Suggestion>('/coach/suggestions', false, [...new Set(exerciseIds)].sort());

export const usePlateaus = (explain = false) => useCoachList<PlateauAlert>('/coach/plateaus', explain);

/** A value that lives until the page is reloaded or the user signs out, also when the screen is left. */
function useKept<T>(name: string, initial: T) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const queryKey = ['kept', userId, name];
  const { data = initial } = useQuery<T>({ queryKey, queryFn: () => initial, initialData: initial, staleTime: Infinity, gcTime: Infinity });
  return [data, (change: (value: T) => T) => {
    queryClient.setQueryData<T>(queryKey, (value) => change(value ?? initial));
  }] as const;
}

const NO_MESSAGES: ChatMessage[] = [];

export function useCoachChat() {
  const [messages, setMessages] = useKept('coach-chat', NO_MESSAGES);
  const send = useMutation({
    mutationFn: ({ content, history }: { id: string; content: string; history: ChatMessage[] }) =>
      api<CoachReply>(`/coach/chat?${new URLSearchParams({ tz: timeZone() })}`, {
        method: 'POST',
        timeoutMs: AI_TIMEOUT_MS,
        body: { message: content, history: chatHistory(history) },
      }),
    onMutate: ({ id, content }) =>
      setMessages((all) => [...all, { id, role: 'user', content, at: new Date().toISOString() }]),
    onSuccess: ({ reply, recommendations, lifts }) =>
      setMessages((all) => [...all, {
        id: crypto.randomUUID(), role: 'assistant', content: reply, recommendations, lifts, at: new Date().toISOString(),
      }]),
    // An unanswered question is taken back, so the next one does not look like the second in a row.
    onError: (_error, { id }) => setMessages((all) => all.filter((message) => message.id !== id)),
  });
  return { messages, send, clear: () => { send.reset(); setMessages(() => NO_MESSAGES); } };
}

export interface WeeklyPlanChoice {
  days_per_week: number;
  equipment: Equipment[];
}

export function useWeeklyPlan() {
  // Every day has its template id from the start, so saving it twice cannot create a copy.
  const [kept, setKept] = useKept<{ plan: WeeklyPlan; templateIds: string[] } | null>('weekly-plan', null);
  const create = useMutation({
    mutationFn: (body: WeeklyPlanChoice) =>
      api<WeeklyPlan>('/coach/weekly-plan', { method: 'POST', timeoutMs: AI_TIMEOUT_MS, body }),
    onSuccess: (plan) => setKept(() => ({ plan, templateIds: plan.days.map(() => crypto.randomUUID()) })),
  });
  return { kept, create };
}
