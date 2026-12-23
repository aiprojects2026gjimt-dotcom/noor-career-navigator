NOOR — UG FINAL YEAR CAREER NAVIGATOR / SHARED WHATSAPP NUMBER
========================================================
Separate from the existing noor-mba-dashboard. DO NOT upload these files into
the existing repository, change its env vars, or replace its WhatsApp callback URL.
No old dashboard files are included. No AiSensy or Google Apps Script needed.

1. CREATE THE NEW APPLICATION
   GitHub > New repository > noor-career-navigator (Private recommended).
   Extract this ZIP. Upload the CONTENTS at the root, retaining api/, lib/
   and tests/. Include package.json, package-lock.json, vercel.json, .gitignore.
   Vercel > Add New > Project > Import noor-career-navigator.
   Project name: noor-career-navigator, Framework preset: Other.
   Use the newly assigned production domain. Do not edit the MBA deployment.
   The new app includes:
       /               landing page
       /career.html    public student career guidance chatbot
       /campaign.html  staff login, Excel upload, campaign progress and records

2. GOOGLE SHEETS — NEW PROJECT IDENTITY
   Use the new blank "Noor - Final Year Career Navigator" workbook already
   created. Keep General access Restricted. Create a NEW Google Cloud project
   and a NEW service account, enable Google Sheets API, IAM Service Account
   Credentials API and Security Token Service API. Share only the new career
   workbook with the new service account (Editor).
   Configure new Workload Identity Federation restricted to the new Vercel
   project in Production. Do not modify the old MBA pool/provider.
   Vercel OIDC Team issuer URL: https://oidc.vercel.com/[YOUR_TEAM_SLUG]
   Allowed audience: https://vercel.com/[YOUR_TEAM_SLUG]
   Mapping: google.subject = assertion.sub
   Condition:
     assertion.sub == 'owner:[YOUR_TEAM_SLUG]:project:noor-career-navigator:environment:production'
   Grant the exact subject roles/iam.workloadIdentityUser on the new service
   account. No project-wide Editor IAM role and no long-lived JSON key needed.
   Official instructions: https://vercel.com/docs/oidc/gcp
   In the NEW Vercel project's Production env vars:
     GCP_PROJECT_ID                         NEW Google project ID
     GCP_PROJECT_NUMBER                     NEW Google project number
     GCP_WORKLOAD_IDENTITY_POOL_ID           NEW pool ID
     GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID  NEW provider ID
     GCP_SERVICE_ACCOUNT_EMAIL              NEW service account email
     CAREER_SHEET_ID                        new career workbook link or ID
     CAREER_ORIGIN                          exact new https production origin
     CAREER_ADMIN_AUTH                      JSON with password and 32-byte secret
   Set CAREER_ORIGIN to the URL without trailing slash.
   Generate CAREER_ADMIN_AUTH locally (Windows PowerShell):
     $p = Read-Host "Enter your new strong staff password"
     $b = New-Object byte[] 32
     $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
     $rng.GetBytes($b)
     @{password=$p;secret=[Convert]::ToBase64String($b)} | ConvertTo-Json -Compress | Set-Clipboard
     $rng.Dispose()
     Remove-Variable p,b
   Paste clipboard into the new project's CAREER_ADMIN_AUTH secret; clear it.
   Username is admin. Never use an exposed/shared weak password. Do not paste
   real credentials into GitHub or chat. Enable a suitable login rate limit
   and public submission abuse protection at the Vercel edge before public use.
   Redeploy the NEW project after adding variables.

3. FIRST TEST — NO WHATSAPP MESSAGES
   Open the new production domain > Staff sign-in > log in > Initialize
   database. This creates Student_Career_Profiles, Career_Sessions,
   Career_Campaigns, Career_OptOuts. Existing mismatching headers cause setup
   to stop; Sheet1 can remain. Never point the app at an old workbook.
   Open Student Career Chatbot and complete a synthetic student test.
   In Staff Campaign Manager click Load records to view that response.
   For campaign review, configure GLOBAL_OPTOUT_SHEET_ID with a separately
   authorized, current institution-wide suppression workbook containing the
   Campaign_OptOuts tab (first column WhatsApp Number, second Opt-out Date).
   Read-only permission is enough. It may be the existing opt-out workbook
   if you explicitly authorize Viewer access for the new service account.
   This app will never write to that workbook. If no access to the old
   workbook is allowed, use a separate approved and continuously maintained
   copy of all institution-wide opt-outs. Never use an empty suppression
   list to bypass existing student preferences; sending fails closed when
   it cannot read the configured opt-out sheet. New local opt-outs must be
   propagated to the institution-wide register by an authorized operator.
   The app does not sync back into the old system.

4. WHATSAPP — REUSE THE EXISTING GJIMT OFFICIAL NUMBER
   Use the existing GJIMT registered Meta WhatsApp number. Do not register a
   second number, create another WABA, or replace the existing callback URL.
   The new project accepts only private, authenticated forwarded events.
   Existing MBA, reception, and other projects retain their own code and
   data. For WhatsApp replies, a small change to the existing inbound
   webhook/router (NOT the MBA dashboard) is necessary unless it already
   supports dispatching multiple chatbots. Review its actual source first.
   Obtain approval for a NEW template in the existing WhatsApp account:
     Name: noor_career_welcome
     Body (no variables):
       Hi! Explore your next career step with Noor – AI Career Navigator.
       Discover job roles, required skills and higher-study options through
       GJIMT's career guidance chatbot. Would you like to explore?
     Quick reply buttons in exact order: Let's Explore | Maybe Later
   The new app sends unique quick reply payloads career_start and career_later.
   Set new project's server-only Production env variables:
     WA_ACCESS_TOKEN                existing authorized long-lived token
     WA_PHONE_NUMBER_ID             existing Meta phone number ID, not mobile
     WA_GRAPH_VERSION               supported version already in use
     CAREER_TEMPLATE_NAME           exact approved template name
     CAREER_TEMPLATE_LANGUAGE       exact approved language (e.g. en)
     CAREER_BRIDGE_SECRET           NEW independent 64-character hex secret
     CAREER_SHARED_ROUTER_READY      NO initially
     CAREER_SEND_ENABLED             NO initially
   Generate a bridge secret locally (PowerShell, copies to clipboard):
     $b = New-Object byte[] 32
     $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
     $rng.GetBytes($b)
     ([BitConverter]::ToString($b)).Replace("-", "").ToLower() | Set-Clipboard
     $rng.Dispose()
     Remove-Variable b
   Paste the same secret ONLY in the new Vercel project's environment
   and the existing inbound router's private server configuration. Do not
   use the Meta token as the bridge secret. Do not expose secrets in GitHub.
   The new private endpoint: https://[new-domain]/api/career-bridge
   NOT a Meta callback. Do not enter it in the Meta Developers dashboard.
   Reference forwarding helpers in integration/ for JavaScript and Python.
   They are examples; neither has been installed in the live callback.
   Actual integration must preserve the existing Meta signature verification,
   old MBA routing, reception, status tracking, and global STOP handling.
   The existing verified callback dispatches only:
       exact student keyword UG or CAREER; career_* button IDs -> UG bridge
       career: tagged campaign delivery/read statuses -> UG bridge
       STOP -> existing institution-wide suppression logic and UG local log
       all other messages, including Hi/Hello, -> unchanged existing logic
   The router must not route UG-specific messages to MBA on forwarding error.
   Review failure handling, retries, mixed events and deduplication using
   the actual existing callback code; do not deploy the examples blindly.
   For status tracking, verify that Meta returns the career: tag in actual
   callbacks. If omitted, integrate a verified message-ID mapping separately.
   Only after the actual routing integration is reviewed and deployed:
     CAREER_SHARED_ROUTER_READY=YES, then redeploy only the new app.
   Test by typing UG from a consenting staff test number. Test buttons,
   student profile saving, STOP and old MBA/reception flow regressions.
   After template approval, live routing and suppression checks:
     CAREER_SEND_ENABLED=YES, redeploy the new app.
   Test new campaign on one consenting staff contact. Confirm receipt and
   delivery/read tracking. Only then use opted-in student lists. Meta
   messaging policies, limitations, template eligibility and charges apply.

EXCEL AND OPERATING NOTES
   Upload .xlsx or .csv (not .xls), 1–2,000 recipients per campaign; first
   worksheet, first row column headers. Map columns in the staff interface.
   Recommended: Student Name | WhatsApp Number | Opt-in Status | Opt-in Source
   Indian 10-digit numbers starting 6–9 are prefixed with 91. Only contact
   students with genuine consent. Duplicates, negative/unknown nonblank
   statuses, opt-outs, and same-template queued/attempted numbers excluded.
   Blank opt-in cells require actual prior consent and explicit attestation.
   Creating a campaign does not send. Start / resume drives eight-recipient
   batches automatically; keep that browser tab open. Closing or pausing
   leaves pending work saved. Do not manually sort/edit/delete managed
   queue rows or named-range claims. Use one staff operator at a time.
   Accepted is not delivered; delivery and read depend on Meta statuses.
   Claimed/uncertain/failed attempts are never automatically retried.
   Sheets capacity is 10,000 data rows per tab for this version; archive
   with developer help. This is not an unattended background worker.
   Public student web flow saves final consented responses; phone is not
   OTP verified and student counselling consent is not marketing consent.
   Employer and college suggestions are illustrative, not guaranteed job
   openings, fees or admissions. Keep student records private.
   Tested 5 automated checks with simulated Google and Meta APIs including
   bridge authorization rejection, phone-ID isolation and unchanged greeting routing, login, opted-out exclusions and
   no duplicate sends. Actual Vercel hosting, Google/Meta configuration,
   browser rendering and live WhatsApp delivery require testing by staff.
