# PMO Control Tower Prototype

A fully interactive, browser-based PMO portfolio prototype created from the operating model in `Project_Plan_Reserve.xlsx`.

The prototype connects four core PMO controls:

**Demand → Capacity → Commitment → Delivery**

It is designed to run directly from GitHub Pages without a build command or application server.

## Corrected preview build

`index.html` is self-contained: its stylesheet, sample data, and application JavaScript are embedded so preview environments cannot lose relative assets. The source copies remain under `assets/` for maintenance. Browser storage is accessed through a safe fallback, allowing the prototype to render even when a sandbox blocks `localStorage`.

## What is included

- Executive portfolio dashboard
- Complete Projects workspace and project-linked governance
- Customer master and Customer Notes intake workspace
- Threaded comments and follow-up notes on each customer record
- Single and bulk copy-to-roadmap workflow with original-note preservation
- BA / PO / PMO prototype role selector and PO/BA movement permission
- Demand intake and portfolio roadmap
- Work-item and resource-assignment separation
- Project plan table and 12-week Gantt view
- Baseline start/finish and schedule-variance tracking
- Resource directory, leave, availability and capacity heat map
- Quarter capacity-versus-demand model
- Release calendar, readiness gates and scope controls
- Customer heat map and portfolio health
- Customer commitment tracker
- Risks, assumptions, issues and dependencies
- Leadership decisions and approvals
- Change and release-disruption impact simulator
- Report catalogue and Excel/CSV/JSON exports
- Administration, roles, integrations and data controls
- Starter, Advanced PMO, Microsoft 365 PMO and Enterprise plans
- Light and dark themes with persistent preference
- Responsive desktop, tablet and mobile layouts
- Browser persistence using `localStorage`
- Import mapping for the source workbook's known PMO sheets


## Customer Notes → Roadmap workflow

1. A PMO, Product Owner or Business Analyst creates or selects a customer.
2. They create one customer-note record for each requirement, concern, request, decision or follow-up item.
3. The team adds dated comments and clarification notes to the record.
4. A Product Owner or Business Analyst selects one record or multiple records.
5. Selecting **Move** or **Move selected to roadmap** creates independent roadmap copies.
6. The original customer-note records and all comments remain in Customer Notes.
7. The roadmap copy stores the source note ID, source customer and a snapshot of the original note.
8. Users can open the source note from the roadmap or open the roadmap copy from the source record.

The role selector in the top bar lets reviewers test the permission behaviour. PMO can create and maintain customer intake records; PO and BA can additionally move records into the roadmap.

## Run locally

No installation is required.

For the most reliable experience, serve the folder with a small local web server:

```bash
python3 -m http.server 8080
```

Open:

```text
http://localhost:8080
```

You can also open `index.html` directly, although some browsers restrict file imports when pages are opened through `file://`.

## Publish using GitHub Pages

### Browser method

1. Sign in to GitHub and select **New repository**.
2. Name it, for example, `pmo-control-tower`.
3. Keep it public unless your GitHub plan supports Pages for private repositories.
4. Create the repository without adding a README or `.gitignore`.
5. Select **Add file → Upload files**.
6. Upload the contents of this folder, preserving the `assets` folder.
7. Commit the files to the `main` branch.
8. Open **Settings → Pages**.
9. Under **Build and deployment**, select **Deploy from a branch**.
10. Select `main` and `/ (root)`, then save.
11. GitHub will display the published site address after deployment.

### Command-line method

```bash
git init
git add .
git commit -m "Initial PMO Control Tower prototype"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/pmo-control-tower.git
git push -u origin main
```

Then enable GitHub Pages using `main` and `/ (root)`.

## Data behaviour

This prototype stores changes in the current browser using `localStorage`.

That means:

- Data survives refreshes and browser restarts.
- Data is not shared between browsers or users.
- Clearing browser storage removes local changes.
- **Administration → Data Management → Reset** restores the original sample data.
- JSON backup and restore are available.

For a production multi-user service, replace browser storage with an authenticated API and a database or customer-controlled Microsoft 365 storage.

## Spreadsheet import and export

CSV and JSON import/export are built in.

Excel import/export loads the SheetJS browser library on demand from its official CDN. Known source workbook sheets are automatically mapped:

- Roadmap
- Project Plan
- Release Calendar
- Commitment Tracker
- Risk Register
- Decisions Required

If the spreadsheet library cannot be loaded because of a network policy, CSV and JSON remain available.

## Theme palette

### Light theme

- Management navy: `#16324F`
- Portfolio blue: `#2563EB`
- Delivery teal: `#0F766E`
- Governance purple: `#7C3AED`
- Success green: `#15803D`
- Risk amber: `#B45309`
- Critical red: `#B91C1C`

### Dark theme

- Background: `#0B1220`
- Surface: `#111B2D`
- Portfolio blue: `#60A5FA`
- Delivery teal: `#2DD4BF`
- Governance purple: `#A78BFA`
- Success green: `#4ADE80`
- Risk amber: `#FBBF24`
- Critical red: `#FB7185`

## Project structure

```text
pmo-prototype/
├── index.html
├── README.md
├── DEPLOYMENT.md
├── FEATURE_COVERAGE.md
├── LICENSE
├── site.webmanifest
├── sample-data.json
├── .nojekyll
└── assets/
    ├── app.js
    ├── sample-data.js
    ├── styles.css
    └── favicon.svg
```

## Prototype limitations

This is a functional front-end prototype rather than a production SaaS backend. The following are represented but require production integrations:

- Real user authentication and Microsoft Entra ID
- Cross-user data synchronization
- Stripe, Chargebee or other payment processing
- Email, Teams and Outlook notification delivery
- SharePoint, OneDrive, Azure DevOps, Jira and Power BI API connections
- Server-side audit immutability
- Enterprise backups, retention and disaster recovery

## Suggested production next step

Convert the static data service into an API-backed repository while retaining the current view and calculation layer. A practical first production architecture is:

- Front end: React or the current vanilla JavaScript interface
- Authentication: Microsoft Entra ID / OAuth
- API: .NET or Node.js
- Data: PostgreSQL, Azure SQL, or customer-controlled SharePoint lists
- Billing: Chargebee or Stripe
- Deployment: Azure Static Web Apps / App Service or equivalent


## Verified appearance

Reference screenshots are included under `screenshots/` for the light desktop theme, dark desktop theme, and responsive mobile layout. See `VISUAL_TEST_RESULTS.md` for the browser validation summary.
