# MediFile Frontend

The runnable frontend is in `src/`.

## Ownership
- Pages and dashboard routes: `src/pages/`
- Shared components: `src/components/`
- Browser-safe Supabase client: `src/lib/supabase.ts`
- Typed API adapters: `src/services/`
- Public environment variables only: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

## Routes
- Public: `/`, `/login`, `/register`, `/hospital/login`, `/hospital/register`
- Patient dashboard: `/app`, `/app/records`, `/app/family`, `/app/medications`, `/app/allergies`, `/app/conditions`, `/app/symptoms`, `/app/history`, `/app/shared-access`, `/app/appointments`, `/app/card`, `/app/notifications`, `/app/profile`
- Hospital portal: `/hospital`, `/hospital/patients`, `/hospital/appointments`, `/hospital/staff`, `/hospital/profile`
- Doctor portal: `/doctor`, `/doctor/patients`, `/doctor/profile`

## Data rule
Frontend files must consume API/service functions. They must not contain the Supabase service-role key or direct privileged database operations.

Hospital and doctor preview pages, plus patient family profiles, use browser-local demo state until backend integration is complete. Demo actions do not create accounts or grant real cross-device access. Uploaded attachments are stored in browser IndexedDB and are not encrypted or backed up to a server.

## Portal workflows
- Patient records include prescription and test-report filters; family profiles capture health status, allergies, conditions and medications. Symptoms and portal records are saved in browser storage.
- The patient QR changes every five minutes in the interface. Hospital scanning only creates an access request; it does not grant access. Expiration and consent must be enforced by the backend before production use.
- Doctors can generate a five-minute profile code/QR. Patients can enter or scan it to grant or revoke a local preview permission; hospitals can scan or enter the code to link doctor details and assign appointments. Codes, links, and patient consent currently work only in the same browser origin and are not server-verified.
- Doctors see patient history only when an active local patient grant matches that doctor. Consultation, prescription, and test-report entries can be added separately and appear in the patient’s local Medical Records page. Patient and doctor attachments can be viewed/downloaded from this browser; production access control and secure storage require backend integration.
- Medication reminders use browser notifications while the portal is open and require notification permission. They are not background reminders.
- Patient, hospital and doctor appointment pages share a browser-local appointment list. Hospital and doctor decisions update its status; notifications and medical-record changes remain local to the same browser and origin.
- Hospital counts are derived from admissions, appointments, staff availability and department bed capacity unless manually overridden. Bed status is edited from the hospital dashboard. An expected discharge date of today prompts staff to confirm the discharge.
- Doctor registration handles email-confirmation flows, but doctor-role provisioning still requires backend/database support; the current initial schema does not define a doctor role.
