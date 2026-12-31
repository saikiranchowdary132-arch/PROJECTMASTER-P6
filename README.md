# ProjectMaster P6

An original cloud-connected Windows desktop project planning and scheduling application. It is not Oracle Primavera software and uses no Oracle code or assets.

## Architecture
- Electron Windows desktop client packaged as a 64-bit NSIS installer.
- Supabase email/password authentication and PostgreSQL cloud database.
- Supabase Realtime uses the `ws` WebSocket transport for Electron's Node.js runtime.
- Cloud records are protected by Supabase Row Level Security (RLS).
- Only a Supabase anon/publishable key belongs in the desktop client. Never use a service-role key.

## Cloud setup
1. Create a Supabase project.
2. Run `supabase/schema.sql` in Supabase SQL Editor.
3. Run `supabase/advanced-schema.sql` after the base schema. This adds calendars, activity relationships, resources, assignments, baselines, costs and audit-log storage.
4. Open Project Settings → API and copy the Project URL and anon/public key.
5. Start ProjectMaster P6 on Windows, enter those public values, then create an account or sign in.
6. Confirm the account email if email confirmation is enabled.

## Current implementation
- Cloud sign-in and account creation.
- Cloud project and activity create/read/update/delete.
- A CPM calculation module with dependency validation, finish-to-start scheduling, relationship syntax (FS/SS/FF/SF), lag, working-day date calculations, float and critical-path output.
- Gantt rendering uses calculated schedule dates and highlights calculated critical activities.
- CSV export for activity registers.
- Advanced database tables for resource dictionaries/assignments, calendars, baselines, cost records and audit history.

## Important limitations
The advanced database tables are a storage foundation, not completed screens or workflows. Resource assignment/leveling, calendar editing, baseline capture/compare/restore, cost management, team invitation UI, full import/export, PDF/Excel reports, and comprehensive scheduling controls are not yet integrated into the desktop interface. The CPM engine is an initial implementation and must be validated against a broader set of schedule cases before professional/production use. This application is not yet feature-equivalent to Oracle Primavera P6.

## Build and test
- `npm install`
- `npm test`
- `npm start`
- `npm run dist`

GitHub Actions runs tests and builds the Windows installer on pushes to `main`. Check the Actions page for the latest test and packaging result.
