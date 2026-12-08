import { ArrowRight, FileText, MessageSquareQuote, ShieldCheck, Sparkles, Workflow } from 'lucide-react';

const STEPS = [
  {
    icon: FileText,
    title: 'Paste the brief',
    description:
      'Drop the raw client email, meeting notes or project description into the analyzer. Rough and unstructured is fine.',
  },
  {
    icon: Sparkles,
    title: 'AI clarifies it',
    description:
      'BriefReady separates what the client actually confirmed from what still needs a follow-up question.',
  },
  {
    icon: Workflow,
    title: 'Align and deliver',
    description:
      'Share the clarification questions, confirm the scope, then track the deliverables checklist to sign-off.',
  },
];

const FAQS = [
  {
    question: 'What does BriefReady actually do?',
    answer:
      'It takes an unstructured client request and turns it into a structured project brief: every point labelled Confirmed, Unclear or Missing with the client’s own words quoted, an editable draft brief, a deliverables checklist and prioritised questions to send back to the client.',
  },
  {
    question: 'Are assumptions ever shown as confirmed requirements?',
    answer:
      'No. Every Confirmed point must quote the client’s exact words, and that quote is checked against your original request. Anything vague or inferred is labelled Unclear, anything not stated is Missing, and the draft brief shows “To be confirmed” for those fields.',
  },
  {
    question: 'Where is my data sent?',
    answer:
      'Your brief is sent to the BriefReady analysis service, which returns the structured result. Nothing is stored in the browser and no API keys live in the frontend.',
  },
  {
    question: 'Can I copy the results?',
    answer:
      'Yes. Every section has a one-click copy button, and the full brief can be copied as a formatted report to paste into email, Notion or a project tool.',
  },
];

export default function Hero() {
  const scrollToAnalyzer = () => {
    document.getElementById('analyzer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section id="home" className="relative overflow-hidden">
      <div
        className="absolute inset-0 bg-navy-900"
        aria-hidden="true"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(37,99,235,0.35),transparent_55%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(14,165,233,0.18),transparent_50%)]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="pt-32 pb-20 sm:pt-40 sm:pb-28 lg:pt-44 lg:pb-32 text-center">
          <div className="mx-auto max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-blue-200 animate-fade-up">
              <Sparkles className="h-3.5 w-3.5" />
              AI-powered requirement clarification
            </span>

            <h1 className="mt-6 text-4xl font-bold leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-6xl animate-fade-up" style={{ animationDelay: '80ms' }}>
              Turn messy client briefs into{' '}
              <span className="bg-gradient-to-r from-blue-300 via-sky-300 to-blue-400 bg-clip-text text-transparent">
                crystal-clear scope
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-blue-100/85 animate-fade-up" style={{ animationDelay: '160ms' }}>
              BriefReady reads your client&apos;s project request, separates the confirmed
              requirements from the assumptions, and hands you the exact questions to ask before
              a single line of work begins.
            </p>

            <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row animate-fade-up" style={{ animationDelay: '240ms' }}>
              <button
                type="button"
                onClick={scrollToAnalyzer}
                className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-7 py-3.5 text-base font-semibold text-white shadow-xl shadow-blue-900/40 transition-all duration-200 hover:bg-blue-500 hover:-translate-y-0.5 hover:shadow-2xl hover:shadow-blue-900/50 active:translate-y-0 sm:w-auto"
              >
                Analyze a project brief
                <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
              <a
                href="#how-it-works"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-7 py-3.5 text-base font-semibold text-white backdrop-blur transition-all duration-200 hover:bg-white/10 hover:border-white/30 sm:w-auto"
              >
                See how it works
              </a>
            </div>

            <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-blue-100/70 animate-fade-up" style={{ animationDelay: '320ms' }}>
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                No key exposed in browser
              </span>
              <span className="inline-flex items-center gap-2">
                <MessageSquareQuote className="h-4 w-4 text-blue-300" />
                Client-ready questions
              </span>
              <span className="inline-flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-300" />
                Copyable full report
              </span>
            </div>
          </div>
        </div>
      </div>

      <div id="how-it-works" className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-20 sm:pb-28">
        <div className="grid gap-5 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <div
              key={step.title}
              className="group rounded-2xl border border-white/10 bg-white/[0.06] p-7 backdrop-blur transition-all duration-300 hover:bg-white/[0.09] hover:border-white/20 hover:-translate-y-1 animate-fade-up"
              style={{ animationDelay: `${200 + index * 100}ms` }}
            >
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/20 border border-blue-400/20 text-blue-200 transition-colors duration-300 group-hover:bg-blue-600/30">
                  <step.icon className="h-5 w-5" />
                </span>
                <span className="text-4xl font-bold text-white/10 select-none">
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-semibold text-white">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-blue-100/70">{step.description}</p>
            </div>
          ))}
        </div>
      </div>

      <div id="faq" className="relative mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 pb-24">
        <h2 className="text-center text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Frequently asked questions
        </h2>
        <div className="mt-8 space-y-3">
          {FAQS.map((faq) => (
            <details
              key={faq.question}
              className="group rounded-xl border border-white/10 bg-white/[0.06] backdrop-blur transition-colors duration-200 open:bg-white/[0.09] hover:border-white/20"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-white [&::-webkit-details-marker]:hidden">
                {faq.question}
                <ArrowRight className="h-4 w-4 shrink-0 text-blue-300 transition-transform duration-200 group-open:rotate-90" />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-blue-100/75">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
