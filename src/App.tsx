import { Navigate, Route, Routes } from 'react-router-dom'
import LandingPage from '@/pages/landing/LandingPage'
import { AuthPage } from '@/pages/auth/AuthPage'
import DashboardPage from '@/pages/app/DashboardPage'
import { HospitalAuthPage } from '@/pages/hospital/HospitalAuthPage'
import { HospitalStatusPage } from '@/pages/hospital/HospitalStatusPage'
import { HospitalStaffInvitePage } from '@/pages/hospital/HospitalStaffInvitePage'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import {
  HospitalAppointmentsPage,
  HospitalDashboardPage,
  HospitalLayout,
  HospitalPatientsPage,
  HospitalProfilePage,
  HospitalStaffPage,
} from '@/pages/hospital/HospitalModule'
import { DoctorAuthPage, DoctorDashboardPage, DoctorLayout, DoctorPatientsPage, DoctorProfilePage } from '@/pages/doctor/DoctorModule'
import ShareDestinationPage from '@/pages/share/ShareDestinationPage'

function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/hospital/login" element={<HospitalAuthPage mode="login" />} />
      <Route path="/hospital/register" element={<HospitalAuthPage mode="register" />} />
      <Route path="/hospital/invite/:token" element={<HospitalStaffInvitePage />} />
      <Route element={<ProtectedRoute allowedRoles={['hospital_staff']} />}>
        <Route path="/hospital/status" element={<HospitalStatusPage />} />
      </Route>
      <Route element={<ProtectedRoute allowedRoles={['hospital_staff']} verifiedHospitalRequired />}>
        <Route path="/hospital" element={<HospitalLayout><HospitalDashboardPage /></HospitalLayout>} />
        <Route path="/hospital/patients" element={<HospitalLayout><HospitalPatientsPage /></HospitalLayout>} />
        <Route path="/hospital/appointments" element={<HospitalLayout><HospitalAppointmentsPage /></HospitalLayout>} />
        <Route path="/hospital/staff" element={<HospitalLayout><HospitalStaffPage /></HospitalLayout>} />
        <Route path="/hospital/profile" element={<HospitalLayout><HospitalProfilePage /></HospitalLayout>} />
      </Route>
      <Route path="/doctor/login" element={<DoctorAuthPage mode="login" />} />
      <Route path="/doctor/register" element={<DoctorAuthPage mode="register" />} />
      <Route element={<ProtectedRoute allowedRoles={['doctor']} />}>
        <Route path="/doctor" element={<DoctorLayout><DoctorDashboardPage /></DoctorLayout>} />
        <Route path="/doctor/patients" element={<DoctorLayout><DoctorPatientsPage /></DoctorLayout>} />
        <Route path="/doctor/profile" element={<DoctorLayout><DoctorProfilePage /></DoctorLayout>} />
      </Route>
      <Route
        path="/admin"
        element={<ProtectedRoute allowedRoles={['platform_admin']}><div className="grid min-h-screen place-items-center bg-surface p-5"><div className="rounded-2xl border border-line bg-white p-8 text-center"><h1 className="text-2xl font-extrabold">Platform administration</h1></div></div></ProtectedRoute>}
      />
      <Route path="/privacy" element={<LandingPage />} />
      <Route path="/terms" element={<LandingPage />} />
      <Route element={<ProtectedRoute allowedRoles={['patient']} />}>
        <Route path="/app" element={<DashboardPage />} />
        <Route path="/app/records" element={<DashboardPage />} />
        <Route path="/app/family" element={<DashboardPage />} />
        <Route path="/app/medications" element={<DashboardPage />} />
        <Route path="/app/allergies" element={<DashboardPage />} />
        <Route path="/app/conditions" element={<DashboardPage />} />
        <Route path="/app/symptoms" element={<DashboardPage />} />
        <Route path="/app/history" element={<DashboardPage />} />
        <Route path="/app/shared-access" element={<DashboardPage />} />
        <Route path="/app/appointments" element={<DashboardPage />} />
        <Route path="/app/card" element={<DashboardPage />} />
        <Route path="/app/notifications" element={<DashboardPage />} />
        <Route path="/app/profile" element={<DashboardPage />} />
      </Route>
      <Route path="/share/:type/:code" element={<ShareDestinationPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
