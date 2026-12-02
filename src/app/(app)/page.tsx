import { redirect } from "next/navigation";

// Portfolio is the home screen in a later milestone; Explore is the only screen for now.
export default function Home() {
  redirect("/explore");
}
