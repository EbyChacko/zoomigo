'use client';

import { RecoveryPage } from '@/components/recovery-page';
import './globals.css';

export default function GlobalError({
  retry,
  reset,
}: {
  retry?: () => void;
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <RecoveryPage
          code="500"
          title="Zoomigo could not load"
          message="Try again or return to the Zoomigo home page."
          onRetry={retry ?? reset}
        />
      </body>
    </html>
  );
}
