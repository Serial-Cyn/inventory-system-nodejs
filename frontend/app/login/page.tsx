"use client";
import { useState, useEffect } from "react";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [captchaExpected, setCaptchaExpected] = useState("");
  const [msg, setMsg] = useState("");

  async function fetchCaptcha() {
    const res = await fetch("http://localhost:4000/auth/captcha");
    const j = await res.json();
    setCaptchaExpected(j.captcha);
  }

  useEffect(() => {
    fetchCaptcha();
  }, []);

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const res = await fetch("http://localhost:4000/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username, password, captcha, captchaExpected }),
    });
    const j = await res.json();
    if (res.ok) {
      // mark that the user logged in through the login page
      try {
        sessionStorage.setItem("auth_via_login", "1");
      } catch (e) {
        // ignore sessionStorage errors
      }
      location.href = "/dashboard";
    }
    else setMsg(j.error || "Login failed");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md bg-white rounded-lg shadow p-6">
        <h2 className="text-2xl font-bold text-sky-800 mb-2">Login</h2>
        <p className="text-sm text-slate-600 mb-4">Sign in with your administrator account</p>

        <form onSubmit={login} className="space-y-4">
          <div>
            <label htmlFor="username" className="sr-only">Username</label>
            <input
              id="username"
              className="w-full border rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sky-300"
              value={username}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUsername(e.target.value)}
              placeholder="Username"
              aria-label="Username"
              required
            />
          </div>

          <div>
            <label htmlFor="password" className="sr-only">Password</label>
            <input
              id="password"
              className="w-full border rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sky-300"
              value={password}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
              placeholder="Password"
              type="password"
              aria-label="Password"
              required
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-slate-100 rounded px-3 py-2 inline-block text-slate-800" aria-hidden>
              <span className="text-sm">CAPTCHA:</span> <strong className="ml-2">{captchaExpected}</strong>
            </div>
            <button
              type="button"
              className="text-sm text-sky-700 hover:underline focus:outline-none focus:ring-2 focus:ring-sky-300 rounded px-2 py-1"
              onClick={fetchCaptcha}
              aria-label="Refresh captcha"
            >
              Refresh
            </button>
          </div>

          <div>
            <label htmlFor="captcha" className="sr-only">Enter captcha</label>
            <input
              id="captcha"
              className="w-full border rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sky-300"
              value={captcha}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCaptcha(e.target.value)}
              placeholder="Enter captcha"
              aria-label="Captcha"
              required
            />
          </div>

          <div>
            <button
              type="submit"
              className="w-full bg-sky-700 hover:bg-sky-800 text-white font-semibold py-2 px-4 rounded focus:outline-none focus:ring-2 focus:ring-sky-300"
            >
              Login
            </button>
          </div>

          {msg ? (
            <div className="text-red-700 text-sm" role="status" aria-live="polite">
              {msg}
            </div>
          ) : null}
        </form>
      </div>
    </div>
  );
}
