# SIGAIDA website

The SIGAIDA club site is a static Next.js export. GitHub Pages serves it, and the browser uses FastAPI for live projects. Supabase supplies email sign-in, PostgreSQL, and image storage.

| Path | Purpose |
| --- | --- |
| `frontend/` | Public pages, project archive, moderator tools, and the Tiptap editor |
| `backend/` | FastAPI routes, project permissions, and document validation |
| `supabase/schema.sql` | Database tables and private image bucket |
| `ml_scope/` | Original standalone ML Scope site, copied into the frontend export by the build script |

## Run locally

Use Node.js 22 and Python 3.12.

1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor. Keep the `sigaida` schema out of the Supabase Data API’s exposed schemas.
2. In Supabase Auth, enable email sign-in and add `http://localhost:3000/projects/**` to the allowed redirect URLs. If you use different ports or domains, add those URLs as well. The sign-in email template should contain the normal magic link (`{{ .ConfirmationURL }}`). For real users, configure custom SMTP in Supabase.
3. Copy `backend/.env.example` to `backend/.env`. Set the private Postgres connection string, Supabase project URL, publishable key, and a server-side secret or legacy service-role key for Storage. The connection must be able to use the `sigaida` tables. Use the Supabase session pooler connection string if your host requires IPv4.
4. Copy `frontend/.env.example` to `frontend/.env.local`. Use the matching Supabase URL and publishable key. Leave the API URL at `http://localhost:8000` for local development.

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

Open `http://localhost:3000/`. To grant moderator access, first have the moderator sign in. Find their user ID in Supabase under **Authentication → Users**, then run:

```sql
insert into sigaida.moderators (user_id)
values ('replace-with-their-user-id')
on conflict do nothing;
```

Moderators can create a private project from the Projects page and share its code with the team. Members can enter that code, edit the project, and save it as public or private. Once members have joined, rotating the code only prevents new joins using the old code.

## Deploy

1. Deploy `backend/` to a Python host that supports HTTPS. Install with `pip install -r requirements.txt` and start with `uvicorn main:app --host 0.0.0.0 --port "$PORT"` if the host supplies `PORT`. Set the backend environment variables there, including `FRONTEND_ORIGINS=https://aida.acm.illinois.edu`.
2. In Supabase Auth, set the production Site URL to `https://aida.acm.illinois.edu` and add `https://aida.acm.illinois.edu/projects/**` to Redirect URLs. Set up SMTP before inviting members.
3. In GitHub, set the values from `frontend/.env.example` as repository **Actions variables**, using the deployed HTTPS API URL. Optionally set the confirmed SIGAIDA Instagram URL. The footer links to ACM’s Instagram until that variable is set. Only the public Supabase key belongs in frontend settings.
4. Under **Settings → Pages**, switch the publishing source to **GitHub Actions** and retain the custom domain. The workflow builds on pull requests and publishes the static export from `main`.

`npm run build` from `frontend/` writes the export to `frontend/out/`. Project links use `/projects/view/?id=…` so new projects open directly without a frontend rebuild. Uploaded writeup images go through the same access checks as their project. Demo videos are provided by external hosts, so their privacy also depends on the video host’s settings.
