'use client';

import { RecoveryPage } from '@/components/recovery-page';

export default function AppError({
  retry,
  reset,
}: {
  retry?: () => void;
  reset: () => void;
}) {
  return (
    <RecoveryPage
      code="500"
      title="Something went wrong"
      message="Zoomigo could not load this page. Try again or return home."
      onRetry={retry ?? reset}
    />
  );
}
