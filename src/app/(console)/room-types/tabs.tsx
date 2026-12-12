import Link from 'next/link';

/** Requests | Coding standard, under one heading. Plain links: each is a page. */
export function RoomTypeTabs({ current, canDecide, canCode }: { current: 'requests' | 'coding'; canDecide: boolean; canCode: boolean }) {
  const tabs = [
    ...(canDecide ? [{ key: 'requests', href: '/room-types', label: 'Requests' }] : []),
    ...(canCode ? [{ key: 'coding', href: '/room-types/coding', label: 'Coding standard' }] : []),
  ];
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold text-slate-900">Room types</h1>
      <p className="mt-1 text-sm text-slate-600">
        Hotels submit room type changes from Inspire. They are decided here and go live in Inspire the moment you approve.
        A hotel’s own room types are on its portfolio page.
      </p>
      <nav className="mt-4 flex gap-1 border-b border-slate-200 text-sm">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={t.key === current ? 'page' : undefined}
            className={
              t.key === current
                ? '-mb-px border-b-2 border-brand-600 px-3 py-2 font-medium text-slate-900'
                : 'px-3 py-2 text-slate-600 hover:text-slate-900'
            }
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function Unreachable({ error }: { error: string }) {
  return (
    <div className="rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800">{error}</div>
  );
}
