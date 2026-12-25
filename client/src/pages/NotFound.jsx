import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";

export default function NotFound({
  title = "Page not found",
  message = "The link may be old, or the address has a typo.",
}) {
  return (
    <>
      <Navbar />
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 bg-black px-6 text-center text-white">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-zinc-400">{message}</p>
        <Link to="/" className="rounded-lg bg-orange-500 px-4 py-2 font-semibold hover:bg-orange-600">Go home</Link>
      </main>
    </>
  );
}
