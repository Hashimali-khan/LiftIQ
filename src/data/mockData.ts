import { WeightRecord, CoachChatMessage } from '../types';

export const INITIAL_WEIGHT_HISTORY: WeightRecord[] = [
  {
    date: '2026-10-11',
    dayLabel: 'Wed',
    dayNumber: '11',
    weightKg: 78.4,
    deltaKg: -0.2,
    rollingAvg7dKg: 78.6,
    tag: 'Normal Routine',
    standardConditions: true,
  },
  {
    date: '2026-10-10',
    dayLabel: 'Tue',
    dayNumber: '10',
    weightKg: 78.6,
    deltaKg: 0.1,
    rollingAvg7dKg: 78.7,
    tag: 'Rest Day',
    standardConditions: true,
  },
  {
    date: '2026-10-09',
    dayLabel: 'Mon',
    dayNumber: '09',
    weightKg: 78.5,
    deltaKg: -0.4,
    rollingAvg7dKg: 78.9,
    tag: 'High Carb Refeed',
    standardConditions: true,
  },
  {
    date: '2026-10-08',
    dayLabel: 'Sun',
    dayNumber: '08',
    weightKg: 78.9,
    deltaKg: 0.0,
    rollingAvg7dKg: 79.0,
    tag: 'Leg Hypertrophy',
    standardConditions: true,
  },
  {
    date: '2026-10-07',
    dayLabel: 'Sat',
    dayNumber: '07',
    weightKg: 78.9,
    deltaKg: -0.3,
    rollingAvg7dKg: 79.1,
    tag: 'Active Recovery',
    standardConditions: true,
  },
];

export const INITIAL_COACH_MESSAGES: CoachChatMessage[] = [
  {
    id: 'msg-1',
    sender: 'ai',
    timestamp: '18:42',
    content: 'Hey Alex! Impressive Push workout today. You hit 87.5kg on Incline Bench with RIR 1, which boosts your calculated 1RM to 102.5kg.',
    subType: 'sparkline',
    sparklineData: {
      label: 'Upper Clavicular Volume',
      value: '+12.4%',
      tag: 'Macro Cycle Peak',
      sublabel: 'vs last 4-wk avg',
    },
  },
  {
    id: 'msg-2',
    sender: 'user',
    timestamp: '18:44',
    content: 'Should I do heavy dips or cable flyes for my 4th exercise on Friday?',
  },
  {
    id: 'msg-3',
    sender: 'ai',
    timestamp: '18:45',
    content: 'Based on your shoulder fatigue score (68% recovered) and tricep load this micro-cycle, I strongly advise High-to-Low Cable Flyes.\n\nThis selectively isolates the lower sternal costal fibers without compounding anterior capsule shear while your triceps are near neural exhaustion.',
    subType: 'telemetry',
    telemetryData: {
      shoulderRecov: 68,
      tricepLoad: 9.2,
      actionLabel: 'Auto-Swap in Friday Routine',
    },
  },
];
