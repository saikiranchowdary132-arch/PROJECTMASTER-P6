# ProjectMaster P6

ProjectMaster P6 is an original Windows project-controls application built with Electron and Supabase. It is not Oracle Primavera software and does not contain Oracle code or assets.

## 2.0.0 build scope

- Windows x64 desktop installer (NSIS).
- Supabase email/password authentication and centrally stored project data.
- Enterprise project portfolio, project selection and activity register.
- WBS/activity fields, activity progress, predecessor logic and Gantt display.
- CPM calculation module with FS, SS, FF and SF relationships, lag, working-day calculations, total float and critical-path indicators.
- Resource dictionary for labour, equipment and materials.
- Resource assignment records linked to activities and resource dictionary entries.
- Project calendars with working-week, holidays and daily hours.
- Activity cost records with budgeted, actual and remaining amounts.
- Named schedule baseline capture with activity snapshot.
- CSV activity export.
- Supabase row-level security policies for project-scoped data.

## Cloud database setup

Run these SQL files in order in the Supabase SQL Editor:

1. `supabase/schema.sql`
2. `supabase/advanced-schema.sql`
3. `supabase/full-build-2.0.0.sql`

The Windows app is configured to use the ProjectMaster cloud project. If the sign-in screen requests configuration, enter the Project URL and anon/publishable key from Supabase Project Settings → API. Never use or share a service-role key. RLS must remain enabled.

## Windows build

- `npm install`
- `npm test`
- `npm start`
- `npm run dist`

GitHub Actions runs tests and produces the Windows x64 NSIS installer. The installer is published on the GitHub Releases page when the workflow completes successfully.

## Additional calculation and interchange modules\n\n- Earned-value calculation module reports PV, EV, AC, CV, SV, CPI, SPI, EAC, ETC and VAC from supplied budget, actual cost, progress and baseline dates. It requires complete cost and baseline data to be meaningful.\n- Resource leveling module applies a deterministic capacity check and shifts conflicting activities later; it is a planning heuristic, not a full P6 priority-rule or calendar-aware leveling engine.\n- XER text parser/exporter supports core PROJECT and TASK records. It does not yet preserve the full XER schema, WBS hierarchy, relationships, resources, calendars, codes or custom fields.\n\n## Scope and validation notes

This build provides a broader integrated project-controls foundation, but it is not feature-equivalent to Oracle Primavera P6 Professional. Advanced enterprise EPS/WBS administration, resource leveling algorithms, multi-calendar CPM integration, full baseline variance analytics, earned-value management, role/invitation administration, XER import/export, Excel/PDF report packs, and production-grade schedule validation remain future engineering work. The CPM engine uses a Monday-Friday workweek and supports FS, SS, FF and SF predecessor expressions with working-day lag. The engine is not yet calendar-aware: project-specific holidays and custom workweeks are stored separately and are not yet applied to CPM calculations. Validate schedules against a trusted planning system before relying on them for contractual or safety-critical decisions.

The current application is a project-controls foundation, not a completed Primavera P6 replacement. The interface and implemented workflows are original and do not reproduce Oracle's proprietary software or assets.

Cloud features require the SQL migrations above to be applied to the Supabase project. A successful Windows packaging job proves the installer was built; it does not by itself prove live Supabase account, RLS or data workflows.
