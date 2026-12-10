import { redirect } from "next/navigation";

// Only a redirect: nothing to prerender.
export const instant = false;


export default function Root() {
  redirect("/home");
}
