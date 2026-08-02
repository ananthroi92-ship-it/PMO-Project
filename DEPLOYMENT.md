# Deployment Checklist

## GitHub Pages

- [ ] Create a new GitHub repository.
- [ ] Upload all root files and the complete `assets` directory.
- [ ] Confirm `index.html` is in the repository root.
- [ ] Confirm `.nojekyll` is present.
- [ ] Enable Pages from `main` and `/ (root)`.
- [ ] Open the published URL.
- [ ] Test navigation and theme switching.
- [ ] Add/edit a demand record and refresh to verify browser persistence.
- [ ] Test JSON backup and restore.
- [ ] Test Excel export on a network that allows the SheetJS CDN.

## Custom domain

1. Add the domain under **GitHub → Settings → Pages → Custom domain**.
2. Add the DNS record requested by GitHub.
3. Enable **Enforce HTTPS** after the certificate is issued.

## Before public demonstration

- Replace the organisation name and sample customer names if required.
- Review the sample data in `assets/sample-data.js`.
- Update plan prices and currency.
- Update the avatar and product branding.
- Add your privacy policy, terms of use and contact information.

## Production readiness gaps

Do not use browser-only storage for confidential customer project information. Add authentication, authorization, server-side validation, encryption, backups, tenant isolation and a production billing provider before commercial use.
