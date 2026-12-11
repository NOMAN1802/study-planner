import { redirect } from "next/navigation";

/** Office work moved to its own section. */
export default function StationOfficePage() {
  redirect("/office/tasks");
}
