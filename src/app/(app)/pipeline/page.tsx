"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageContainer } from '@/components/shell';
import { Skeleton } from '@/components/ui';
import { PipelineBoard } from '@/components/pipeline/PipelineBoard';
import DealsView from '@/components/deals/DealsView';

// One page, two views: the lead board (default) and the deals list (?view=deals).
function PipelineSwitcher() {
  const view = useSearchParams().get('view');
  return view === 'deals' ? <DealsView /> : <PipelineBoard />;
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <PageContainer width="full">
          <Skeleton className="h-64 w-full" />
        </PageContainer>
      }
    >
      <PipelineSwitcher />
    </Suspense>
  );
}
