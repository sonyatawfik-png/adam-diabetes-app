/** Legacy path — the Doctor Summary became the GP Summary report. */
import { redirect } from "next/navigation";
export default function DoctorRedirect() { redirect("/reports/gp"); }
