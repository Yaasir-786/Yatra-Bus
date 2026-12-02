import Link from 'next/link';
import { ArrowLeft, Bus } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-[24px] border border-[#E8EDF5] bg-white p-8 text-center shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF3FC] text-[#0B6FD0]">
          <Bus className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">Page Not Found</h1>
        <p className="mt-2 text-sm text-[#64748B]">
          The route or page you requested could not be found.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B6FD0] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(11,111,208,0.22)] hover:bg-[#095BAD]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
      </div>
    </div>
  );
}
