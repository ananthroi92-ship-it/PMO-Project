# Validation Results

The Version 3 package was validated on 2 August 2026.

## Automated checks

- JavaScript syntax validation using `node --check assets/app.js`
- Sample-data JavaScript syntax validation
- Render smoke test for all 15 application routes
- Chromium interaction test for every menu route
- Project create, read, update and cascade-delete workflow
- Project-linked demand creation
- Customer-note create and edit workflow
- Customer-note comment creation
- Single customer-note copy to roadmap
- Multi-select bulk copy to roadmap
- Verification that original note records remain after copying
- Verification that roadmap copies retain source-note links
- PO / BA roadmap movement permission
- PMO movement restriction
- Light and dark theme switching
- Desktop and mobile navigation
- Desktop page-overflow check
- Browser console and page-error check
- ZIP integrity validation

## Routes validated

1. Executive Dashboard
2. Projects
3. Demand & Roadmap
4. Delivery Plan
5. Resources & Capacity
6. Release Management
7. Customer Portfolio
8. Customer Notes
9. Commitments
10. RAID Register
11. Decisions & Approvals
12. Change & Disruption
13. Reports & Exports
14. Administration
15. Subscription Plans

Run the tests with:

```bash
node tests/smoke-test.js
python tests/browser-validation.py
```

The tests validate prototype behaviour. Production accessibility, security, tenant isolation, performance, live integrations and payment processing require separate implementation testing.
