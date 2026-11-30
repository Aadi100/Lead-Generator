"use client";

import { useRouter } from 'next/navigation';
import { SegmentedControl } from '@/components/ui';

export type ReportsTab = 'working' | 'activity';

/** Switches the Reports page between "What is working" (charts) and "What happened" (the timeline). Lives in each view's page header. */
export default function ReportsTabs({ value }: { value: ReportsTab }) {
  const router = useRouter();
  return (
    <SegmentedControl<ReportsTab>
      label="Reports view"
      value={value}
      onChange={(v) => router.replace(v === 'activity' ? '/analytics?tab=activity' : '/analytics', { scroll: false })}
      options={[
        { id: 'working', label: 'What is working' },
        { id: 'activity', label: 'What happened' },
      ]}
    />
  );
}
