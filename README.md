# Family Lineage & Union

A private, calm, living record of one extended family and the families joined to it. Built from `Family_Lineage_Master_Plan_v2.docx` without Docker, without external cloud dependencies, and without invented sample relatives.

## Running locally (No Docker)

1. Start the local PostgreSQL cluster (port `5433`, stored in `.pgdata/`):
   ```bash
   npm run db:start
   ```
2. Run database migrations and generate the Prisma client (first time only):
   ```bash
   npm run db:generate
   npm run db:deploy
   ```
3. Create the first family steward (admin) account:
   ```bash
   read -s ADMIN_PASSWORD && export ADMIN_PASSWORD
   npm run create-admin -- you@example.com "Your Name"
   unset ADMIN_PASSWORD
   ```
4. Start the app:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

To stop the local PostgreSQL cluster:
```bash
npm run db:stop
```

To back up both the PostgreSQL database and private photo/audio storage:
```bash
bash scripts/backup.sh
```

## Key Features

- **Private by default**: Public sign-up is disabled. Stewards issue single-use, hashed invite links (expires in 3 days, revocable, bound to email or phone). Two-step sign-in (TOTP) with recovery codes is built into `/account`.
- **Flexible Rwandan naming & kinship**: No required surname. Store any number of Kinyarwanda, given, baptismal, maiden, and nickname entries — all searchable. Relationship finder (`/related`) computes paths through ancestors and unions with editable Kinyarwanda terms (`mine`, `yours`, `theirs`).
- **Flexible dates & integrity**: Partial dates with qualifiers (`about`, `exact`, `before`, `after`, `unknown`). Database constraints prevent self-links, duplicate unions, and append-only audit tampering. Recursive CTE prevents ancestor cycles. Generations are calculated dynamically on read.
- **Photos & Voice**: Bulk photo upload (`/upload`, 4 concurrent uploads, duplicate checksum skipping, automatic EXIF/GPS stripping, 160 / 480 / 1200 px WebP variants stored locally), searchable gallery (`/photos`) with "Who is this?" tagging and selected ZIP download, plus voice recordings with recorded consent.
- **Stewardship (`/admin`)**: Side-by-side change review queue (published vs. proposed with conflict detection), single-click photo batch approval, duplicate detection with reversible merge, single-use invites & role management, append-only audit log, GEDCOM 7.0 export & 5.5.1/7.0 import, CSV export, and printable family book.
- **Accessibility & Languages**: Warm paper palette (`#FAF8F5` / `#F2EFE9` / `#2C4C3B` / `#8C6239`), Lora + Inter typography, English / Kinyarwanda / French interface, Bigger Text toggle for elders, mobile-first focus tree, and accessible list view.
# fam
