# 09: Set up Cloudflare deployment

Status: ready-for-human
Blocked by: 01
Stage: 1

## What to do

Steps only you can do, so the CI deploy step from ticket 01 can run.

## Checklist

- [ ] Create a Cloudflare account (free plan).
- [ ] Create an API token scoped to editing Workers for your account.
- [ ] Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub repository secrets.
- [ ] Push to main and confirm the deploy step runs and the placeholder page loads at the workers.dev URL.
- [ ] Note the public URL in the README.

## References

DESIGN.md §12; D53.
