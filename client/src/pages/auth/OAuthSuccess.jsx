import { useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentUser } from "../../api/auth.api";
import { UserContext } from "../../context/UserContext";
import { GOOGLE_ATTEMPT } from "../../lib/googleAttempt";


function OAuthSuccess() {
  const navigate = useNavigate();
  const { login } = useContext(UserContext);

  useEffect(() => {
    getCurrentUser()
      .then((res) => {
        const data = res?.data || res;
        if (data) {
          sessionStorage.removeItem(GOOGLE_ATTEMPT);
          login(data);
          const needsOnboarding = data.role !== "admin" && !data.onboardingComplete;
          navigate(needsOnboarding ? "/onboarding" : "/workspace", { replace: true });
        } else {
          navigate("/login?error=oauth_failed", { replace: true });
        }
      })
      .catch(() => {
        navigate("/login?error=oauth_failed", { replace: true });
      });
  }, [login, navigate]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-brand" />
      <p className="text-muted-foreground text-sm">Signing you in...</p>
    </div>
  );
}

export default OAuthSuccess;
