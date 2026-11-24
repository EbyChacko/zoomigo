import { RecoveryPage } from '@/components/recovery-page';

export default function NotFound() {
  return (
    <RecoveryPage
      code="404"
      title="Page not found"
      message="This link may have changed or the page may have been removed."
    />
  );
}
