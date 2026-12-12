import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sign in · Fast check" };

// The sign-in page shares the app's colours and typeface; only its squarer shapes are its own (globals.css, .portada).
export default function LoginLayout({ children }: LayoutProps<"/login">) {
  return <div className="portada">{children}</div>;
}
