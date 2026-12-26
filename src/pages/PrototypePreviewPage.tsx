import { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  Check,
  CheckCheck,
  ChevronRight,
  Clock,
  Download,
  MapPin,
  MessageCircle,
  Plus,
  ReceiptText,
  Search,
  Send,
  Sparkles,
  User,
  UserCheck,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { BillioLogo } from '@/components/BillioLogo';

type ScreenId = '01' | '02A' | '02B' | '02C' | '03' | '04' | '05' | '06A' | '06B';
type TransitionKind = 'transition-push-left' | 'transition-push-right' | 'transition-sheet-up' | 'transition-dissolve';

const SCREEN_LIST: Array<{ id: ScreenId; label: string; flow: string }> = [
  { id: '01', label: '01 · /join', flow: 'Flow 1' },
  { id: '02A', label: '02A · Login', flow: 'Flow 1' },
  { id: '02B', label: '02B · Setup', flow: 'Flow 1' },
  { id: '02C', label: '02C · Pending', flow: 'Flow 1' },
  { id: '03', label: '03 · Admin Home', flow: 'Flow 2' },
  { id: '04', label: '04 · Scan & OCR', flow: 'Flow 2' },
  { id: '05', label: '05 · Buyers', flow: 'Flow 2' },
  { id: '06A', label: '06A · Buyer Feed', flow: 'Flow 3' },
  { id: '06B', label: '06B · Focus View', flow: 'Flow 3' },
];

/**
 * Interactive Figma Prototype Preview replicating all 9 screens & exact transitions
 * (cubic-bezier(0.22, 1, 0.36, 1)) without requiring live Supabase keys.
 */
export function PrototypePreviewPage() {
  const [screen, setScreen] = useState<ScreenId>('03');
  const [anim, setAnim] = useState<TransitionKind>('transition-dissolve');
  const [buyerTab, setBuyerTab] = useState<'pending' | 'approved'>('pending');
  const [selectedZones, setSelectedZones] = useState<string[]>(['College St']);
  const [zoomed, setZoomed] = useState(false);

  const go = (next: ScreenId, transition: TransitionKind) => {
    setAnim(transition);
    setScreen(next);
  };

  const toggleZone = (z: string) => {
    setSelectedZones((prev) => (prev.includes(z) ? prev.filter((item) => item !== z) : [...prev, z]));
  };

  return (
    <div className="obsidian-canvas flex min-h-screen flex-col items-center px-4 py-6 text-white">
      {/* Top Prototype Switcher Bar */}
      <div className="mb-5 w-full max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="tabular-mono text-[11px] uppercase tracking-widest text-zinc-400">
              Billio Interactive Prototype · 9 Screens
            </p>
            <h1 className="text-lg font-semibold tracking-[-0.02em]">Obsidian &amp; Sheet Preview</h1>
          </div>
          <a
            href="https://www.figma.com/design/UyO547Awxe40XohwoaPQlE"
            target="_blank"
            rel="noreferrer"
            className="frosted-btn rounded-full px-4 py-2 text-xs font-medium text-white"
          >
            Open Figma File ↗
          </a>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {SCREEN_LIST.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => go(s.id, 'transition-dissolve')}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                screen === s.id
                  ? 'bg-white text-[#09090B]'
                  : 'obsidian-ring bg-[#141417] text-zinc-300 hover:text-white'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile 390×844 Interactive Frame */}
      <div className="relative h-[844px] w-full max-w-[390px] overflow-hidden rounded-[48px] border border-white/15 bg-[#09090B] shadow-[0_32px_90px_rgba(0,0,0,0.75)]">
        <div key={screen} className={`h-full w-full ${anim}`}>
          {/* 01 · Smart Share (/join) */}
          {screen === '01' && (
            <div className="obsidian-canvas flex h-full flex-col items-center justify-between px-5 pt-14 pb-8 text-center">
              <div className="flex flex-col items-center">
                <BillioLogo size={76} className="mb-5 shadow-2xl" />
                <h2 className="text-3xl font-semibold tracking-[-0.02em]">Billio</h2>
                <p className="mt-1.5 text-sm text-zinc-300">Instant receipts &amp; dispatches</p>
              </div>

              <div className="w-full space-y-3 text-left">
                <div className="obsidian-ring rounded-3xl bg-[#141417] p-5">
                  <p className="tabular-mono text-[11px] font-medium text-[#22C55E]">ANDROID</p>
                  <p className="mt-1 text-base font-semibold">Download Android App</p>
                  <p className="tabular-mono text-xs text-zinc-400">v1.0.0 · 4.2 MB</p>
                  <button
                    type="button"
                    onClick={() => go('02A', 'transition-push-left')}
                    className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-[#09090B]"
                  >
                    <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    Open Billio
                  </button>
                </div>

                <div className="obsidian-ring rounded-3xl bg-[#141417] p-5">
                  <p className="tabular-mono text-[11px] font-medium text-zinc-400">iOS SAFARI</p>
                  <p className="mt-1 text-sm font-semibold">Install for Push Alerts</p>
                  <p className="mt-1.5 text-xs text-zinc-300">1. Tap Share → 2. Add to Home Screen</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => go('02A', 'transition-push-left')}
                className="min-h-[44px] text-xs font-medium text-zinc-300 underline-offset-4 hover:underline"
              >
                Already installed? Open →
              </button>
            </div>
          )}

          {/* 02A · Login */}
          {screen === '02A' && (
            <div className="obsidian-canvas flex h-full flex-col justify-between">
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <BillioLogo size={78} className="mb-5" />
                <h2 className="text-3xl font-semibold tracking-[-0.02em]">Sign in to Billio</h2>
                <p className="mt-2 max-w-[260px] text-sm text-zinc-300">
                  Direct receipts &amp; updates between distributor and bookstores.
                </p>
              </div>
              <div className="rounded-t-[32px] bg-white px-6 pb-9 pt-7 text-[#111111]">
                <h3 className="text-xl font-semibold tracking-[-0.02em]">Welcome back</h3>
                <p className="mt-1 text-sm text-zinc-600">Sign in to view your assigned receipts.</p>
                <button
                  type="button"
                  onClick={() => go('02B', 'transition-push-left')}
                  className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-[#09090B] text-sm font-semibold text-white"
                >
                  Continue with Google
                </button>
                <button
                  type="button"
                  onClick={() => go('02B', 'transition-push-left')}
                  className="mt-3 flex h-12 w-full items-center justify-center rounded-full bg-[#F4F4F5] text-sm font-medium text-[#111111]"
                >
                  Use Email &amp; Password
                </button>
              </div>
            </div>
          )}

          {/* 02B · Setup */}
          {screen === '02B' && (
            <div className="obsidian-canvas flex h-full flex-col justify-between px-5 pt-14 pb-8">
              <div>
                <h2 className="text-2xl font-semibold tracking-[-0.02em]">Complete Your Profile</h2>
                <p className="mt-1 text-xs text-zinc-400">Synced: Google Name &amp; Avatar</p>
                <div className="mt-6 space-y-3">
                  <div className="obsidian-ring rounded-2xl bg-[#141417] px-4 py-3.5 text-sm text-zinc-200">
                    Metro Book House
                  </div>
                  <div className="obsidian-ring rounded-2xl bg-[#141417] px-4 py-3.5 text-sm text-zinc-200">
                    Zone: College St
                  </div>
                  <div className="obsidian-ring rounded-2xl bg-[#141417] px-4 py-3.5 text-sm text-zinc-400">
                    Phone (Optional)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => go('02C', 'transition-dissolve')}
                className="flex h-12 w-full items-center justify-center rounded-full bg-white text-sm font-semibold text-[#09090B]"
              >
                Request Access
              </button>
            </div>
          )}

          {/* 02C · Pending Approval */}
          {screen === '02C' && (
            <div className="obsidian-canvas flex h-full flex-col justify-between px-5 pt-12 pb-8">
              <button
                type="button"
                onClick={() => go('02B', 'transition-push-right')}
                className="frosted-btn flex h-11 w-fit items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                Back to Profile
              </button>

              <div className="flex flex-col items-center text-center">
                <BillioLogo size={68} className="mb-5" />
                <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/15 px-3.5 py-1.5 text-xs font-medium text-[#F59E0B] ring-1 ring-[#F59E0B]/30">
                  <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Pending Approval
                </div>
                <h2 className="text-2xl font-semibold tracking-[-0.02em]">Almost there</h2>
                <p className="mt-2 max-w-[260px] text-sm text-zinc-300">
                  Your distributor will activate your bookstore account shortly.
                </p>
              </div>

              <button
                type="button"
                onClick={() => go('06A', 'transition-dissolve')}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-[#09090B]"
              >
                <MessageCircle className="h-4 w-4 text-[#16A34A]" strokeWidth={1.75} aria-hidden="true" />
                Message on WhatsApp
              </button>
            </div>
          )}

          {/* 03 · Admin Home (Signature Obsidian & Sheet) */}
          {screen === '03' && (
            <div className="relative flex h-full flex-col bg-white text-[#111111]">
              <div className="px-2 pt-2">
                <header className="obsidian-canvas obsidian-ring rounded-[40px] px-5 pt-10 pb-6 text-white shadow-[0_18px_45px_rgba(0,0,0,0.22)]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="obsidian-ring flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-sm font-semibold">
                        A
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-zinc-400">Distributor</p>
                        <p className="text-base font-semibold tracking-[-0.02em]">Billio Admin</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Pending buyer requests"
                      onClick={() => go('05', 'transition-dissolve')}
                      className="frosted-btn relative flex h-11 w-11 items-center justify-center rounded-full"
                    >
                      <Bell className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#22C55E]" />
                    </button>
                  </div>

                  <div className="obsidian-ring mt-6 grid grid-cols-3 divide-x divide-white/10 rounded-3xl bg-white/[0.03] py-4 text-center">
                    <div>
                      <p className="tabular-mono text-2xl font-medium">35</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">Sent</p>
                    </div>
                    <div>
                      <p className="tabular-mono text-2xl font-medium">18</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">Buyers</p>
                    </div>
                    <div>
                      <p className="tabular-mono text-2xl font-medium">04</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">Zones</p>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                    <button
                      type="button"
                      onClick={() => go('04', 'transition-sheet-up')}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#09090B]">
                        <Plus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium text-zinc-200">Scan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => go('05', 'transition-dissolve')}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <span className="frosted-btn flex h-12 w-12 items-center justify-center rounded-full text-white">
                        <MapPin className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium text-zinc-300">Zones</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => go('05', 'transition-dissolve')}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <span className="frosted-btn flex h-12 w-12 items-center justify-center rounded-full text-white">
                        <UserCheck className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium text-zinc-300">Requests</span>
                    </button>
                  </div>
                </header>
              </div>

              <div className="mx-auto mt-3.5 h-1 w-10 rounded-full bg-[#111111]/60" />

              <main className="flex-1 px-5 pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-semibold tracking-[-0.02em]">Recent Dispatches</h2>
                  <span className="text-xs font-medium text-zinc-600">See All</span>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => go('06B', 'transition-sheet-up')}
                    className="flex w-full items-center justify-between rounded-3xl bg-[#09090B] px-4 py-3.5 text-left text-white"
                  >
                    <div>
                      <p className="tabular-mono text-sm font-semibold">#ORD-1042</p>
                      <p className="mt-0.5 text-xs text-zinc-300">College St · ✓ 4/5 Seen</p>
                    </div>
                    <span className="tabular-mono text-sm font-semibold text-[#22C55E]">₹4,200</span>
                  </button>

                  {[
                    { id: '#ORD-1041', meta: 'Central · ✓ 2/2 Seen', amt: '₹1,850' },
                    { id: '#ORD-1039', meta: 'North · ✓ 3/4 Seen', amt: '₹2,940' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => go('06B', 'transition-sheet-up')}
                      className="flex w-full items-center justify-between rounded-3xl bg-[#F4F4F5] px-4 py-3.5 text-left"
                    >
                      <div>
                        <p className="tabular-mono text-sm font-semibold text-[#111111]">{r.id}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-600">
                          <CheckCheck className="h-3.5 w-3.5 text-[#16A34A]" strokeWidth={1.75} aria-hidden="true" />
                          {r.meta}
                        </p>
                      </div>
                      <span className="tabular-mono text-sm font-semibold text-[#111111]">{r.amt}</span>
                    </button>
                  ))}
                </div>
              </main>

              {/* Floating Capsule Dock */}
              <div className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-3">
                <div className="flex items-center gap-1 rounded-full bg-[#09090B] p-1.5 shadow-xl ring-1 ring-white/15">
                  <button type="button" className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-[#09090B]">
                    <ReceiptText className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Feed
                  </button>
                  <button
                    type="button"
                    onClick={() => go('05', 'transition-dissolve')}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-xs font-medium text-zinc-300"
                  >
                    <Users className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Buyers
                  </button>
                  <button type="button" className="flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-xs font-medium text-zinc-300">
                    <User className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Me
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="New dispatch"
                  onClick={() => go('04', 'transition-sheet-up')}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-[#09090B] text-white shadow-xl ring-1 ring-white/15"
                >
                  <Plus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* 04 · Admin Scan & OCR */}
          {screen === '04' && (
            <div className="obsidian-canvas flex h-full flex-col justify-between px-5 pt-11 pb-8">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => go('03', 'transition-push-right')}
                    className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full"
                    aria-label="Back to admin home"
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <h2 className="text-base font-semibold">New Dispatch</h2>
                  <div className="w-11" />
                </div>

                <div className="obsidian-ring flex h-44 flex-col items-center justify-center gap-2 rounded-[20px] bg-[#141417]">
                  <Camera className="h-7 w-7 text-zinc-300" strokeWidth={1.5} aria-hidden="true" />
                  <p className="text-xs text-zinc-400">Receipt Photo Preview · Retake ↻</p>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  OCR Extracted (Editable)
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="obsidian-ring tabular-mono rounded-2xl bg-[#141417] px-3.5 py-3 text-sm">#ORD-1043</div>
                  <div className="obsidian-ring tabular-mono rounded-2xl bg-[#141417] px-3.5 py-3 text-sm">₹ 3,450</div>
                </div>
                <div className="obsidian-ring rounded-2xl bg-[#141417] px-3.5 py-3 text-sm text-zinc-200">
                  12x Physics Vol 2, 5x Chem
                </div>

                <div>
                  <p className="mb-2 text-xs text-zinc-400">Send To (Zones)</p>
                  <div className="flex flex-wrap gap-2">
                    {['College St', 'Central', 'North'].map((z) => {
                      const active = selectedZones.includes(z);
                      return (
                        <button
                          key={z}
                          type="button"
                          onClick={() => toggleZone(z)}
                          className={`min-h-[36px] rounded-full px-3.5 text-xs font-medium ${
                            active ? 'bg-white text-[#09090B]' : 'frosted-btn text-zinc-200'
                          }`}
                        >
                          {active ? '■ ' : '□ '}
                          {z}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => go('03', 'transition-dissolve')}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-[#09090B]"
              >
                <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Send Receipt Now →
              </button>
            </div>
          )}

          {/* 05 · Admin Buyers */}
          {screen === '05' && (
            <div className="obsidian-canvas relative flex h-full flex-col px-5 pt-12 pb-24">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-semibold tracking-[-0.02em]">Buyers</h2>
                <span className="frosted-btn rounded-full px-3.5 py-2 text-xs">+ Zone</span>
              </div>

              <div className="obsidian-ring mt-4 grid grid-cols-2 rounded-full bg-[#141417] p-1">
                <button
                  type="button"
                  onClick={() => setBuyerTab('pending')}
                  className={`min-h-[36px] rounded-full text-xs font-semibold ${
                    buyerTab === 'pending' ? 'bg-white text-[#09090B]' : 'text-zinc-300'
                  }`}
                >
                  Pending (2)
                </button>
                <button
                  type="button"
                  onClick={() => setBuyerTab('approved')}
                  className={`min-h-[36px] rounded-full text-xs font-semibold ${
                    buyerTab === 'approved' ? 'bg-white text-[#09090B]' : 'text-zinc-300'
                  }`}
                >
                  Approved (18)
                </button>
              </div>

              <div className="mt-5 space-y-3">
                {[
                  { name: 'Rahul Sen', shop: 'Metro Book House', zone: 'College St' },
                  { name: 'Priya Das', shop: 'Apex Books', zone: 'Central' },
                ].map((b) => (
                  <div key={b.name} className="obsidian-ring rounded-2xl bg-[#141417] p-4">
                    <p className="text-sm font-semibold text-white">{b.name}</p>
                    <p className="text-xs text-zinc-300">{b.shop}</p>
                    <p className="tabular-mono mt-1 text-[11px] text-zinc-400">Zone: {b.zone} ▼</p>
                    <div className="mt-3.5 grid grid-cols-2 gap-2">
                      <button type="button" className="flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-[#EF4444]/35 bg-[#EF4444]/10 text-xs font-medium text-[#EF4444]">
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" /> Block
                      </button>
                      <button type="button" className="flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-[#22C55E]/40 bg-[#22C55E]/15 text-xs font-semibold text-[#22C55E]">
                        <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> Approve
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-3">
                <div className="flex items-center gap-1 rounded-full bg-[#09090B] p-1.5 shadow-xl ring-1 ring-white/15">
                  <button
                    type="button"
                    onClick={() => go('03', 'transition-dissolve')}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-xs font-medium text-zinc-300"
                  >
                    <ReceiptText className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Feed
                  </button>
                  <button type="button" className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-[#09090B]">
                    <Users className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Buyers
                  </button>
                  <button type="button" className="flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-xs font-medium text-zinc-300">
                    <User className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Me
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="New dispatch"
                  onClick={() => go('04', 'transition-sheet-up')}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-[#09090B] text-white shadow-xl ring-1 ring-white/15"
                >
                  <Plus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* 06A · Buyer Feed */}
          {screen === '06A' && (
            <div className="relative flex h-full flex-col bg-white text-[#111111]">
              <div className="px-2 pt-2">
                <header className="obsidian-canvas obsidian-ring rounded-[40px] px-5 pt-10 pb-6 text-white shadow-[0_18px_45px_rgba(0,0,0,0.22)]">
                  <p className="tabular-mono text-[10px] font-medium uppercase tracking-widest text-[#22C55E]">
                    Zone: College St
                  </p>
                  <h2 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em]">Metro Book House</h2>
                  <div className="relative mt-4">
                    <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
                    <input
                      type="text"
                      readOnly
                      placeholder="Search order #, amount..."
                      className="obsidian-ring w-full rounded-full bg-white/[0.06] py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-400"
                    />
                  </div>
                </header>
              </div>

              <div className="mx-auto mt-3.5 h-1 w-10 rounded-full bg-[#111111]/60" />

              <main className="flex-1 px-5 pt-4">
                <h3 className="mb-3 text-base font-semibold tracking-[-0.02em]">Your Receipts</h3>
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => go('06B', 'transition-sheet-up')}
                    className="flex w-full items-center justify-between rounded-3xl bg-[#09090B] px-4 py-4 text-left text-white"
                  >
                    <div>
                      <p className="tabular-mono text-sm font-semibold">● #ORD-1043</p>
                      <p className="mt-0.5 text-xs text-zinc-300">₹3,450 · Just now</p>
                    </div>
                    <span className="tabular-mono text-[10px] font-semibold text-[#22C55E]">NEW</span>
                  </button>
                  {[
                    { id: '#ORD-1039', sub: '₹2,100 · Yesterday' },
                    { id: '#ORD-1034', sub: '₹4,890 · Dec 20' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => go('06B', 'transition-sheet-up')}
                      className="flex w-full items-center justify-between rounded-3xl bg-[#F4F4F5] px-4 py-3.5 text-left"
                    >
                      <div>
                        <p className="tabular-mono text-sm font-semibold text-[#111111]">{r.id}</p>
                        <p className="mt-0.5 text-xs text-zinc-600">{r.sub}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-zinc-500" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </main>

              <div className="absolute inset-x-0 bottom-5 flex justify-center">
                <div className="flex items-center gap-1 rounded-full bg-[#09090B] p-1.5 shadow-xl ring-1 ring-white/15">
                  <button type="button" className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-[#09090B]">
                    <ReceiptText className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Receipts
                  </button>
                  <button type="button" className="flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-medium text-zinc-300">
                    <User className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Me
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 06B · Receipt Focus View */}
          {screen === '06B' && (
            <div className="obsidian-canvas flex h-full flex-col justify-between">
              <div className="flex items-center justify-between px-5 pt-11 pb-3">
                <button
                  type="button"
                  onClick={() => go('06A', 'transition-push-right')}
                  aria-label="Back to receipts"
                  className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </button>
                <span className="tabular-mono text-xs text-zinc-300">#ORD-1043</span>
                <button
                  type="button"
                  aria-label="Zoom receipt"
                  onClick={() => setZoomed((z) => !z)}
                  className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full"
                >
                  <ZoomIn className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 px-5 pb-4">
                <div
                  onClick={() => setZoomed((z) => !z)}
                  className="obsidian-ring flex h-full cursor-pointer items-center justify-center overflow-hidden rounded-3xl bg-[#141417]"
                >
                  <img
                    src="/billio-splash-2732.png"
                    alt="Receipt preview"
                    className={`h-full w-full object-cover transition-transform duration-200 ${zoomed ? 'scale-150' : 'scale-100'}`}
                  />
                </div>
              </div>

              <div className="rounded-t-[32px] bg-white px-6 pb-8 pt-6 text-[#111111]">
                <p className="tabular-mono text-xs text-zinc-600">#ORD-1043 · 6:20 PM</p>
                <p className="tabular-mono mt-1 text-2xl font-semibold">₹ 3,450</p>
                <p className="mt-2 rounded-2xl bg-[#F4F4F5] p-3 text-xs text-zinc-700">
                  12x Physics Vol 2, 5x Chemistry Lab Manuals
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button type="button" className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-[#09090B] text-xs font-semibold text-white">
                    <Download className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Save
                  </button>
                  <button type="button" className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-[#22C55E]/15 text-xs font-semibold text-[#15803D]">
                    <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" /> Seen
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
