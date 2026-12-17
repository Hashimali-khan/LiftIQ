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
