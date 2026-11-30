import { Suspense } from "react";
import ProjectDetail from "../../../components/ProjectDetail";

export const metadata = { title: "Project" };

export default function Page() {
  return (
    <Suspense fallback={<div className="shell page"><p role="status">Loading project…</p></div>}>
      <ProjectDetail />
    </Suspense>
  );
}
