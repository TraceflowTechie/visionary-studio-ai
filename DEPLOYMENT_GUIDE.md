# Deployment guide

The application has not been deployed. Public deployment needs the owner's approval.

## Run a production build locally

```
npm ci
npm run build
npm run start
```

No environment variables, database or external services are needed. Fonts are bundled, so the app makes no third-party requests.

## Before any public deployment

- Serve over HTTPS.
- Add a Content Security Policy. The other basic security headers are set in `next.config.ts`.
- Tell users that designs are stored only in their own browser. Browser storage belongs to one web address, so changing the address makes existing designs unreachable; users would need design file backups.
