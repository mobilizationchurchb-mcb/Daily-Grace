# Daily Grace Devotional — Security Specification (Phase 0)

## Data Invariants
1. An `admins/{uid}` record can only be managed by a verified Super Admin (`mobilizationchurchb@gmail.com` with `email_verified == true`, or an existing `super_admin` record).
2. A `users/{userId}` document contains PII (`email`, `username`, `fullName`) and is readable only by its owner or an authorized administrator. Users cannot modify their own `role` or `status`.
3. `monthlyPrograms` and `devotionals` are writable exclusively by verified administrators. Only `published` or `completed` programs are readable publicly.
4. `userProgress` records belong to a specific `userId`, cannot be forged for another user, and cannot be mutated by non-admins to grant certificates.
5. `certificates` can only be created, updated (e.g., revoked), or deleted by verified administrators.
6. `certificateVerifications/{certNumber}` contains zero private emails, UIDs, or credentials—only public certificate validity fields.
7. `auditLogs` are append-only by administrators and cannot be updated or deleted.

## Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `/admins/evil` attempting `role: "super_admin"`.
2. Spoofed email (`mobilizationchurchb@gmail.com`) with `email_verified: false` writing `/appSettings/global`.
3. Regular user reading `/users/otherUserId` PII record.
4. Regular user writing `status: "active"` or `role: "admin"` inside `/users/{ownUid}`.
5. Shadow update adding `isSuperAdmin: true` to `/monthlyPrograms/prog1`.
6. Oversized document ID (`>128` chars) in `/devotionals/{longId}`.
7. Non-admin issuing a certificate at `/certificates/DGD-2027-0001`.
8. Non-admin modifying `/certificateVerifications/DGD-2027-0001` to flip `status: "valid"`.
9. Admin attempting to delete an immutable audit log entry at `/auditLogs/log1`.
10. Unauthenticated `list` query against `/users` attempting bulk scraping.
11. Value poisoning: setting `title` to a number or >180 char string on `/monthlyPrograms/prog1`.
12. Creating `/userProgress/p1` with `userId` not matching `request.auth.uid`.
