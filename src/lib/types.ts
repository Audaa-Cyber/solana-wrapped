export type WrappedResult = {
  address: string;
  year: number;
  generatedAt: string;
  source: string;
  transactionCount: number;
  activeDays: number;
  firstActivity: string | null;
  lastActivity: string | null;
  monthlyActivity: number[];
  busiestMonth: string | null;
  totalFeesSol: number;
  topActivityTypes: { name: string; count: number }[];
  frequentWallets: { address: string; interactions: number }[];
  truncated: boolean;
  warnings: string[];
};
