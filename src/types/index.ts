export interface MealItem {
  id: string;
  name: string;
  weightG: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface MealGroup {
  id: string;
  type: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  title: string;
  time: string;
  description: string;
  calories: number;
  proteinG: number;
  isExpanded?: boolean;
  isRecent?: boolean;
  items: MealItem[];
}

export interface WeightRecord {
  date: string;
  dayLabel: string;
  dayNumber: string;
  weightKg: number;
  deltaKg: number;
  rollingAvg7dKg: number;
  tag: string;
  standardConditions: boolean;
}

export interface CoachChatMessage {
  id: string;
  sender: 'ai' | 'user';
  timestamp: string;
  content: string;
  subType?: 'sparkline' | 'telemetry' | 'recommendation';
  sparklineData?: {
    label: string;
    value: string;
    tag: string;
    sublabel: string;
  };
  telemetryData?: {
    shoulderRecov: number;
    tricepLoad: number;
    actionLabel: string;
  };
}

/** Response of POST /api/v1/food/estimate. */
export interface MealEstimate {
  title: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  items: {
    name: string;
    weight_g: number;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
  }[];
}
