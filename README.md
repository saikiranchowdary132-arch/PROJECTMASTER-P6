# ProjectMaster P6

Original **cloud-connected Windows desktop application** for project planning and scheduling. It is not Oracle Primavera software and uses no Oracle code or assets.

## Architecture
- Electron Windows desktop client, packaged as a 64-bit Windows installer.
- Supabase email/password authentication and PostgreSQL cloud database.
- Supabase Realtime is configured with the `ws` WebSocket transport for Electron's Node.js 20 runtime.
- Shared cloud project/activity records; no local SQLite project database.
- Row Level Security (RLS) policies protect records. Project owners can add members to `project_members`.
- Desktop client uses only the Supabase anon/publishable key. Never put a service-role key in the app.

## One-time cloud setup
1. Create a Supabase project.
2. Open Supabase **SQL Editor** and run all of `supabase/schema.sql`.
3. Open **Project Settings → API** and copy the Project URL and anon/public key.
4. Launch ProjectMaster P6 on Windows, enter those two public values, then create an account or sign in.
5. Confirm the email if Supabase email confirmation is enabled.

## Share a project with a teammate
The schema includes `project_members`. A project owner can add an existing authenticated user's UUID as a member from Supabase SQL Editor and assign `Editor` or `Viewer`. Only share with trusted accounts.

## Build Windows installer (v1.0.1)
`npm install`, `npm start`, `npm run dist`. GitHub Actions builds on pushes to `main`; tag a release (for example `v1.0.0`) to publish the installer.

## Status
Cloud configuration, authentication, cloud project/activity CRUD, RLS schema and CSV export are implemented in this conversion. Advanced CPM scheduling, relationship types/lag, resources and leveling, baselines, import/export, reporting and in-app team invitations are still future work. A real Supabase project and Windows build must be tested before production use.
