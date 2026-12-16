# Deploying the MHG Corporate Console

Target: **https://mhgconsole.mazcoenterprises.com**, on Vercel, against Neon.

Read `docs/01-architecture.md` for what the app is. This file is only how it
gets to a URL, and why the arrangement is shaped the way it is.

One thing worth stating before the steps, because it governs several of them:
**R2 says the console is never on the critical path.** Deploying it does not
change that. Inspire and InspiredREV mirror the registry and run from their
mirror; this URL going down must never mean a guest cannot check in. Nothing
here should ever grow into a request-time dependency for them.

---

## 1. What has to exist

| Thing | Where | Why |
|---|---|---|
| Neon `production` branch | already exists (the project's default) | the production registry — migrated and seeded, with the sunrise owner account already on it |
| Neon `dev` branch | §2 | so local work cannot burn a code in the system of record |
| Fine-grained GitHub PAT | §3 | Vercel cannot clone the private `@mcx/inn-code` over SSH |
| Vercel project | §4 — **done 2026-09-16** | |
| DNS record | §5 — **done 2026-09-16** | |

---

## 2. Split Neon

The project's default branch is called **`production`** — that is the database
`npm run sunrise` and every migration so far have run against. It keeps that
job. Local moves to a branch off it.

1. Neon console → the console's project → **Branches** → **New branch**.
   - Name: `dev`
   - **Auto-delete: Never.** The field defaults to a short expiry because it is
     meant for throwaway preview branches. This one holds your local
     development; letting it expire leaves `.env` pointing at a host that no
     longer resolves.
   - Parent: `production` (currently `ep-tiny-firefly-aeu5urar`, `us-east-2`)
   - **Branch data and schema** — yes, data — branching copies at the branch point, so the dev
     branch starts with the real portfolio and your existing account rather
     than an empty registry you would have to sunrise again.
2. Copy the dev branch's two connection strings: the **pooled** one (host ends
   `-pooler`) and the **direct** one.
3. In local `.env`, replace `DATABASE_URL` / `DIRECT_URL` with the dev pair.
   Next reads `.env` only at boot — restart `npm run dev`.

After this, the split is: `migrate dev` on a laptop moves the **dev** branch;
the `production` branch is migrated by the Vercel build (§4). They do not cross.

A consequence worth saying out loud: from here, **nothing you type advances the
production schema.** Only a production deploy does. That is the intent — it is
also why production should be left in a known-good state, which it currently is.

**Branches drift.** The dev branch is a snapshot, not a mirror. When it has
drifted far enough to stop being useful, delete it and branch again — that is
cheaper than reconciling two registries, and nothing of value lives only on
dev. Re-branching mints a **new endpoint host**, so local `.env` and the Vercel
Preview variables both need the new strings. That is the standing cost of the
split, and it is small.

---

## 3. The private dependency

`package.json` pins `@mcx/inn-code` to a tag over SSH:

```json
"@mcx/inn-code": "git+ssh://git@github.com/imazanka-mcx/mhg-icgenerator.git#v1.1.0"
```

That works on your Mac because your SSH key reaches `imazanka-mcx`. Vercel's
build container has no key. The credential must therefore live in the
environment, never in `package.json` — where it would be committed, and where
rotating it would be a commit.

1. GitHub → Settings → Developer settings → **Fine-grained personal access
   tokens** → Generate new token.
   - Resource owner: `imazanka-mcx`
   - Repository access: **Only select repositories** → `mhg-icgenerator`
   - Permissions: **Contents: Read-only**. Nothing else.
   - Expiry: set one. A token with no expiry is a credential nobody ever
     revisits.
2. Add it to Vercel as `INN_CODE_TOKEN` (§4), for **all three** environments.
3. `scripts/vercel-install.sh` rewrites `ssh://git@github.com/` to HTTPS with
   that token for the length of the build, then runs `npm ci`. The rewrite goes
   into the container's throwaway `~/.gitconfig`, not into the repo.

**When the token expires, the build fails at install with a permission error
that looks like a broken SSH key.** That is this, not your key.

Bumping the library is unchanged: tag in `mhg-icgenerator`,
`git push --follow-tags`, bump the ref here.

---

## 4. The Vercel project

Import `imazanka-mcx/mhg-console`. Framework preset: Next.js.

**Do not override the install or build commands in the dashboard** —
`vercel.json` sets both, so they stay reviewable in a diff:

```
installCommand  bash scripts/vercel-install.sh
buildCommand    bash scripts/vercel-build.sh
```

**Node version:** 22.x. Vercel reads `engines.node` from `package.json`, not
`.nvmrc`, which is why that field now exists.

**Function region:** set it to **Cleveland (`cle1`)**. Neon is in
`us-east-2`, and the default `iad1` puts every query on a cross-region round
trip for no reason. This app resolves grants from the database on every
request (`docs/01 §2.6`), so that latency lands on every page.

### Environment variables

Scope them per environment — this is the half of the Neon split that lives on
Vercel's side, and getting it wrong is how a preview deploy writes to the
production registry.

| Variable | Production | Preview + Development |
|---|---|---|
| `DATABASE_URL` | Neon **`production`**, pooled | Neon **`dev`**, pooled |
| `DIRECT_URL` | Neon **`production`**, direct | Neon **`dev`**, direct |
| `AUTH_SECRET` | its own `openssl rand -base64 48` | a different one |
| `INN_CODE_TOKEN` | the PAT from §3 | the same PAT |
| `CRON_SECRET` | its own random string | — (crons run on production only) |

`AUTH_SECRET` is deliberately not shared with your laptop. It signs the session
cookie and nothing else; separate values mean a local session and a production
session are simply unrelated. Rotating it signs everyone out of that
environment, which is the emergency lever if a cookie is ever suspect.

### What the build does

`scripts/vercel-build.sh`, in order:

1. `prisma generate` — every build, because the client is machine-specific and
   a stale one fails in production rather than at build.
2. `prisma migrate deploy` — **only when `VERCEL_ENV=production`.** A preview
   is somebody's branch; letting it migrate would mean opening a pull request
   could reach the production registry. Previews point at the dev branch and
   are migrated from a laptop.
3. `next build`.

---

## 5. DNS

Vercel → Project → Settings → Domains → add `mhgconsole.mazcoenterprises.com`.

At whoever holds `mazcoenterprises.com`. **The target is project-specific** —
Vercel no longer hands out the generic `cname.vercel-dns.com` for new projects,
so take the value from Vercel's Domains tab rather than from any runbook,
including this one. What this project resolved to, as of 2026-09-16:

```
CNAME   mhgconsole   b28e2d374f123233.vercel-dns-017.com.
```

Two things that waste an afternoon here. The host field is `mhgconsole`, not
the full name — most DNS panels append the zone to whatever you type, and
typing it out gives you `mhgconsole.mazcoenterprises.com.mazcoenterprises.com`,
which resolves to nothing and looks like propagation lag. And propagation lag
is real: until it clears, the name genuinely does not resolve anywhere, so
"name or service not known" is not evidence that the record is wrong.

Vercel issues the certificate once the record resolves.

**Live and verified 2026-09-16:** the domain serves `/login` over HTTPS.

---

## 6. First deploy — done 2026-09-16

There is **no sunrise step.** `npm run sunrise` refuses once any person exists,
and the production branch already holds your owner account — it is the same
database you have been signing into locally. Go to the URL and sign in.

Then, from your Mac with `.env` still pointing at production for one command,
or from the Vercel deployment logs:

- `npm run verify:groups` — read-only. Four ✓ and "no exceptions".
- Sign in, load `/portfolio`, `/groups`, `/people`.

If `/groups` 500s with a missing table, `migrate deploy` did not run — check
that the deploy was a production one and not a preview.

---

## 7. What is deliberately not here

- **One cron, and only as a safety net.** `/api/shell/cron` runs daily (Hobby's
  limit) and pushes any shell subscriber that fell behind. Every registry write
  already delivers on the spot; the cron only matters when a consumer was down.
- **No preview database seeding.** Previews share the dev branch. If that
  becomes a problem, the answer is a branch per preview, not a shared scratch
  database.
- **No shared database with Inspire or InspiredREV.** Identity reaches them on
  the shell stream (§8) and nothing else.

---

## 8. Wiring the shell stream — Inspire and InspiredREV (docs/01 §1.4)

Built 2026-10-03 across all three repos. Order matters only in one place: a
consumer's receiver must exist before the console pushes to it, so **consumers
deploy first.** A receiver with no secret set answers 401 to everything, so an
early deploy is harmless.

### On the Mac, before any deploy

The migrations in all three repos were written by hand in the Linux workspace
(the schema engine cannot run there), so the generated clients are stale until
this runs. In each repo, against its **dev** database:

```bash
# mhg-console
npx prisma migrate dev && npm run typecheck && npm test

# mhotels-inspire and mhg-inspiredrev
npx prisma migrate dev && npx tsc --noEmit && npm run test:registry
```

`migrate dev` should apply the new migration and report no drift. Until it
runs, `typecheck` reports errors about `shellEvent`, `shellSubscriber`,
`registryProperty`, `registryPropertyId` and friends — all missing generated
delegates, none real.

### Deploy, in this order

1. **Inspire** and **InspiredREV** — push `main`. Their builds run
   `prisma migrate deploy`. Both migrations are additive.
2. **The console** — push `main`. Production applies `*_shell_stream`. Add
   `CRON_SECRET` to the production environment first, or the cron answers 503.

### Subscribe the consumers — from the Mac, `.env` on production

```bash
npm run shell -- subscribe --name inspire \
  --url https://inspire.mazcoenterprises.com/api/registry/v1/shell --confirm
npm run shell -- subscribe --name inspiredrev \
  --url https://inspiredrev.mazcoenterprises.com/api/registry/v1/shell --confirm
```

Each prints a secret **once**. Set it in that consumer's Vercel project as
`REGISTRY_SHELL_SECRET` (production) and redeploy it. If either consumer has more
than one organization, also set `REGISTRY_ORG_ID`; with exactly one it is found
on its own.

### First delivery

```bash
npm run shell -- backfill --confirm    # announce every existing property once
npm run shell -- deliver
npm run shell -- subscribers           # both at the stream head, no errors
npm run shell -- show --code ALQBC     # the shell, and "current" for both
```

Then look: Inspire `/corporate` lists both codes under **From the MHG
registry** with **Stand up**; InspiredREV `/admin` lists both as
`registry · pipeline` with no Inspire key.

If a consumer answers `Signature does not match`, its `REGISTRY_SHELL_SECRET`
is not the one printed — rotate with `subscribe … --rotate --confirm` and set
the new one. `Could not reach` means the URL or the deploy. Either way nothing
is lost: the cursor waits, and the next `deliver` resumes from it.

## 9. Going live with the people stream — one account everywhere (docs/01 §2.8)

Three repos, four migrations, nothing destructive. Local accounts in Inspire and
InspiredREV keep working throughout.

### On the Mac, against each repo's **dev** database first

```bash
# mhg-console — role_crosswalk, role_link_choices, people_stream
npx prisma migrate dev && npm run typecheck && npm test && npm run db:seed

# mhotels-inspire — sales_role, registry_people
npx prisma migrate dev && npx tsc --noEmit && npm run test:registry

# mhg-inspiredrev — registry_people
npx prisma migrate dev && npx tsc --noEmit && npm run test:registry
```

### Deploy, in this order

1. **Inspire** and **InspiredREV** — push `main`. Both receivers ship before anything
   sends to them. No new environment variables: they reuse `REGISTRY_SHELL_SECRET`,
   and `REGISTRY_URL` defaults to production.
2. **The console** — push `main`, then seed production once (deploys migrate but do
   not seed):

   ```bash
   DATABASE_URL="<prod pooled>" DIRECT_URL="<prod direct>" npm run db:seed
   ```

### First delivery — from the Mac, `.env` on production

```bash
npm run shell -- backfill --confirm     # InspiredREV learns each property's groups
npm run shell -- deliver
npm run people -- backfill --confirm    # every existing person, once
npm run people -- deliver
npm run people -- subscribers           # both current, no errors
npm run people -- show --email <you>    # what each app receives
```

### Then

- Grant yourself (or `mhg@…`) access on People. Sign in to Inspire and InspiredREV
  with that email and the console password.
- Change the password under Account in either app; sign in to the other with the new one.
- Retire local placeholder accounts such as `corporate@mhotels.test` once a
  console-managed corporate admin can stand up properties.

If a consumer answers `Signature does not match` or `Could not reach`, it is the same
diagnosis as §8 — the people stream rides the same secret and host.

## 10. The whole field in the console (docs/01 §2.9)

No migrations. Deploy **the console first** this time — Inspire's Users flow calls the
new provisioning endpoint — then seed production for the two new roles:

```bash
DATABASE_URL="<console prod pooled>" DIRECT_URL="<console prod direct>" npm run db:seed
```

Then deploy Inspire and InspiredREV, and import each app's local accounts once. From
each repo, with that app's production database and its `REGISTRY_SHELL_SECRET` inline:

```bash
# mhotels-inspire, then mhg-inspiredrev
DATABASE_URL="…" DIRECT_URL="…" REGISTRY_SHELL_SECRET="…" npm run people:import             # dry run
DATABASE_URL="…" DIRECT_URL="…" REGISTRY_SHELL_SECRET="…" npm run people:import -- --confirm
```

The dry run lists who comes across and who is skipped. Afterwards everyone appears on
People under On property, and `npm run people -- subscribers` shows both apps current.

## 11. Corporate actions from the console — room types, rate programs, CNR companies (docs/01 §3.2)

No migrations for room types or rate programs (CNR adds one to Inspire, below). Order:

1. Deploy **Inspire and InspiredREV first** — each gains `POST /api/registry/v1/corporate`.
   Until they have, the console's Room types and Rate programs pages say the app doesn't
   take corporate actions yet. InspiredREV needs `REGISTRY_SHELL_SECRET` (it already has
   it for the shell stream) and a shell subscription row on the console.
2. Deploy the console, then seed production so the owner role picks up
   `roomtypes.manage` and `programs.manage` (the seed bumps the role's version):

   ```bash
   DATABASE_URL="<console prod pooled>" DIRECT_URL="<console prod direct>" npm run db:seed
   ```

Nothing new to configure: the console finds Inspire through its shell subscription
URL and signs with the same secret. A console person's decisions are credited to
their Inspire account when the people stream made one; the audit row names them either way.

**CNR partner companies (`/partners`, added 2026-12-12).** Same order. Inspire gains one
additive column, `company.rev_company_id`, applied by its build (`scripts/migrate-deploy.mjs`);
InspiredREV has no migration. The seed also gives the owner `partners.manage`. Fresh
install, so there is nothing to move: once live, add CNRs in the console; any global
company Inspire already has shows under **Only in Inspire** with **Add to master list**.

## 12. GMs and regional GMs in the console (docs/01 §2.10)

Console only: no migration, nothing to deploy in Inspire or InspiredREV first, and the
people stream is unchanged. After the console deploys, seed production so the GM role
gains `staff.manage` (the seed bumps it to version 2) and the Regional GM role exists:

```bash
DATABASE_URL="<console prod pooled>" DIRECT_URL="<console prod direct>" npm run db:seed
```

Every existing GM can then sign in to the console with their usual password and lands on
People, limited to their hotel. A regional GM is a **Regional GM** grant on a group,
given from People by corporate.

**GL chart, integrations, stand-up (`/gl-chart`, `/integrations`, `/stand-up`, added
2026-12-16).** Same order: deploy Inspire first (no migration), then the console, then
`npm run db:seed` so the owner gets `gl.manage`, `integrations.manage` and
`property.standup`. Inspire's `/admin/gl-chart`, `/admin/integrations` and
`/admin/stand-up` then redirect here. A GL mapping records who made it, so the person
needs an Inspire account from the people stream (any Inspire grant gives one).
