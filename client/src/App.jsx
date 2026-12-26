import { Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { lazy, Suspense, useContext } from "react";
import { Toaster } from "react-hot-toast";
import { useTodayContestToasts } from "./components/hooks/useTodayContestToasts.jsx";
import { UserContext } from "./context/UserContext.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import ScrollToTop from "./components/ScrollToTop.jsx";
import VerifyReminder from "./components/VerifyReminder.jsx";

// Every page is its own chunk, so a visitor downloads only the code for the
// page they open. The workspace shell stays small and pages stream in.
const NotOnList = lazy(() => import("./pages/auth/NotOnList.jsx"));
const NotFound = lazy(() => import("./pages/NotFound.jsx"));
const PublicProfile = lazy(() => import("./pages/profile/PublicProfile.jsx"));
const LandingPage = lazy(() => import("./pages/LandingPage/LandingPage.jsx"));
const Login = lazy(() => import("./pages/auth/Login.jsx"));
const Register = lazy(() => import("./pages/auth/Register.jsx"));
const EmailVerification = lazy(() => import("./pages/auth/EmailVerification.jsx"));
const Forgotpassword = lazy(() => import("./pages/auth/Forgotpassword.jsx"));
const OAuthSuccess = lazy(() => import("./pages/auth/OAuthSuccess.jsx"));
const Onboarding = lazy(() => import("./pages/auth/Onboarding.jsx"));
const Profile = lazy(() => import("./pages/profile/Profile.jsx"));
const CompanyDashboard = lazy(() => import("./pages/CompanyWiseKit/CompanyDashboard.jsx"));
const Contest = lazy(() => import("./pages/event/Contest.jsx"));
const PublicContests = lazy(() => import("./pages/event/PublicContests.jsx"));
const Workspace = lazy(() => import("./pages/Workspace/Workspace.jsx"));
const WorkspaceHome = lazy(() => import("./pages/Workspace/WorkspaceHome.jsx"));
const UserData = lazy(() => import("./components/Profile/UserData.jsx"));
const LoveBabbarSheet = lazy(() => import("./components/workspace/sheetsDash/LoveBabbarSheet.jsx"));
const PracticeSheet = lazy(() => import("./components/workspace/sheetsDash/PracticeSheet.jsx"));
const StriversA2ZSheet = lazy(() => import("./components/workspace/sheetsDash/StriversA2ZSheet.jsx"));
const LoveBabbartopic = lazy(() => import("./components/workspace/sheetsDash/LoveBabbartopic.jsx"));
const Community = lazy(() => import("./components/workspace/community/Community.jsx"));
const Room = lazy(() => import("./components/workspace/room/Room.jsx"));
const RoomSpace = lazy(() => import("./components/workspace/room/RoomSpace.jsx"));
const Bookmarks = lazy(() => import("./components/workspace/Bookmarks.jsx"));
const Progress = lazy(() => import("./pages/progress/Progress.jsx"));
const Assignments = lazy(() => import("./pages/assignments/Assignments.jsx"));
const AdminConsole = lazy(() => import("./pages/admin/AdminConsole.jsx"));
const Practice = lazy(() => import("./pages/practice/Practice.jsx"));

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-brand" />
  </div>
);

const needsOnboarding = (user) => user.role !== "admin" && !user.onboardingComplete;

// skipOnboarding is only for the onboarding page itself.
const ProtectedRoute = ({ children, skipOnboarding = false }) => {
  const { user, isAuthLoading } = useContext(UserContext);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-brand" />
      </div>
    );
  }

  // Not logged in at all — send to login
  if (!user || !user.email) {
    return <Navigate to="/login" replace />;
  }

  // Logged in but email not verified — send to verification page
  // Google OAuth users are always verified; skip this check for them
  if (!user.isEmailVerified && user.authProvider !== "google") {
    return <Navigate to="/verify-email" replace />;
  }

  if (user.notOnList) return <NotOnList />;

  if (!skipOnboarding && needsOnboarding(user)) {
    return <Navigate to="/onboarding" replace />;
  }

  return children;
};

// The server enforces admin access on every request; this only hides the page.
const AdminRoute = ({ children }) => {
  const { user } = useContext(UserContext);
  if (user?.role !== "admin") return <Navigate to="/workspace" replace />;
  return children;
};

const PublicRoute = ({ children }) => {
  const { user, isAuthLoading } = useContext(UserContext);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-brand" />
      </div>
    );
  }

  if (user && user.email) {
    return <Navigate to="/workspace" replace />;
  }
  return children;
};

const RedirectToWorkspaceCompanyKit = () => {
  const { companySlug } = useParams();
  return <Navigate to={`/workspace/company-kit/${companySlug}`} replace />;
};

const MilestoneEffects = lazy(() => import("./components/milestones/MilestoneEffects.jsx"));

function App() {
  useTodayContestToasts();
  const { pathname } = useLocation();

  return (
    <>
      <Suspense fallback={null}><MilestoneEffects /></Suspense>
      <Toaster
        position="top-right"
        reverseOrder={false}
        containerStyle={{ top: 70, right: 16 }}
        toastOptions={{
          duration: 6000,
          style: {
            background: "var(--muted)",
            color: "var(--foreground)",
            border: "1px solid var(--border)",
            borderRadius: "8px",
            padding: "8px 12px",
            fontSize: "12px",
            maxWidth: "240px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
          },
        }}
      />
      <ScrollToTop />
      <ErrorBoundary path={pathname}>
      <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<Navigate to="/workspace" replace />} />
        <Route path="/company" element={<Navigate to="/workspace/company-kit" replace />} />
        <Route
          path="/company/:companySlug"
          element={
            <ProtectedRoute>
              <RedirectToWorkspaceCompanyKit />
            </ProtectedRoute>
          }
        />
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicRoute>
              <Register />
            </PublicRoute>
          }
        />
        <Route path="/events" element={<PublicContests />} />
        <Route path="/verify-email" element={<EmailVerification />} />
        <Route path="/verify-email/:token" element={<EmailVerification />} />
        <Route
          path="/forgot-password"
          element={
            <PublicRoute>
              <Forgotpassword />
            </PublicRoute>
          }
        />
        <Route
          path="/forgot-password/:token"
          element={
            <PublicRoute>
              <Forgotpassword />
            </PublicRoute>
          }
        />
        <Route
          path="/reset-password/:token"
          element={
            <PublicRoute>
              <Forgotpassword />
            </PublicRoute>
          }
        />

        <Route path="/oauth-success" element={<OAuthSuccess />} />
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute skipOnboarding>
              <Onboarding />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route path="/profile/:username" element={<PublicProfile />} />
        <Route
          path="/user_data"
          element={
            <ProtectedRoute>
              <UserData />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workspace"
          element={
            <ProtectedRoute>
              <Workspace />
            </ProtectedRoute>
          }
        >
          <Route index element={<WorkspaceHome />} />
          <Route path="sheets" element={<Practice tab="sheets" />} />
          <Route path="sheets/love-babbar-450" element={<LoveBabbarSheet />} />
          <Route
            path="sheets/love-babbar-450/:topicSlug"
            element={<LoveBabbartopic />}
          />
          <Route path="sheets/strivers-a2z" element={<StriversA2ZSheet />} />
          <Route path="sheets/:slug" element={<PracticeSheet />} />
          <Route path="profile" element={<Profile />} />
          <Route path="profile/:username" element={<Profile />} />
          <Route path="community" element={<Community />} />
          <Route path="room" element={<Room />} />
          <Route path="room/:roomId" element={<RoomSpace />} />
          <Route path="company-kit" element={<Practice tab="companies" />} />
          <Route
            path="company-kit/:companySlug"
            element={<CompanyDashboard />}
          />
          <Route path="bookmarks" element={<Bookmarks />} />
          <Route path="assignments" element={<Practice tab="assignments" />} />
          <Route path="juspay-oa" element={<Assignments section="juspay-oa" />} />
          <Route path="calendar" element={<Contest />} />
          <Route path="milestones" element={<Progress tab="milestones" />} />
          <Route path="scores" element={<Progress tab="scores" />} />
          <Route path="scores/:eventId" element={<Progress tab="scores" />} />
          <Route path="resources" element={<Practice tab="resources" />} />
          <Route path="admin" element={<AdminRoute><AdminConsole /></AdminRoute>} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      </ErrorBoundary>
      <VerifyReminder />
    </>
  );
}

export default App;
