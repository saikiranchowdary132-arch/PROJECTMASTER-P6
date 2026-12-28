# ProjectMaster P6

An original, offline-first Windows project planning desktop app inspired by professional CPM scheduling workflows. It is not Oracle Primavera software and does not use Oracle code or assets.

## Features in this starter
- Local SQLite project and activity storage
- Projects, WBS, activities, durations, dates, relationships and milestones
- Gantt timeline with task bars and critical-path highlighting (starter calculation)
- Dashboard metrics and CSV export
- Windows installer generated automatically by GitHub Actions

## Build locally
Node.js 20+ is required.
```bash
npm install
npm start
```
## Windows installer
Push to `main` or run **Build Windows installer** from Actions. Download the artifact from the workflow run or publish a version tag such as `v1.0.0` to create a GitHub Release.

## Data
The database is stored in the user's application data directory. The app works offline.

## Status
This is the first functional foundation. Scheduling logic and UI will be expanded iteratively; validate calculations against your project controls standards before production use.
