import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sign in · Fast check" };

export default function LoginLayout({ children }: LayoutProps<"/login">) {
  return children;
}
