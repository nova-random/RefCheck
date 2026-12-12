import type { Metadata } from "next";
import { CandidateProfile } from "./CandidateProfile";
import { candidate, job } from "./data";

export const metadata: Metadata = {
  title: `${candidate.name} · ${job.role} · ${job.company}`,
};

export default function Page() {
  return <CandidateProfile />;
}
