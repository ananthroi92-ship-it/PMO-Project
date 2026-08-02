# Changelog

## Version 3.0.0 — Customer note intake and roadmap-copy workflow

- Added a dedicated Customer Notes workspace.
- Added customer-note CRUD with customer, category, original note, priority, status, owner, target date and tags.
- Added chronological comments and follow-up notes for every customer-note record.
- Added a top-bar BA / PO / PMO role selector for prototype permission testing.
- Allowed PMO, PO and BA to create customers and customer-note records.
- Restricted “Move to Roadmap” to PO and BA roles.
- Added single-record and multi-select bulk roadmap-copy actions.
- Preserved the original customer-note record and full comment history after roadmap movement.
- Created independent roadmap copies with source-note ID, source customer and immutable source snapshot metadata.
- Added source-note access from roadmap records and roadmap-copy access from customer notes.
- Added customer-level note counts and quick “Add note” actions in Customer Portfolio.
- Added realistic sample customer notes and comments.
- Added automated browser validation for create, comment, single copy, bulk copy, source linking and role permissions.
- Increased validated navigation coverage to 15 routes.

## Version 2.0.0 — Project workspace and navigation fix

- Replaced hash-only navigation with direct in-page route rendering and browser-history support.
- Added a dedicated Projects menu.
- Added seven realistic sample projects.
- Added complete Project create, read, update and cascade-delete behaviour.
- Added project charter, objective, scope, benefits, owner, sponsor, methodology, dates, release, budget, spend, progress, priority, status and RAG fields.
- Linked demand, delivery assignments, releases, commitments, RAID, decisions and disruptions to Project ID.
- Added project-level KPIs, filters, weighted progress and financial variance.
- Added a detailed project workspace with linked assignments, demand, commitments and governance records.
- Added quick-create actions for linked demand, assignments, risks, commitments and decisions.
- Added delete controls to resources, releases, customers, RAID records, decisions and disruptions.
- Added migration logic so existing browser data receives the new project structure.
- Added Chromium interaction tests for all 15 routes and project CRUD.
