# GeMVerify AI — REST API Reference

Base URL (local development): `http://localhost:4000/api`

All protected endpoints require an `Authorization: Bearer <JWT_TOKEN>` header obtained from `/api/auth/login` or `/api/auth/register`.

---

## 1. Health Check
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns service health status and timestamp. |

---

## 2. Authentication (`/api/auth`)
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | Authenticates user with `email` and `password`, returns JWT + user profile + role permissions. |
| `POST` | `/api/auth/register` | Public | Registers a new `VENDOR` user and company profile (GSTIN, PAN, turnover, experience). |
| `GET` | `/api/auth/me` | Authenticated | Returns the currently authenticated user, permissions, and linked vendor profile. |

---

## 3. Smart Procurement Dashboard (`/api/dashboard`)
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/analytics` | Authenticated | Returns KPI totals, state distribution, category breakdown, monthly trends, recent verifications, and AI provider status. Query params: `range` (`ALL\|7D\|30D\|90D`), `status`. |

---

## 4. Tender Management (`/api/tenders`)
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/tenders` | Authenticated | Lists tenders. Query params: `search`, `status`, `state`. |
| `GET` | `/api/tenders/:id` | Authenticated | Returns tender details, requirements, and bids (vendors only see their own bids). |
| `POST` | `/api/tenders` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER` | Creates and publishes a tender with structured eligibility/technical/financial requirements. |
| `PATCH` | `/api/tenders/:id` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER` | Updates tender fields and/or requirement rules. |
| `DELETE` | `/api/tenders/:id` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER` | Deletes a tender and cascades related bids/requirements. |

---

## 5. Vendor Management (`/api/vendors`)
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/vendors` | Authenticated | Lists vendors (vendors only receive their own profile). Query params: `search`, `status`. |
| `GET` | `/api/vendors/:id` | Authenticated | Returns vendor profile, uploaded certificates, and bid history (vendor-scoped). |
| `PATCH` | `/api/vendors/:id` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER`, or owning `VENDOR` | Updates vendor company metrics (non-officers cannot modify `verificationStatus` or `performanceScore`). |
| `POST` | `/api/vendors/:id/documents` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER`, or owning `VENDOR` | Uploads a statutory certificate (`multipart/form-data`, field `file`). |
| `PATCH` | `/api/vendors/:id/verify` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER` | Updates vendor verification status (`VERIFIED`, `NEEDS_REVIEW`, `PENDING`, `FAILED`). |

---

## 6. Bid Submission & Document Management (`/api/bids`)
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/bids` | Authenticated | Lists bids (scoped to own vendor if role is `VENDOR`). Query params: `tenderId`, `status`. |
| `GET` | `/api/bids/:id` | Authenticated | Returns bid details, documents, extractions, compliance results, risk alerts, and officer evaluations. |
| `POST` | `/api/bids` | Authenticated | Submits a bid (`tenderId`, `quotedAmount`, `deliveryTimelineDays`, `technicalSummary`). |
| `POST` | `/api/bids/:id/documents` | Authenticated | Uploads up to 10 bid documents (`multipart/form-data`, field `files`, `section`, `documentType`), validated for extension/MIME/size and hashed via SHA-256. |
| `GET` | `/api/bids/:bidId/documents/:docId/preview` | Authenticated | Streams the stored PDF/image document inline (enforces vendor ownership check). |
| `GET` | `/api/bids/compare/tender/:tenderId` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER`, `EVALUATION_OFFICER` | Returns side-by-side bid comparison metrics for a tender. |

---

## 7. AI Verification, Compliance, Risk & Evaluation (`/api/verification`)
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/verification/status` | Authenticated | Reports active AI mode (`GEMINI`, `OPENAI`, or transparent `FALLBACK_MODE`). |
| `POST` | `/api/verification/bids/:bidId/run` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER`, `EVALUATION_OFFICER`, or owning `VENDOR` | Runs PDF/DOCX/OCR extraction, AI document classification, automated compliance scoring, and duplicate/expiry/pricing risk analysis. |
| `GET` | `/api/verification/compliance` | Authenticated | Lists compliance checks with requirement-level evidence (vendor-scoped). |
| `GET` | `/api/verification/risks` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER`, `EVALUATION_OFFICER` | Lists risk assessments sorted by risk score. |
| `PATCH` | `/api/verification/risk/:assessmentId/review` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER`, `EVALUATION_OFFICER` | Records officer review acknowledgement and notes for a risk case. |
| `POST` | `/api/verification/bids/:bidId/evaluate` | `SUPER_ADMIN`, `EVALUATION_OFFICER` | Records human officer evaluation decision (`APPROVED`, `REJECTED`, `CLARIFICATION_REQUESTED`) with reason. |

---

## 8. Reports & Analytics (`/api/reports`)
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/reports` | Authenticated | Lists generated PDF/CSV report history. |
| `POST` | `/api/reports/generate` | Authenticated | Generates a PDF or CSV report (`TENDER_REPORT`, `VENDOR_REPORT`, `BID_VERIFICATION_REPORT`, `COMPLIANCE_REPORT`, `RISK_ANALYSIS_REPORT`, `PROCUREMENT_STATISTICS`). |
| `GET` | `/api/reports/:id/download` | Authenticated | Downloads the generated report file. |

---

## 9. Notifications, RBAC Users & Audit Logs (`/api/admin`)
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/notifications` | Authenticated | Lists notifications for the signed-in user. |
| `PATCH` | `/api/admin/notifications/:id/read` | Authenticated | Marks a single notification as read. |
| `POST` | `/api/admin/notifications/read-all` | Authenticated | Marks all unread notifications as read. |
| `GET` | `/api/admin/users` | `SUPER_ADMIN` | Lists platform users and role-permission mappings. |
| `POST` | `/api/admin/users` | `SUPER_ADMIN` | Creates a new user account with assigned `RoleName`. |
| `PATCH` | `/api/admin/users/:id` | `SUPER_ADMIN` | Updates user active status or role assignment. |
| `GET` | `/api/admin/audit-logs` | `SUPER_ADMIN`, `PROCUREMENT_OFFICER`, `EVALUATION_OFFICER` | Lists immutable audit trail entries (`?module=` filter). |
