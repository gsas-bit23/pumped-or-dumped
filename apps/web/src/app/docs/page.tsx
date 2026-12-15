import Link from "next/link";
import CgBadge from "@/components/CgBadge";
import Stamp from "@/components/Stamp";
import { POD_PROGRAM_ID } from "@pod/shared/pod-program";

export const metadata = {
  title: "Guide: how to use POD",
  description: "A short, plain-words guide to POD: how to watch the pump.fun race, what PUMPED and DUMPED mean, how to read the safety check, and how free practice calls work.",
  alternates: { canonical: "/docs" },
};

const H = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="display scroll-mt-28 pt-8 text-2xl text-ink sm:text-3xl">{children}</h2>
);
const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link className="font-semibold text-track underline underline-offset-2" href={href}>{children}</Link>
);
const Ext = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a className="font-semibold text-track underline underline-offset-2" href={href} target="_blank" rel="noreferrer">{children}</a>
);

const TOC = [
  ["how-to-use", "How to use POD"],
  ["rule", "PUMPED / DUMPED"],
  ["safety", "Safety check"],
  ["quick-read", "Quick read"],
  ["calls", "Practice calls"],
  ["study", "Results page"],
  ["sources", "Where the data comes from"],
  ["limits", "Limits"],
] as const;

export default function Docs() {
  return (
    <article className="mx-auto max-w-3xl space-y-3 leading-relaxed text-ink2 [&_b]:text-ink [&_li]:my-1 [&_p]:my-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="display text-4xl text-ink sm:text-5xl">How to use POD</h1>
        <CgBadge />
      </div>
      <p className="text-lg">
        <b>POD (Pumped or Dumped)</b> shows brand-new pump.fun coins racing to “graduate”, checks them for red flags, and shows what
        graduated coins usually do next. It&apos;s free, and you never spend real money here.
      </p>
      <nav aria-label="On this page" className="flex flex-wrap gap-2 text-sm">
        {TOC.map(([id, l]) => (
          <a key={id} href={`#${id}`} className="chip inline-flex min-h-9 items-center px-3 font-semibold text-ink hover:border-ink">{l}</a>
        ))}
      </nav>

      <H id="how-to-use">How to use POD</H>
      <ol className="space-y-3">
        {[
          ["Watch the race", <>Open the <A href="/#race">live race</A>. Each runner is a new pump.fun coin. The further right it is, the closer it is to 100%. At 100% it “graduates” and starts trading on a normal market.</>],
          ["Tap a runner", <>You get its <b>safety check</b> (red flags in plain words) and our <b>quick read</b>.</>],
          ["Look up a coin you heard about", <>Paste its address or pump.fun link into the box on the home page to open its page, with a live price chart and live trades. This works for coins POD has seen: recent pump.fun coins and graduates.</>],
          ["See how graduates end up", <>On <A href="/study">Results</A>, the graduated coins we followed get a <b className="text-pumpink">PUMPED</b> or <b className="text-dumpink">DUMPED</b> stamp one hour later. Most get dumped, which is good to know before you buy.</>],
          ["Practice a call (optional, free)", <>Guess how a racing coin will end up and see if you were right. It uses test coins only. <a className="font-semibold text-track underline underline-offset-2" href="#calls">How it works</a>.</>],
        ].map(([t, d], i) => (
          <li key={i} className="card flex gap-3 p-4">
            <span className="display flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-flag text-base text-ink ring-[3px] ring-ink">{i + 1}</span>
            <div><div className="display text-base text-ink">{t}</div><p className="!mb-0 !mt-1 text-sm">{d}</p></div>
          </li>
        ))}
      </ol>

      <H id="rule">What the stamps mean</H>
      <div className="card grid gap-3 p-4 sm:grid-cols-3">
        <div className="space-y-2"><Stamp v="PUMPED" /><p className="text-sm">One hour after graduating, the price is <b>higher</b> than its first price on the new market.</p></div>
        <div className="space-y-2"><Stamp v="DUMPED" /><p className="text-sm">One hour after graduating, the price is the <b>same or lower</b>.</p></div>
        <div className="space-y-2"><Stamp v={null} /><p className="text-sm">The coin graduated about an hour ago or less. Check back soon. Small lists say WAIT. <b>NO DATA</b> means CoinGecko had no prices to judge it.</p></div>
      </div>
      <p className="text-sm">Why one hour? The first minutes after graduating are chaotic, and one hour is long enough to see where a coin settles. Coin pages also show the move after 5 minutes, 6 hours and 1 day.</p>

      <H id="safety">The safety check</H>
      <p>Every coin still in the race has one, on its card and its page. <b className="text-pumpink">✓ green</b> is a good sign, <b className="text-flagink">! yellow</b> means be careful, <b className="text-dumpink">✕ red</b> is a warning, and <b>?</b> means we haven&apos;t checked yet.</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li><b>Can the creator print more coins or freeze wallets?</b> If yes, that&apos;s red. pump.fun coins normally can&apos;t.</li>
        <li><b>Creator&apos;s own buy:</b> how much the creator bought at launch. A big share means they can sell a lot later.</li>
        <li><b>Launch bots:</b> how much fast bots grabbed in the first second. They often sell to people who buy later.</li>
        <li><b>Biggest wallet:</b> how much one wallet holds. One big holder can crash the price by selling.</li>
        <li><b>Race speed:</b> how fast the coin is filling up. “Stalled” or “going back” means more people are selling than buying.</li>
        <li><b>Mayhem mode:</b> a pump.fun bot trades this coin, so the race can move without real buyers.</li>
      </ul>

      <H id="quick-read">The quick read</H>
      <p>
        <b className="text-pumpink">▲ leaning PUMP</b> means the coin has more healthy signs. <b className="text-dumpink">▼ leaning DUMP</b> means it has more warning signs.
        It&apos;s a simple checklist score from the safety check plus buyers vs sellers, not a prediction. You can see how well it has done so far on <A href="/study#quick-read">Results</A>.
      </p>

      <H id="calls">Practice calls</H>
      <ol className="list-decimal space-y-1 pl-5">
        <li><b>Sign in</b> with a Solana wallet such as Phantom, Solflare or Backpack. Signing in just means signing a message. It doesn&apos;t send anything or cost anything.</li>
        <li><b>Get free test SOL</b> at <Ext href="https://faucet.solana.com">faucet.solana.com</Ext>. Calls run on Solana&apos;s free test network (devnet), so <b>no real money is involved</b>.</li>
        <li><b>Pick a coin that&apos;s still racing</b> and call <b>PUMPED</b>, <b>DUMPED</b> or <b>FAST FINISH</b>, then approve it in your wallet.</li>
      </ol>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li><b>PUMPED</b> wins if the coin graduates within a day and gets the PUMPED stamp.</li>
        <li><b>DUMPED</b> wins if it doesn&apos;t graduate within a day, or gets the DUMPED stamp.</li>
        <li><b>FAST FINISH</b> wins if it graduates within 30 minutes.</li>
        <li>If the coin had already graduated when you called it, or POD missed its graduation, the call is <b>VOID</b> and doesn&apos;t count.</li>
      </ul>
      <p className="text-sm">
        POD checks the result for you: real CoinGecko prices for PUMPED and DUMPED, the graduation time for FAST FINISH. The <A href="/calls">leaderboard</A> ranks callers by how often they&apos;re right.
        Every call and result is saved on Solana&apos;s test network, so anyone can check it. See the{" "}
        <Ext href={`https://explorer.solana.com/address/${POD_PROGRAM_ID.toBase58()}?cluster=devnet`}>POD calls record on Solana Explorer</Ext>.
      </p>

      <H id="study">The Results page</H>
      <p>
        <A href="/study">Results</A> shows how thousands of graduated pump.fun coins actually did: the share that got PUMPED vs DUMPED, the typical move after an hour and a day,
        and whether things like racing fast or lots of launch bots made any difference. It includes coins POD watched live plus about 2,200 earlier graduates from the week before POD started (December 5 to 11, 2026), and it updates every minute.
      </p>

      <H id="sources">Where the data comes from</H>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Prices, charts, live trades and every PUMPED / DUMPED verdict:</b> <Ext href="https://www.coingecko.com/en/api">Data by Coingecko API</Ext>. CoinGecko also tells POD about new launches and graduations.</li>
        <li><b>The race and safety check:</b> read straight from the <b>Solana</b> blockchain (the public record of every coin and trade), through <Ext href="https://www.helius.dev">Helius</Ext>, a service for reading Solana data.</li>
        <li><b>Practice calls:</b> saved on Solana&apos;s free test network (devnet).</li>
      </ul>

      <H id="limits">Limits</H>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li><b>Not financial advice.</b> POD never asks you to buy anything and never touches real money.</li>
        <li>Only pump.fun coins are in the race, and the track shows the ones closest to finishing, not every coin.</li>
        <li>POD can miss coins while its live feed is offline, and it forgets coins that stall for a long time.</li>
        <li>Brand-new coins can take a few minutes to get a price, and some checks can show “not known yet” for a while.</li>
        <li>Some coins jump by more than 1,000% in their first minute after graduating, usually when the creator bought everything at once. Normal buyers rarely get that price, so Results uses typical (middle) values, not averages.</li>
        <li>Groups with only a few coins on Results are noisy. Check the coin count before reading much into them.</li>
        <li>Past results don&apos;t predict the future. Most coins never graduate, and most graduates fall.</li>
      </ul>
      <p className="pt-4 text-xs text-mute">Solana data via Helius · not financial advice · <CgBadge /></p>
    </article>
  );
}
