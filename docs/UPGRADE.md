# Upgrading to version 2

Deploy the API and the website together: the website uses new endpoints.

## Before you start

These were published in the Git history of this public repository, so treat them as known to everybody:

1. **Change the database password, the email app password and `JWT_SECRET`.** Deleting the file from Git does not help. A new `JWT_SECRET` signs everybody out once.
2. **Change the password of every admin account created by the old `scripts/initialSeed.js`** with `npm run admin:create`, or deactivate accounts you do not use.

## Steps

1. Back up: `pg_dump "$DATABASE_URL" -Fc -f before-v2.dump`
2. Update `.env`:
   - `JWT_SECRET`: at least 32 characters, `openssl rand -hex 32`
   - `FRONTEND_URL`: the address of the website. Now required in production; password reset links use it.
   - `NODE_ENV=production`
   - `CORS_ORIGINS`: any other website address that calls the API
   - `APP_URL` is no longer used.
3. `npm ci --omit=dev` (the project now uses `package-lock.json`; `bun.lock` is gone)
4. Tell the migration tool what the database already has, then upgrade:

   ```bash
   npm run db:baseline -- 2
   ```
   ```bash
   npm run db:up
   ```

   Use `baseline 1` if the file `db_initialization002.up.sql` (rounding hours to 30 minutes) was never applied.
5. Restart the API and check `/api/ready`.

To go back: restore the backup, or run `npm run db:down -- 6` and start the old version.

## What the migrations change in existing data

- Registration deadlines later than the end of their event are moved to the end.
- Certificates of volunteers who were later marked as not present, and of deleted tasks, are revoked. The verification page then says so. Older certificates with 0 hours stay valid.

## What behaves differently

- The website signs in with a cookie that scripts cannot read, instead of a token in the browser storage. Everybody signs in again once. If the website and the API are on different domains, set `COOKIE_SAME_SITE=none`.
- New volunteers confirm their email address before they can sign up for events, so email settings must work. Existing accounts count as confirmed.
- Admins have a level. Existing admins stay `full`. Make a coordinator with `ADMIN_LEVEL=coordinator` and `npm run admin:create`.
- Without a database the API does not start. The old built-in fake database, which accepted fake logins, is gone.
- Passwords need 8 characters. Existing shorter ones still work until they are changed.
- Changing or resetting a password, or deactivating an account, signs that user out everywhere.
- 10 failed logins block that account for that address for 15 minutes (`LOGIN_MAX_FAILURES`).
- When a place becomes free, the first person on the waitlist gets it automatically.
- A certificate needs more than 0 hours and follows later corrections of attendance.
- Only its creator manages a task. If that admin was deactivated, every admin can.
- Public event data no longer contains the contact's phone number.
