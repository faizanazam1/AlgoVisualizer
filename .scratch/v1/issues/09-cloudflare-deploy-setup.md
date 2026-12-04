# 09: Set up Cloudflare deployment

Status: done
Blocked by: 01
Stage: 1

## What to do

Steps only you can do, so the CI deploy step from ticket 01 can run.

## Checklist

- [x] Create a Cloudflare account (free plan).
- [x] Create an API token scoped to editing Workers for your account.
- [x] Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub repository secrets.
- [x] Push to main and confirm the deploy step runs and the placeholder page loads at the workers.dev URL.
- [x] Note the public URL in the README (https://algovisualizer.faizanazam5678.workers.dev).

## References

DESIGN.md §12; D53.
