This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Guide d'utilisation

Les parcours utilisateurs, les rôles atelier et les permissions sont décrits dans [GUIDE_UTILISATION.md](./GUIDE_UTILISATION.md).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Notifications

`NOTIFICATIONS_MODE` defaults to `mock` outside production and `live` in production. Mock mode logs email/SMS notifications to the console and `NotificationLog`; it does not require provider credentials. Email is sent with Resend from `EMAIL_FROM` (a `no-reply` address) and replies are directed to `EMAIL_REPLY_TO`. Live email delivery requires a real `RESEND_API_KEY` and a sender domain verified in Resend; replace the example values in `.env` before enabling live mode. Live SMS delivery also requires `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER`. Set `ATELIER_NOM`, `ATELIER_ADRESSE`, `ATELIER_TELEPHONE`, and `NEXT_PUBLIC_APP_URL` to the production workshop details and public application URL.

## Public reservation flow

The public four-step booking flow is available at `/reservation`. It uses `GET /api/camion/[immat]` to prefill known vehicles, `GET /api/creneaux` for live capacity, and `POST /api/reservation` to atomically create and assign a booking. Booking a known vehicle requires a one-time code sent to the email address already registered for its client; the code expires after 10 minutes, is limited to five attempts, and requests are limited to three per vehicle every 15 minutes. Live email delivery must be configured for this verification flow. Deploy the `ReservationVerification` table with `npx prisma migrate deploy` and regenerate Prisma Client. The secure link at `/rdv/[token]` allows customers to review the ticket and reschedule or cancel while its status is `CONFIRME` and before its start; a replacement slot must still respect the two-hour minimum lead time. `/suivi` lets a customer locate the dossier with both the ticket number and its secure token.

## Planning Atelier MAN

The reception/workshop dashboard is available at `/atelier`; mechanics remain workshop resources and do not have application accounts. Deploy the MAN enum, purchase-order, mechanic-active, ticket-prefix, and planning-index changes with `npx prisma migrate deploy`, then run `npx prisma generate`.

The dashboard uses `GET /api/atelier/rdv-jour`, `GET /api/atelier/photo/[rdvId]`, and `GET /api/atelier/travees-libres`. Status changes and technician assignments are handled by `PATCH /api/atelier/statut` and `PATCH /api/atelier/affectation`; unplanned entries use `POST /api/atelier/urgence`.

## Workshop resources

The workshop settings page is available at `/atelier/parametres`. It manages active bays, technician resources, and technician absences/trainings; these resources do not have user accounts. Absences are stored in `IndisponibiliteMecanicien` and remove overlapping capacity from public slots, workshop assignments, and emergency availability. Deploy the absence table with `npx prisma migrate deploy` and regenerate Prisma Client with `npx prisma generate`.

The settings page displays `ATELIER_NOM`, `ATELIER_ADRESSE`, standard opening hours, intervention durations, and the active `NOTIFICATIONS_MODE`. Set the branch details and notification mode in the server environment.

## Atelier accounts

The protected workshop area is available at `/atelier/login` and `/atelier/planning`. Active `DIRECTEUR_SAV`, `CHEF_ATELIER`, and `RECEPTIONNAIRE` accounts can sign in. The director SAV and chef d'atelier roles can access workshop settings and satisfaction surveys; receptionnaires cannot. Client booking and tracking routes remain public and do not require an account. Mechanicians are capacity resources only and never receive login accounts.

## Déploiement Render avec Neon

Le Blueprint [`render.yaml`](./render.yaml) configure l'application Next.js à Francfort, un contrôle de santé sur `/api/health` et un cron quotidien à 07:00 UTC pour les rappels J-1. Le service web utilise le plan gratuit; le service cron est facturé séparément (minimum 1 $/mois). Le plan gratuit n'ayant pas de commande pré-déploiement, les migrations Prisma s'exécutent pendant le build. Le Blueprint définit `TZ` sur `Africa/Casablanca` pour aligner les horaires métier sur l'atelier.

Avant le premier déploiement, renseignez dans Render les variables demandées par le groupe `truckslot-shared-runtime` :

- `DATABASE_URL` : URL Neon avec pooling (`-pooler`) pour l'application.
- `DIRECT_URL` : URL Neon directe, sans `-pooler`, utilisée par `prisma migrate deploy`.
- `NEXT_PUBLIC_APP_URL` : URL publique HTTPS du service Render.
- `RESEND_API_KEY` et les identifiants Twilio : seulement si les notifications sont activées en mode `live`.

Le Blueprint génère `AUTH_SECRET` et `CRON_SECRET`; ce dernier est partagé entre le service web et le cron. Les notifications restent en mode `mock` jusqu'à ce que le mode `live` et les identifiants de fournisseurs soient configurés. `EMAIL_FROM` doit utiliser un domaine vérifié avant l'envoi réel.

Choisissez le projet et la branche Neon avant le premier build : `render.yaml` ne provisionne pas de base Neon. Ne lancez pas `npx prisma migrate deploy` avant d'avoir confirmé la cible; ce script applique les migrations en attente sans réinitialiser la base.

## Workshop history and satisfaction

`/atelier/historique` provides server-filtered appointment history and a UTF-8-BOM, semicolon-delimited CSV export. `/atelier/enquetes` and its export endpoint are restricted to active `DIRECTEUR_SAV` and `CHEF_ATELIER` accounts. Customers can submit one satisfaction survey from the secure appointment-tracking link after the appointment reaches `PRET_RETRAIT` or `CLOTURE`. Deploy the `EnqueteSatisfaction` model with `npx prisma migrate deploy`, then regenerate Prisma Client with `npx prisma generate`.

Set `AUTH_SECRET` to a cryptographically random value of at least 32 bytes in the server environment (for example, generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`). The session cookie is HTTP-only, signed, and expires after eight hours. Apply the account table with `npx prisma migrate deploy`.

In development, `npx prisma db seed` creates only the explicitly configured atelier accounts. Set `ATELIER_DIRECTEUR_SAV_EMAIL` and `ATELIER_DIRECTEUR_SAV_PASSWORD`, `ATELIER_CHEF_EMAIL` and `ATELIER_CHEF_PASSWORD`, and/or `ATELIER_RECEPTIONNAIRE_EMAIL` and `ATELIER_RECEPTIONNAIRE_PASSWORD`; optional `ATELIER_DIRECTEUR_SAV_NAME`, `ATELIER_CHEF_NAME`, and `ATELIER_RECEPTIONNAIRE_NAME` customize their names. Passwords are hashed with bcrypt and are never printed. Existing accounts are left unchanged, and the seed does not delete or create workshop, customer, truck, appointment, or notification records. It refuses to run in production. This does not change `NOTIFICATIONS_MODE="mock"` for local notification testing.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
