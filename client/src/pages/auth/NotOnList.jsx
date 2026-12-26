import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import { UserContext } from "../../context/UserContext";
import { getCurrentUser, logoutUser } from "../../api/auth.api";
import Logo from "../../components/Logo";

const button = "w-full cursor-pointer rounded-lg py-2.5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

// Shown instead of every page while the site is limited to the student list and
// this account isn't on it. The server refuses their requests as well.
function NotOnList() {
  const navigate = useNavigate();
  const { user, login, logout } = useContext(UserContext);
  const [checking, setChecking] = useState(false);

  const checkAgain = async () => {
    setChecking(true);
    try {
      const { data } = await getCurrentUser();
      if (data.notOnList) toast.error("Your email isn't on the list yet");
      login(data); // once they are listed, this opens the page they wanted
    } catch {
      toast.error("Couldn't check. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  const signOut = async () => {
    try {
      await logoutUser();
    } catch {
      // Signing out locally is enough if the server call fails.
    }
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-md">
        <Logo />
        <h1 className="mb-2 mt-6 text-3xl font-extrabold tracking-tight">Not on the list? Ask your pod lead</h1>
        <p className="text-sm text-muted-foreground">
          LCC DSA is open to one batch for now, and this email isn&apos;t on its student list:
        </p>
        <p className="my-4 break-words rounded-lg bg-muted px-4 py-3 text-sm font-medium">{user.email}</p>
        <p className="mb-6 text-sm text-muted-foreground">
          If you are in the batch, send this email to your pod lead. Once they add you, press Check again.
        </p>
        <div className="flex flex-col gap-3">
          <button onClick={checkAgain} disabled={checking} className={`${button} bg-primary text-primary-foreground hover:bg-primary-hover`}>
            {checking ? "Checking..." : "Check again"}
          </button>
          <button onClick={signOut} className={`${button} bg-muted hover:bg-accent`}>Sign out</button>
        </div>
      </div>
    </main>
  );
}

export default NotOnList;
