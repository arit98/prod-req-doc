import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink, Eyebrow } from '@/components/ui/primitives';

export const metadata: Metadata = {
  title: 'How it works',
  description:
    'Configure, design, proof and produce — the four stages of a Digital Heroes job, and what happens on the press-room side of each.',
};

const STAGES = [
  {
    n: '01',
    label: 'Configure',
    body: [
      'Choose a product and describe it in parameters: dimensions down to the millimetre, stock, finish, colour mode, hole pattern, quantity.',
      'There is no SKU per size. The unit price scales with the area you actually print, then volume tiers apply automatically as quantity rises.',
      'The quote you see is computed by the same engine that writes the order, on every keystroke — client side for speed, server side for truth.',
    ],
    detail: 'Pricing model: unit = base × (area ÷ reference area), floored, × option modifiers, × tier discount.',
  },
  {
    n: '02',
    label: 'Design',
    body: [
      'The studio opens with sensible starter artwork already inside the printable zone — not a blank canvas.',
      'Your trim size, margins, grommets and drill holes are zones on the canvas. Drag, resize and rotate freely; the element is clamped so it can never sit outside what prints.',
      'Bleed, exclusions and the trim edge are drawn as guides you can toggle. They never appear in the production PDF.',
    ],
    detail: 'Everything is stored in millimetres, so the screen, the proof PNG and the exported PDF agree.',
  },
  {
    n: '03',
    label: 'Proof',
    body: [
      'Placing an order freezes the artwork as proof version 1 and holds the job at “awaiting proof”.',
      'You approve or reject with a note. Approval releases the order and generates the production file set; rejection keeps it queued for a revision.',
      'Editing an order that is already awaiting approval cuts a new proof version — approval is never silently carried across a change.',
    ],
    detail: 'Hard gate: no transition into approved, queued or in-production is possible without an approved proof.',
  },
  {
    n: '04',
    label: 'Produce',
    body: [
      'The press room works from a kanban board: awaiting proof → approved → queued → press → finishing → QC → packed → shipped.',
      'Each move is validated server-side against the transition table and written to an audit trail with the actor and an optional note.',
      'Files — vector print PDF, CSV merge, JSON manifest — are downloadable from the order at any time, with a SHA-256 checksum.',
    ],
    detail: 'Regenerating a file set replaces the previous one; stale artifacts are never left behind.',
  },
];

const DESIGNER_FACTS = [
  ['Zone clamping', 'Rotated bounding boxes are tested, not just the raw rectangle — a 45° badge still has to fit.'],
  ['Exclusion zones', 'Grommets and drill holes push artwork out along the axis of least penetration.'],
  ['Merge fields', 'Bind {{number}} or {{name}} to a CSV column and preview any row before you approve.'],
  ['Exports', 'Proof PNG, vector PDF with selectable text, and the CSV the press loads.'],
];

const FAQ = [
  {
    q: 'Is there a subscription?',
    a: 'No. There are no seats, no tiers and no monthly minimum — you pay for the work that goes through the press. Set-up and tooling charges are one-off per job and are never discounted.',
  },
  {
    q: 'What happens if I change my artwork after approving?',
    a: 'The approval gate re-opens. Saving a design that has a proof in flight creates a new proof version and puts the order back to awaiting proof, so nothing is ever printed from artwork you have not seen.',
  },
  {
    q: 'Can I reorder last month’s job?',
    a: 'Yes. One click copies the artwork and the shipping details, re-prices at today’s rates, and — if the original proof was approved — skips the gate because it is identical, already-signed-off artwork.',
  },
  {
    q: 'Do you keep my payment details?',
    a: 'Checkout in this build is simulated: the full order flow runs, with a mock payment step and no card data. Swap in a payment provider without touching the order path.',
  },
];

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20">
      <Eyebrow>How it works</Eyebrow>
      <h1 className="display mt-4 max-w-[16ch] text-[clamp(2.5rem,6vw,4.5rem)] text-paper">
        Parameter in, <span className="text-signal">press file</span> out.
      </h1>
      <p className="mt-5 max-w-[62ch] text-base leading-relaxed text-paper/60">
        Four stages, one audit trail. Every stage is guarded by the server rather than by the
        interface — the UI simply shows you where the job actually is.
      </p>

      <ol className="mt-14 space-y-px border border-line bg-line">
        {STAGES.map((stage) => (
          <li key={stage.n} className="grid gap-6 bg-ink p-6 md:grid-cols-[auto_1fr_20rem] md:p-8">
            <div className="display text-5xl text-signal/30 md:text-6xl">{stage.n}</div>
            <div>
              <h2 className="display text-2xl text-paper">{stage.label}</h2>
              <div className="mt-3 space-y-3">
                {stage.body.map((para) => (
                  <p key={para} className="max-w-[68ch] text-sm leading-relaxed text-paper/60">
                    {para}
                  </p>
                ))}
              </div>
            </div>
            <div className="border-l-2 border-signal/60 pl-4 text-xs leading-relaxed text-paper/50 md:border-l md:border-line md:pl-4">
              <div className="mono-label mb-1.5 text-paper/40">Under the hood</div>
              {stage.detail}
            </div>
          </li>
        ))}
      </ol>

      {/* Designer facts -------------------------------------------------- */}
      <section className="mt-16">
        <Eyebrow>The studio</Eyebrow>
        <h2 className="display mt-3 text-3xl">A canvas that knows it is going to press</h2>
        <dl className="mt-6 grid gap-px border border-line bg-line sm:grid-cols-2">
          {DESIGNER_FACTS.map(([k, v]) => (
            <div key={k} className="bg-ink p-5">
              <dt className="mono-label text-signal">{k}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-paper/60">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* FAQ ------------------------------------------------------------- */}
      <section className="mt-16">
        <Eyebrow>Straight answers</Eyebrow>
        <h2 className="display mt-3 text-3xl">Questions</h2>
        <div className="mt-6 divide-y divide-line border border-line">
          {FAQ.map((item) => (
            <div key={item.q} className="p-5">
              <h3 className="text-base font-semibold text-paper">{item.q}</h3>
              <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-paper/60">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-14 flex flex-wrap gap-3">
        <ButtonLink href="/products">Browse the catalogue</ButtonLink>
        <ButtonLink href="/signup" variant="secondary">
          Create an account
        </ButtonLink>
        <Link href="/login" className="mono-label self-center px-3 py-2.5 text-signal hover:text-signal-2">
          Sign in →
        </Link>
      </div>
    </div>
  );
}
