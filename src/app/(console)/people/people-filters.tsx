'use client';

/**
 * Search and filters for the People list. A plain GET form, so the URL holds
 * the view and a filtered list can be bookmarked or shared. Selects apply on
 * change; the search box applies on Enter.
 */
export function PeopleFilters({
  view,
  q,
  status,
  at,
  statuses,
  places,
}: {
  view: string;
  q: string;
  status: string;
  at: string;
  statuses: readonly string[];
  places: { value: string; label: string; scope: string }[];
}) {
  const submit = (e: React.ChangeEvent<HTMLSelectElement>) => e.currentTarget.form?.requestSubmit();
  const groups = places.filter((p) => p.scope === 'group');
  const properties = places.filter((p) => p.scope === 'property');
  const field =
    'rounded border border-slate-300 bg-white py-1.5 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

  return (
    <form action="/people" method="get" role="search" className="mt-4 flex flex-wrap items-center gap-2">
      {view !== 'corporate' ? <input type="hidden" name="view" value={view} /> : null}
      <label className="sr-only" htmlFor="people-q">
        Search by name or email
      </label>
      <input
        id="people-q"
        type="search"
        name="q"
        defaultValue={q}
        placeholder="Search name or email"
        className={`${field} w-64 px-3 placeholder:text-slate-400`}
      />
      <label className="sr-only" htmlFor="people-status">
        Status
      </label>
      <select id="people-status" name="status" defaultValue={status} onChange={submit} className={`${field} pl-3 pr-8`}>
        <option value="">Any status</option>
        {statuses.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {places.length > 0 ? (
        <>
          <label className="sr-only" htmlFor="people-at">
            Property or group
          </label>
          <select id="people-at" name="at" defaultValue={at} onChange={submit} className={`${field} max-w-xs pl-3 pr-8`}>
            <option value="">All properties and groups</option>
            {groups.length ? (
              <optgroup label="Groups">
                {groups.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {properties.length ? (
              <optgroup label="Properties">
                {properties.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </>
      ) : null}
      <button type="submit" className="sr-only">
        Search
      </button>
      {q || status || at ? (
        <a href={view === 'corporate' ? '/people' : `/people?view=${view}`} className="text-xs text-slate-500 hover:text-slate-900 hover:underline">
          Clear
        </a>
      ) : null}
    </form>
  );
}
