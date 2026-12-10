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
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-16 md:grid-cols-[1.3fr_1fr] md:py-24">
          <div>
            <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-muted">
              Google Ads · Meta Ads · Performance marketing
            </p>
            <h1 className="text-5xl font-bold leading-[1.05] tracking-tight text-ink md:text-7xl">
              get your business found.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Share your website and who you want to reach. befound designs, launches and manages the
              right Google and Meta campaigns to bring you leads and sales.
            </p>
            <div className="mt-10 flex flex-wrap gap-4">
              <Link
                href="/start"
                className="rounded-full bg-ink px-7 py-3.5 font-semibold text-white hover:bg-black"
              >
                Start your campaign brief
              </Link>
              <a
                href="#how"
                className="rounded-full border border-ink px-7 py-3.5 font-semibold text-ink hover:bg-ink hover:text-white"
              >
                How it works
              </a>
            </div>
          </div>
          <video
            className="mx-auto w-full max-w-sm"
            src="/befound-logo.mp4"
            poster="/befound-logo.jpg"
            autoPlay
            muted
            loop
            playsInline
            aria-label="befound logo"
          />
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-4xl font-bold lowercase tracking-tight text-ink">how it works.</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-2xl border border-line bg-white p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-ink font-bold text-white">
                {s.n}
              </div>
              <h3 className="mt-4 font-semibold text-ink">{s.title}</h3>
              <p className="mt-2 text-sm text-muted">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="rounded-3xl bg-ink px-8 py-12 text-white md:flex md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold">Starting from scratch? That&apos;s fine.</h2>
            <p className="mt-2 text-white/70">
              No ad accounts, tracking or creatives yet? We set up whatever is missing.
            </p>
          </div>
          <Link
            href="/start"
            className="mt-6 inline-block rounded-full bg-white px-7 py-3.5 font-semibold text-ink md:mt-0"
          >
            Get started
          </Link>
        </div>
      </section>
    </>
  );
}
