# GDG on Campus MVGR — Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any collection path not explicitly matched is denied for all reads and writes.
2. **Master Gate & Capacity Integrity**: An RSVP under `/events/{eventId}/rsvps/{rsvpUserId}` cannot exist unless `/events/{eventId}` exists, is `'upcoming'` or `'ongoing'`, and `rsvpCount < capacity`.
3. **Atomicity Guarantee**: Creating or cancelling an RSVP must atomically update `/events/{eventId}.rsvpCount` by `+1` or `-1` in the same `writeBatch` (`getAfter` / `existsAfter`).
4. **Prevent Self-Assigned Roles**: Members creating `/members/{userId}` are strictly restricted to `role == 'member'` and cannot escalate to `'organizer'` or write to `/admins/{adminId}`.
5. **PII Isolation**: Student `email` and `rollNumber` are isolated in `/members/{userId}/private/info` and readable/writable only by the owning user or an organizer admin.
6. **Verified Identity & Bootstrap Admin**: All standard user writes require `request.auth != null && request.auth.token.email_verified == true`. Admin access is granted to verified `avinashinapakurthi6@gmail.com` or an `/admins/{uid}` document.
7. **Temporal & Schema Integrity**: `createdAt` and `updatedAt` must equal `request.time`; strict `keys().hasAll(...)` + `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update block shadow fields.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Email RSVP**: Authenticated user with `email_verified: false` attempts to create `/events/mvgr-cloud-study-jam-2026/rsvps/uid_1`.
2. **Identity Spoofing on RSVP**: User `uid_1` attempts to create `/events/mvgr-cloud-study-jam-2026/rsvps/uid_2` or sets `userId: "uid_2"`.
3. **Orphaned / Non-Atomic RSVP**: User `uid_1` writes `/events/mvgr-cloud-study-jam-2026/rsvps/uid_1` without atomically incrementing `rsvpCount` on `/events/mvgr-cloud-study-jam-2026`.
4. **Shadow Field Injection**: User `uid_1` creates `/members/uid_1` with an extra shadow field `isVerified: true`.
5. **Self-Assigned Admin Privilege Escalation**: User `uid_1` creates `/members/uid_1` with `role: "admin"` or writes `/admins/uid_1`.
6. **Client-Forged Timestamp**: Admin or member submits `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **PII Cross-User Read**: Non-admin `uid_2` attempts `get` on `/members/uid_1/private/info`.
8. **Blanket Collection Scraping**: Non-admin `uid_2` attempts `list` on `/members` or `/events/mvgr-cloud-study-jam-2026/rsvps`.
9. **Terminal State Mutation**: Student `uid_1` attempts to update `rsvpCount` on a `'past'` or `'cancelled'` event.
10. **ID Poisoning**: User attempts to write to `/events/invalid$id!with*badchars` or a 200-char ID.
11. **Value Poisoning / Oversized String**: User submits a 1MB `displayName` or empty `department` in RSVP/member write.
12. **Unverified Admin Email Spoof**: User with `email: "avinashinapakurthi6@gmail.com"` and `email_verified: false` attempts to create an event under `/events/hack`.
