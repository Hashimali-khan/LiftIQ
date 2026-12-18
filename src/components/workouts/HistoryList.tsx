import React from 'react';
import { Link } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useWorkoutHistory } from '../../hooks/useWorkoutHistory';
import { formatDay, formatMinutes } from '../../lib/dates';
import { formatWeight } from '../../lib/units';
import { summarize } from '../../lib/workoutStats';
import { cardClass, Empty, Icon, LoadError, Loading, plainButton } from '../ui';

export const HistoryList: React.FC = () => {
  const { unit } = useProfile();
  const { data, isPending, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = useWorkoutHistory();

  if (isPending) return <Loading label="Loading your workouts…" />;
  if (!data) return <LoadError what="your workouts" error={error} onRetry={refetch} />;
  const workouts = data.pages.flatMap((page) => page.workouts);
  if (workouts.length === 0) return <Empty>Finished workouts appear here.</Empty>;

  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {workouts.map((workout) => {
          const { minutes, volumeKg, exercises, prs } = summarize(workout);
          return (
            <li key={workout.id}>
              <Link to={`/workouts/${workout.id}`}
                className={`${cardClass} p-4 flex items-center justify-between gap-3 hover:bg-surface-container transition-colors`}>
                <span className="min-w-0">
                  <span className="block font-headline text-sm font-bold text-on-surface truncate">{workout.name}</span>
                  <span className="block text-xs text-outline mt-0.5">
                    {[
                      formatDay(workout.started_at),
                      formatMinutes(minutes ?? 0),
                      `${exercises} ${exercises === 1 ? 'exercise' : 'exercises'}`,
                      formatWeight(volumeKg, unit, 0),
                    ].join(' · ')}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {prs > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-primary-container/20 text-primary-container font-headline text-[11px] font-bold">
                      {`${prs} ${prs === 1 ? 'PR' : 'PRs'}`}
                    </span>
                  )}
                  <Icon name="chevron_right" className="text-[18px] text-outline" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {isFetchNextPageError && <LoadError what="more workouts" error={error} onRetry={fetchNextPage} />}
      {hasNextPage && !isFetchNextPageError && (
        <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className={`${plainButton} w-full`}>
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </div>
  );
};
