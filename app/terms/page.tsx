import { Policy } from "@/components/policy";
import { terms } from "@/lib/policies";

export const metadata = { title: "Terms" };

export default function Terms() {
  return <Policy title={<>Terms of <em>use</em></>} intro="What you can expect from us, and what we ask of you." sections={terms()} />;
}