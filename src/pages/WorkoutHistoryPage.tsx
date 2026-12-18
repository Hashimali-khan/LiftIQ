import React from 'react';
import { Link } from 'react-router-dom';
import { Icon, pageClass } from '../components/ui';
import { HistoryList } from '../components/workouts/HistoryList';

export const WorkoutHistoryPage: React.FC = () => (
  <div className={pageClass}>
    <Link to="/workouts" className="inline-flex items-center gap-1 text-xs font-bold text-outline hover:text-on-surface">
      <Icon name="arrow_back" className="text-[16px]" /> Workouts
    </Link>
    <HistoryList />
  </div>
);
