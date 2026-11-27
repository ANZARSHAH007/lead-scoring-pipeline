import { redirect } from "next/navigation";

/** Rank leads is the default page (`design-system/.../pages/rank-leads.md`). A redirect
 *  rather than a duplicate of it, so there is one route per page and one place to change. */
export default function Home() {
  redirect("/rank");
}
