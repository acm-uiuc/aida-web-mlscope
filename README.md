# SIGAIDA website

The SIGAIDA club site is a static Next.js export. GitHub Pages serves it, and the browser uses FastAPI for live projects. Supabase supplies email sign-in, PostgreSQL, and image storage.

| Path | Purpose |
| --- | --- |
| `frontend/` | Public pages, project archive, moderator tools, and the Tiptap editor |
| `backend/` | FastAPI routes, project permissions, and document validation |
| `supabase/migrations/` | Database migrations, including the projects tables and private image bucket |
| `ml_scope/` | Original standalone ML Scope site, copied into the frontend export by the build script |

## Run locally

Use Node.js 22, Python 3.12, and Docker. From the repository root, start Docker and run:

```sh
npx --yes supabase@3.4.0 start
```

The CLI starts Postgres, Auth, Storage, Supabase Studio, and a test email inbox. A fresh database applies the migrations automatically. The first start downloads the Docker images. Use `npx --yes supabase@3.4.0 status` to see the local URLs and keys.

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`. Set these values from the CLI output:

| App variable | Supabase value |
| --- | --- |
| `DATABASE_URL` | Database URL, normally `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_URL` | Project URL, normally `http://127.0.0.1:54321` |
| `SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (or the legacy anon key) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side secret key or legacy service-role key |

Leave `FRONTEND_ORIGINS` and `NEXT_PUBLIC_API_URL` set to the local defaults. Keep the database connection string and the server-side key in the backend env file.

Run the backend in one terminal and the frontend in another.

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

```sh
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000/projects/` and sign in with a test email. Open the [local email inbox](http://127.0.0.1:54324) and click the magic link there. To grant moderator access, find the signed-in user’s ID under **Authentication → Users** in [local Supabase Studio](http://127.0.0.1:54323), then run this in the SQL editor:

```sql
insert into sigaida.moderators (user_id)
values ('replace-with-their-user-id')
on conflict do nothing;
```

Moderators can create a private project from the Projects page and share its code with the team. Members can enter that code, edit the project, and save it as public or private. Once members have joined, rotating the code only prevents new joins using the old code.

Use **Fall 2026 awards** in the Moderator panel to assign first, second, and third place to published Fall 2026 projects. A slot stays empty until assigned. Making a winning project private or moving it to a different semester clears its award.

In project edit mode, teams can add a Google Slides link, upload a presentation PDF up to 4 MB, or use both. PDFs follow the project's visibility. Google Slides access depends on the deck's sharing settings.

Stop Supabase with `npx --yes supabase@3.4.0 stop`. The local data is preserved. To add a schema change, run `npx --yes supabase@3.4.0 migration new <name>` and add the SQL to the generated file. Apply pending migrations to a running local database with `npx --yes supabase@3.4.0 migration up`.

### Google sign-in

Email sign-in works with the default local setup. To enable Google locally:

1. In Google Cloud, create an OAuth client of type **Web application**. Add `http://127.0.0.1:54321/auth/v1/callback` to its authorized redirect URIs. If your Google app is in Testing, add the accounts you’ll use to its test users.
2. Put the OAuth client ID and secret in the ignored file `supabase/.env` as `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`. Add this block under `auth` in your local `supabase/config.jsonc`:

   ```json
   "external": {
     "google": {
       "enabled": true,
       "client_id": "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)",
       "secret": "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)"
     }
   }
   ```

3. Restart Supabase with the CLI and reopen the sign-in dialog. The **Sign in with Google** button enables itself when Supabase reports that Google is available.

For production, enable Google under **Authentication → Sign In / Providers** in the hosted Supabase dashboard and put the production OAuth credentials there. Add the exact callback URL shown by Supabase to the Google OAuth client’s authorized redirect URIs. Keep the Google client secret out of the frontend and Git.

## Deploy

1. Create a hosted Supabase project. From the repo root, log in, link the hosted project, and apply the migrations. This applies the schema and creates the private image bucket. Local accounts, projects, and uploaded images stay local.

   ```sh
   npx --yes supabase@3.4.0 login
   npx --yes supabase@3.4.0 link --project-ref <project-ref>
   npx --yes supabase@3.4.0 db push --remote
   ```

2. Deploy `backend/` to a Python host that supports HTTPS. Install with `pip install -r requirements.txt` and start with `uvicorn main:app --host 0.0.0.0 --port "$PORT"` if the host supplies `PORT`. Set the backend environment variables there with the hosted Supabase values, including `FRONTEND_ORIGINS=https://aida.acm.illinois.edu`.
3. In Supabase Auth, set the production Site URL to `https://aida.acm.illinois.edu` and add `https://aida.acm.illinois.edu/projects/**` to Redirect URLs. Set up SMTP before inviting members.
4. In GitHub, set the values from `frontend/.env.example` as repository **Actions variables**, using the deployed HTTPS API URL. Optionally set the confirmed SIGAIDA Instagram URL. The footer links to ACM’s Instagram until that variable is set. Only the public Supabase key belongs in frontend settings.
5. Under **Settings → Pages**, use **GitHub Actions** as the publishing source and retain the custom domain. The workflow builds on pull requests and publishes the static export from `reorganize-site`. With no API URL configured, the public pages and ML Scope still publish while the Projects page shows that its server is pending.

### Current FastAPI deployment

The ACM site uses the [Vercel FastAPI deployment](https://fastapi-python-boilerplate-virid-psi.vercel.app/health). Vercel deploys the [backend repository](https://github.com/AneeshKalla/fastapi-python-boilerplate) from its `main` branch. When updating the backend, copy the committed `backend/main.py`, `backend/content.py`, and `backend/requirements.txt` from this repository into that repository and push. Vercel stores the hosted Supabase settings and allows frontend requests from `https://aida.acm.illinois.edu`.

`npm run build` from `frontend/` writes the export to `frontend/out/`. Project links use `/projects/view/?id=…` so new projects open directly without a frontend rebuild. Uploaded writeup images go through the same access checks as their project. Demo videos are provided by external hosts, so their privacy also depends on the video host’s settings.

### Publishing the GitHub Pages copy

The public [Pages repository](https://github.com/AneeshKalla/sigaida-website-pages) contains the generated frontend. Build with `NEXT_PUBLIC_BASE_PATH=/sigaida-website-pages` and the hosted Supabase public values. Set `NEXT_PUBLIC_API_URL` to the deployed FastAPI HTTPS URL, or explicitly set it to an empty string to publish without the project archive. Copy `frontend/out/` to the root of the Pages repository's `main` branch, keep an empty `.nojekyll` file there, and push. GitHub Pages publishes that branch.
