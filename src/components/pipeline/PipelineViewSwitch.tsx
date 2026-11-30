"use client";

import { useRouter } from 'next/navigation';
import { SegmentedControl } from '@/components/ui';

export type PipelineView = 'board' | 'deals';

/** Switches the Pipeline page between the lead board and the deals list. Lives in each view's page header. */
export default function PipelineViewSwitch({ value }: { value: PipelineView }) {
  const router = useRouter();
  return (
    <SegmentedControl<PipelineView>
      label="Pipeline view"
      value={value}
      onChange={(v) => router.replace(v === 'deals' ? '/pipeline?view=deals' : '/pipeline', { scroll: false })}
      options={[
        { id: 'board', label: 'Board' },
        { id: 'deals', label: 'Deals list' },
      ]}
    />
  );
}
