# Task 08 — Staff Management (Phase 4)

**Depends on:** 03 · **Route:** `/hospital/staff`

Three sections: **Doctors · Nurses · Paramedical Staff**. Plus department management.

## A. Doctors
- Category chips: All · MBBS · BDS · BAMS · General Physician · General Surgeon · Cardiologist · Neurologist · Neurosurgeon · Gynecologist · Pediatrician · Orthopedic Surgeon · Dermatologist · Other. Built from real qualification/specialization data in `doctor_profiles`
- Doctor card: photo, name, qualification, specialization, experience, availability
- Doctor profile: full name, photo, qualification, medical registration number, specialization, experience, total patients treated *at this hospital*, total surgeries *at this hospital*, joining date, employment status, professional details (counts computed from this hospital's records)
- Connected to the doctor's own account (not a copy)

## B. Nurses
Categories: General Ward · Cardiology · Gynecology · Surgical · Emergency · Pediatric · ICU · Other. Profile: name, photo, nursing qualification, registration details, experience, department, employment status.

## C. Paramedical
Categories: Laboratory/Blood Testing · X-Ray · MRI · CT Scan · Ultrasound · ECG · Other Diagnostic. Profile: name, qualification, specialization, department, experience, employment status.

## D. Departments
- [ ] CRUD departments (`hospital_departments`) with capacity
- [ ] Assign staff to departments (`staff_departments`)

## E. Linking requests (hospital side)
- [ ] Inbox of doctor link requests with the doctor's details; approve / reject
- [ ] Invite a doctor (by email or registration number)
- [ ] Add nurse / paramedical / receptionist accounts as individual accounts
- [ ] Deactivate staff (immediate loss of access); cannot deactivate last administrator

## Permissions
Only administrator/manager manage staff. Admin role does **not** imply access to patient records.

## Acceptance criteria
- Same doctor can appear in several hospitals with separate employment records
- Cross-hospital staff data is isolated
