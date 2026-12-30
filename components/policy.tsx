import { Footer } from "@/components/footer";
import { Band } from "@/components/topbar";
import { currentUser } from "@/lib/auth";
import { formatDate } from "@/lib/config";
import { UPDATED, type Section } from "@/lib/policies";

export async function Policy({ title, intro, sections }: { title: React.ReactNode; intro: string; sections: Section[] }) {
  const user = await currentUser();
  return (
    <>
      <Band user={user}>
        <div className="stack">
          <h1>{title}</h1>
          <p className="lead">{intro}</p>
        </div>
      </Band>
      <main className="wrap page policy">
        {sections.map((s) => (
          <section key={s.title}>
            <h2>{s.title}</h2>
            {s.body}
          </section>
        ))}
        <p className="muted">Last updated on {formatDate(UPDATED)}.</p>
      </main>
      <Footer user={user} />
    </>
  );
}