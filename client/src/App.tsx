import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import { RealtimeProvider } from './lib/realtime';
import { ConfirmProvider, ToastProvider } from './components/ui/Overlay';
import PublicLayout from './components/layout/PublicLayout';
import { RequireRole } from './components/layout/DashboardLayout';
import Home from './pages/public/Home';
import { About, Contact, ForCandidates, ForRecruiters, NotFound, Privacy, Terms } from './pages/public/InfoPages';
import { ForgotPassword, Login, Register, RegisterChoice, ResetPassword, RoleRedirect, VerifyEmail } from './pages/auth/AuthPages';
import CandidateOverview from './pages/candidate/Overview';
import { ApplicationDetail, ApplicationsPage } from './pages/candidate/Applications';
import { CandidateSettings, LinksPage, MyProfile, PreferencesPage } from './pages/candidate/ProfilePages';
import { CertificationsPage, EducationPage, ExperiencePage, ProjectsPage, SkillsPage } from './pages/candidate/Collections';
import RecruiterOverview from './pages/recruiter/Overview';
import { JDDetail, JDList, UploadJD } from './pages/recruiter/JDPages';
import { ShortlistDetail, ShortlistsPage } from './pages/recruiter/ShortlistPages';
import { CandidateDatabase, CandidateDetail } from './pages/recruiter/CandidatePages';
import { ActivityPage, AssistantPage, ComparePage, InterviewsPage, RecruiterProfile, RecruiterSettings } from './pages/recruiter/ToolPages';
import { MessagesPage, NotificationsPage } from './pages/CommonPages';
import { ClickSpark, SmoothScroll } from './components/fx/interactive';
import AdminPanel from './pages/admin/AdminPanel';
import ShortlistReport from './pages/recruiter/ShortlistReport';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RealtimeProvider>
          <ToastProvider>
            <ConfirmProvider>
              <ClickSpark />
              <SmoothScroll />
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route index element={<Home />} />
                  <Route path="for-candidates" element={<ForCandidates />} />
                  <Route path="for-recruiters" element={<ForRecruiters />} />
                  <Route path="about" element={<About />} />
                  <Route path="contact" element={<Contact />} />
                  <Route path="privacy" element={<Privacy />} />
                  <Route path="terms" element={<Terms />} />
                </Route>

                <Route path="login" element={<Login />} />
                <Route path="register" element={<RegisterChoice />} />
                <Route path="register/:role" element={<Register />} />
                <Route path="forgot-password" element={<ForgotPassword />} />
                <Route path="reset-password" element={<ResetPassword />} />
                <Route path="verify-email" element={<VerifyEmail />} />
                <Route path="dashboard" element={<RoleRedirect />} />

                {/* Private admin panel: not linked anywhere, protected by ADMIN_KEY. */}
                <Route path="admin-hiremind" element={<AdminPanel />} />
                {/* Printable shortlist report (full page, no sidebar). */}
                <Route path="recruiter/shortlists/:id/report" element={<ShortlistReport />} />

                <Route path="candidate" element={<RequireRole role="candidate" />}>
                  <Route index element={<CandidateOverview />} />
                  <Route path="profile" element={<MyProfile />} />
                  <Route path="education" element={<EducationPage />} />
                  <Route path="skills" element={<SkillsPage />} />
                  <Route path="projects" element={<ProjectsPage />} />
                  <Route path="experience" element={<ExperiencePage />} />
                  <Route path="certifications" element={<CertificationsPage />} />
                  <Route path="links" element={<LinksPage />} />
                  <Route path="preferences" element={<PreferencesPage />} />
                  <Route path="applications" element={<ApplicationsPage />} />
                  <Route path="applications/:id" element={<ApplicationDetail />} />
                  <Route path="messages" element={<MessagesPage />} />
                  <Route path="messages/:id" element={<MessagesPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="settings" element={<CandidateSettings />} />
                </Route>

                <Route path="recruiter" element={<RequireRole role="recruiter" />}>
                  <Route index element={<RecruiterOverview />} />
                  <Route path="upload" element={<UploadJD />} />
                  <Route path="jds" element={<JDList />} />
                  <Route path="jds/:id" element={<JDDetail />} />
                  <Route path="shortlists" element={<ShortlistsPage />} />
                  <Route path="shortlists/:id" element={<ShortlistDetail />} />
                  <Route path="candidates" element={<CandidateDatabase />} />
                  <Route path="candidates/:id" element={<CandidateDetail />} />
                  <Route path="assistant" element={<AssistantPage />} />
                  <Route path="compare" element={<ComparePage />} />
                  <Route path="interviews" element={<InterviewsPage />} />
                  <Route path="messages" element={<MessagesPage />} />
                  <Route path="messages/:id" element={<MessagesPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="activity" element={<ActivityPage />} />
                  <Route path="profile" element={<RecruiterProfile />} />
                  <Route path="settings" element={<RecruiterSettings />} />
                </Route>

                <Route element={<PublicLayout />}>
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </ConfirmProvider>
          </ToastProvider>
        </RealtimeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
