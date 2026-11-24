import Image from 'next/image';
import Link from 'next/link';

export function RecoveryPage({
  code,
  title,
  message,
  onRetry,
}: {
  code: '404' | '500';
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <main className="auth-shell">
      <div className="auth-backdrop" aria-hidden="true" />
      <section className="auth-card text-center">
        <Image
          src="/zoomigo-logo.png"
          alt="Zoomigo"
          width={250}
          height={66}
          className="mx-auto mb-6 h-auto w-44"
        />
        <span className="rounded-full bg-[#FFE66D] px-3 py-1 text-sm font-black text-[#202A44]">
          {code}
        </span>
        <h1 className="mt-4 font-heading text-3xl font-black text-[#202A44]">
          {title}
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#526078]">
          {message}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="action-btn justify-center bg-[#202A44] text-white"
            >
              Try again
            </button>
          )}
          <Link
            href="/"
            className="action-btn justify-center border bg-white text-[#202A44]"
          >
            Go to Zoomigo home
          </Link>
        </div>
      </section>
    </main>
  );
}
