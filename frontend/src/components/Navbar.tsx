import { useEffect, useState } from 'react';
import { ClipboardList, Menu, X, Zap } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Analyzer', href: '#analyzer' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'FAQ', href: '#faq' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (href: string) => {
    setOpen(false);
    if (href === '#analyzer') {
      window.setTimeout(() => {
        document.getElementById('analyzer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 0);
    }
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-sm shadow-navy-900/5'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" aria-label="Main navigation">
        <div className="flex h-16 items-center justify-between">
          <a href="#home" className="flex items-center gap-2.5 group" aria-label="BriefReady home">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-300 ${
                scrolled ? 'bg-navy-800' : 'bg-white/10 border border-white/20'
              }`}
            >
              <ClipboardList
                className={`h-5 w-5 transition-colors duration-300 ${
                  scrolled ? 'text-white' : 'text-blue-100'
                }`}
              />
            </span>
            <span className="flex flex-col leading-none">
              <span
                className={`text-lg font-bold tracking-tight transition-colors duration-300 ${
                  scrolled ? 'text-navy-900' : 'text-white'
                }`}
              >
                Brief<span className={scrolled ? 'text-blue-600' : 'text-blue-300'}>Ready</span>
              </span>
              <span
                className={`mt-0.5 text-[10px] font-medium uppercase tracking-widest transition-colors duration-300 ${
                  scrolled ? 'text-slate-500' : 'text-blue-200/80'
                }`}
              >
                Requirement AI
              </span>
            </span>
          </a>

          <div className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => handleNavClick(link.href)}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 ${
                  scrolled
                    ? 'text-slate-600 hover:text-navy-900 hover:bg-slate-100'
                    : 'text-blue-100/90 hover:text-white hover:bg-white/10'
                }`}
              >
                {link.label}
              </a>
            ))}
            <a
              href="#analyzer"
              onClick={() => handleNavClick('#analyzer')}
              className="ml-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition-all duration-200 hover:bg-blue-500 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-blue-600/30 active:translate-y-0"
            >
              <Zap className="h-4 w-4" />
              Analyze a brief
            </a>
          </div>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className={`md:hidden inline-flex items-center justify-center rounded-lg p-2 transition-colors ${
              scrolled
                ? 'text-navy-900 hover:bg-slate-100'
                : 'text-white hover:bg-white/10'
            }`}
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="md:hidden border-t border-slate-200 bg-white/95 backdrop-blur-md px-4 pb-4 pt-2">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => handleNavClick(link.href)}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-navy-900"
            >
              {link.label}
            </a>
          ))}
          <a
            href="#analyzer"
            onClick={() => handleNavClick('#analyzer')}
            className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Zap className="h-4 w-4" />
            Analyze a brief
          </a>
        </div>
      )}
    </header>
  );
}
