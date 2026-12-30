import { Policy } from "@/components/policy";
import { privacy } from "@/lib/policies";

export const metadata = { title: "Privacy" };

export default function Privacy() {
  return <Policy title={<>Your <em>privacy</em></>} intro="What we keep about you, why we keep it, and what you can ask us to do." sections={privacy()} />;
}