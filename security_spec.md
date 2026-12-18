# Nexta Professional — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: `users/{userId}` documents contain email PII and are readable only by the owning UID or a verified admin (`email_verified == true`).
2. **No Self-Assigned Roles**: On `users/{userId}` creation, non-admin callers may only create `role: "staff"`, and subsequent updates cannot touch `role`, `uid`, `email`, or `createdAt`.
3. **Referential Integrity on Create**: Every `tasks/{taskId}`, `dutyLogs/{logId}`, `invoices/{invoiceId}`, `expenses/{expenseId}`, `journalEntries/{entryId}`, and `clientBudgets/{budgetId}` creation verifies that its referenced parent `clients/{clientId}` (and `staff/{staffId}` where applicable) document exists.
4. **Tiered Action-Based Updates**: Practice owners (`ownerId == request.auth.uid`) can manage their own `staff/{staffId}` roster and `clientBudgets/{budgetId}` targets with immutable ownership/creation fields; staff assignees can only update progress/status/loggedHours on their own non-completed tasks; once `status == "completed"` (terminal state), only an admin can modify it.
5. **Temporal Integrity**: All `createdAt` fields on create and `updatedAt` fields on update must strictly equal `request.time`.
6. **Zero-Trust List Queries**: Every `allow list` rule evaluates `resource.data` against `request.auth.uid` or verified admin claims—never blanket `isSignedIn()`.
7. **Invoice Template Branding Integrity**: `/invoiceTemplates/{templateId}` documents are strictly scoped to `managerId == request.auth.uid` (or verified admin), enforce exact key allowlists (`hasAll`/`hasOnly`), strict `.size()` bounds on every string (including `logoDataUrl <= 160000`), hex color regex (`^#[0-9A-Fa-f]{6}$`), and immutable `id`/`managerId`/`createdAt`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read** on `/staff/staff_1`
2. **Cross-User PII Read** of `/users/other_uid` by non-admin staff
3. **Privilege Escalation on Create**: non-admin creating `/users/{uid}` with `role: "admin"`
4. **Role Tampering on Update**: staff updating `/users/{uid}` to include `role: "admin"`
5. **Shadow / Ghost Field Injection**: creating `/tasks/t1` with extra field `isApproved: true`
6. **Email Spoofing Attack**: token has `email: "nextaprofessional@gmail.com"` with `email_verified: false`
7. **ID Poisoning Attack**: creating `/tasks/` with a 200-character invalid ID containing spaces/symbols
8. **Value Poisoning Attack**: updating task `progress` to `999` or string `"100%"`
9. **Terminal State Violation**: staff attempting to revert a `status: "completed"` task back to `"todo"`
10. **Client-Spoofed Timestamp**: creating a `dutyLogs` doc with backdated `createdAt` != `request.time`
11. **Identity Spoofing on Duty Log**: staff A creating a `dutyLogs` entry with `staffUid: "staff_B"`
12. **Blanket List Scrape**: non-admin querying `/tasks` without matching `assigneeUid == request.auth.uid`
