import Link from "next/link";

const STEPS = [
  {
    n: "1",
    title: "Tell us about your business",
    body: "Your website, customers, service area, budget and goals. About 8 minutes.",
  },
  {
    n: "2",
    title: "Get your campaign blueprint",
    body: "We scan your site and design the right Google and Meta campaigns: keywords, audiences, ad copy and budget split.",
  },
  {
    n: "3",
    title: "Approve and go live",
    body: "Connect your ad accounts, or we set them up. Campaigns launch after our team and you approve them.",
  },
  {
    n: "4",
    title: "Track real results",
    body: "See leads, cost per lead and ROAS against your targets, with ongoing optimization.",
  },
];

export default function Home() {
  return (
    <>
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
          <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-blue-300">
            Google Ads · Meta Ads · Performance marketing
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
            Campaigns built for your business, not a template.
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-blue-100">
            Share your website and who you want to reach. bfound designs, launches and manages the
            right Google and Meta campaigns to bring you leads and sales.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link
              href="/start"
              className="rounded-lg bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-dark"
            >
              Start your campaign brief
            </Link>
            <a
              href="#how"
              className="rounded-lg border border-white/30 px-6 py-3 font-semibold text-white hover:bg-white/10"
            >
              How it works
            </a>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-3xl font-bold text-ink">How it works</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-2xl border border-line bg-white p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 font-bold text-brand">
                {s.n}
              </div>
              <h3 className="mt-4 font-semibold text-ink">{s.title}</h3>
              <p className="mt-2 text-sm text-muted">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="rounded-2xl bg-brand px-8 py-12 text-white md:flex md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold">Starting from scratch? That&apos;s fine.</h2>
            <p className="mt-2 text-blue-100">
              No ad accounts, tracking or creatives yet? We set up whatever is missing.
            </p>
          </div>
          <Link
            href="/start"
            className="mt-6 inline-block rounded-lg bg-white px-6 py-3 font-semibold text-brand md:mt-0"
          >
            Get started
          </Link>
        </div>
      </section>
    </>
  );
}
