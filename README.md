# Olutimz Creative Company

Photographers upload photos and videos, then share a private gallery link with each client.
The company that owns the platform manages photographers from the admin page. Its admin account can also make galleries, free and with no storage or video limits.

## Run it

Needs Node.js 24 or newer.

```
npm install
npm run create-admin
npm run dev
```

Open http://localhost:3000. Photographers sign up at `/signup`; the company admin logs in at `/login`.

To make an existing account an owner (admin) as well: `npm run make-owner -- their@email.com`

## Where things are

- `lib/config.ts`: platform name and accepted file types
- `lib/plans.ts`: plan prices and limits
- `lib/jobs.ts`, `lib/video.ts`: background video conversion
- `lib/auth.ts`: sessions and the rules for who can see a gallery
- `lib/limits.ts`: how often things may be tried, such as logging in
- `proxy.ts`, `next.config.ts`: security rules sent to the browser. A new outside service has to be allowed in `proxy.ts`
- `lib/storage.ts`: file storage, on this computer or in the cloud
- `lib/actions.ts`: everything the forms do
- `lib/backup.ts`: the daily backup
- `lib/policies.tsx`: the words of the Privacy and Terms pages. Update them when the site starts keeping or sharing something new.
- `data/`: the database and all uploads. Never publish it.

## Backups

While the site runs, it copies the database and payment pictures to `data/backups/auto` once a day and keeps the newest 14. The Admin page shows when the last one was made. Photos and videos are not in these copies: they are in cloud storage.

These copies are on the same computer as the site. To also send them to the cloud bucket, set `BACKUP_TO_CLOUD=1` in `.env.local`. They appear there under `backups/`.

To put one back, stop the site, then run `npm run restore-backup` to see the list and `npm run restore-backup -- latest` (or a name from the list, or the path of a `.db` file downloaded from the bucket). The replaced database is kept in `data/backups`.

## Home page video

`public/hero.mp4` and `public/hero-phone.mp4` come from Mixkit clip 50641, under the Mixkit Stock Video Free License (commercial use, no credit needed). `public/hero.webp` is its first frame. Replace all three together. The video files, including `public/samples/garden.mp4`, are not in the repository: copy them into `public` by hand when setting the site up.

`public/samples` holds stand-in pictures from Mixkit clips 50639, 40599, 40369, 40584 and 50051. Keep them general: the site is for many photographers, so it should not show one company's work.

## Before going live

- Turn on cloud storage: copy `.env.example` to `.env.local` and fill it in. Existing files move over by themselves.
- Card payments: `lib/cards.ts` charges cards monthly through Paystack (`npm run set-paystack` connects a test key). A site with `SITE_URL` set ignores test keys, so put the live key in `PAYSTACK_SECRET_KEY` once Paystack approves the business, and empty the `cards` table first: test cards don't work with a live key.
- Move the database to PostgreSQL if you need more than one server
- Emails (confirming addresses, password resets, payment alerts): run `npm run set-email`, and set `SITE_URL` in `.env.local` to the live address
- Add the hosting company to the Privacy page, have a lawyer check both pages, and set the contact email on the Admin page
- Turn on `BACKUP_TO_CLOUD`, after replacing the storage keys
- Serve over HTTPS (login cookies require it in production)
- Put a web server such as Caddy or nginx in front, and start the app with `npm run start -- -H 127.0.0.1` so it can't be reached directly. That web server must send the visitor's address in `X-Forwarded-For`, or the limits in `lib/limits.ts` can't tell visitors apart
- Delete the `secret` row in the `settings` table once, so the site makes a new one

## The Auto design button

`lib/auto-design.ts` picks the photo position, template, lettering and colour from the cover photo. It finds faces with the small model in `models/` (see `models/README.md`), on this server, so the `models` folder must be uploaded with the app. The rules for colours and templates are at the end of that file.
