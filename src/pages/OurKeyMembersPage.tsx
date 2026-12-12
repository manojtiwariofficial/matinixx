import { ArrowUpRight, Building2, Mail, MapPin, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ceoPortrait from '../assets/images/leader_ceo_portrait_1796996561739.jpg';
import cfoPortrait from '../assets/images/leader_cfo_portrait_1796996564413.jpg';
import contentPortrait from '../assets/images/leader_content_portrait_1796996565318.jpg';
import ctoPortrait from '../assets/images/leader_cto_portrait_1796996563393.jpg';
import founderPortrait from '../assets/images/leader_founder_portrait_1796996566525.jpg';
import partnershipsPortrait from '../assets/images/leader_partnerships_portrait_1796996567344.jpg';
import { BrandLogo } from '../components/BrandLogo';

type LeadershipDepartment =
  | 'All'
  | 'Executive Board'
  | 'Content & Originals'
  | 'Engineering & Smart TV'
  | 'Finance & Ad-Tech';

interface KeyMember {
  id: string;
  name: string;
  role: string;
  department: Exclude<LeadershipDepartment, 'All'>;
  location: string;
  tenureLabel: string;
  portraitUrl: string;
  initials: string;
  summary: string;
  bio: string;
  mandate: string[];
  deskEmail: string;
}

const DEPARTMENTS: ReadonlyArray<LeadershipDepartment> = [
  'All',
  'Executive Board',
  'Content & Originals',
  'Engineering & Smart TV',
  'Finance & Ad-Tech',
];

const KEY_MEMBERS: ReadonlyArray<KeyMember> = [
  {
    id: 'member_founder',
    name: 'Rajeshwar Kulkarni',
    role: 'Founder & Managing Director',
    department: 'Executive Board',
    location: 'Andheri West, Mumbai',
    tenureLabel: '18+ Years in Indian Cinema & Broadcast',
    portraitUrl: founderPortrait,
    initials: 'RK',
    summary:
      'Architect of MATINIXX’s zero-subscription OTT model and long-term studio distribution strategy across Hindi and regional cinema.',
    bio: 'Rajeshwar founded MATINIXX Entertainment Private Limited in Andheri West, Mumbai with a clear conviction: premium Indian cinema and original series should reach every household free of subscription barriers while rewarding genuine viewer engagement transparently from collected advertising revenue.',
    mandate: [
      'Board governance and long-term platform strategy for MATINIXX Entertainment Private Limited',
      'Direct theatrical, regional cinema, and studio licensing alliances across 12+ Indian languages',
      'Oversight of ethical Watch & Earn revenue allocation policy and viewer trust commitments',
    ],
    deskEmail: 'md.office@matinixx.in',
  },
  {
    id: 'member_ceo',
    name: 'Ananya Deshmukh',
    role: 'Chief Executive Officer',
    department: 'Executive Board',
    location: 'Andheri West, Mumbai',
    tenureLabel: '15+ Years in Digital Media & OTT Growth',
    portraitUrl: ceoPortrait,
    initials: 'AD',
    summary:
      'Leads nationwide platform operations, regional audience growth, and advertiser ecosystem expansion across Smart TV, web, and mobile.',
    bio: 'Ananya directs day-to-day execution across content programming, viewer retention, and brand monetization. Previously leading OTT distribution partnerships across South Asia, she oversees MATINIXX’s multi-language catalogue growth and living-room Smart TV adoption.',
    mandate: [
      'End-to-end OTT business operations, market expansion, and multi-device audience growth',
      'Cross-functional alignment between Originals commissioning, ad sales, and viewer support',
      'Strategic telecom, Smart TV OEM, and broadband distribution partnerships',
    ],
    deskEmail: 'ceo.office@matinixx.in',
  },
  {
    id: 'member_cto',
    name: 'Vikramaditya Mehta',
    role: 'Chief Technology Officer',
    department: 'Engineering & Smart TV',
    location: 'Mumbai & Bengaluru',
    tenureLabel: '16+ Years in Streaming Systems & Connected TV',
    portraitUrl: ctoPortrait,
    initials: 'VM',
    summary:
      'Directs adaptive 4K HLS video delivery, low-latency CDN infrastructure, and universal remote navigation across Smart TV platforms.',
    bio: 'Vikramaditya leads MATINIXX’s streaming architecture, playback security, and 10-foot living-room engineering teams. His group built the adaptive HLS pipeline, server-verified playback tracking, and seamless D-pad remote support spanning Samsung Tizen, LG webOS, Android TV, Fire TV, and Vidaa.',
    mandate: [
      'Adaptive 4K UHD / HD video streaming infrastructure, CDN reliability, and playback authorization',
      'Universal Smart TV remote control experience and 60fps performance on budget hardware',
      'Zero-trust account isolation, profile PIN security, and server-side anti-fraud telemetry',
    ],
    deskEmail: 'engineering@matinixx.in',
  },
  {
    id: 'member_cfo',
    name: 'Meera Subramanian',
    role: 'Chief Financial Officer',
    department: 'Finance & Ad-Tech',
    location: 'Andheri West, Mumbai',
    tenureLabel: '17+ Years in Media Finance & Fintech Governance',
    portraitUrl: cfoPortrait,
    initials: 'MS',
    summary:
      'Governs reconciled advertising revenue, the locked 25% viewer reward pool, company profit targets, and audited payout compliance.',
    bio: 'A Chartered Accountant with deep fintech and broadcast finance experience, Meera engineered MATINIXX’s centralized financial ledger. She enforces strict separation between estimated ad impressions and collected net revenue so every viewer cash payout is 100% funded and auditable.',
    mandate: [
      'Locked 100% revenue allocation governance (25% Viewer Pool, 30% Operations, 15% Content, 10% Tech, 15% Profit, 5% Reserve)',
      'Monthly dynamic reward rate locking, ₹100 daily cap enforcement, and withdrawal reconciliation',
      'Statutory tax compliance, advertiser invoicing, and immutable financial audit controls',
    ],
    deskEmail: 'finance@matinixx.in',
  },
  {
    id: 'member_content',
    name: 'Kabir Malhotra',
    role: 'Head of Originals & Content Acquisition',
    department: 'Content & Originals',
    location: 'Andheri West, Mumbai',
    tenureLabel: '14+ Years in Film Production & Commissioning',
    portraitUrl: contentPortrait,
    initials: 'KM',
    summary:
      'Curates MATINIXX Originals, web series slates, music videos, and multi-language regional premieres from Mumbai’s creative hub.',
    bio: 'Working directly with filmmakers, showrunners, and independent production houses in Andheri West and regional hubs, Kabir shapes MATINIXX’s editorial voice—balancing crime thrillers, family dramas, documentaries, kids-safe animation, and live studio music.',
    mandate: [
      'Original series greenlighting, script development, and post-production quality standards',
      'Catalogue licensing across Hindi, Marathi, Tamil, Telugu, Malayalam, Bengali, and Punjabi cinema',
      'Certification review, multi-language dubbing, and subtitle accessibility supervision',
    ],
    deskEmail: 'originals@matinixx.in',
  },
  {
    id: 'member_partnerships',
    name: 'Neha Chatterjee',
    role: 'VP, Ad Revenue & Strategic Partnerships',
    department: 'Finance & Ad-Tech',
    location: 'Andheri West, Mumbai',
    tenureLabel: '13+ Years in Branded Content & Ad-Tech Sales',
    portraitUrl: partnershipsPortrait,
    initials: 'NC',
    summary:
      'Spearheads direct brand sponsorships, pre-roll & mid-roll video campaigns, and long-term agency partner alliances.',
    bio: 'Neha partners with national advertisers, D2C brands, and media buying agencies to deliver high-attention cinema ad placements with transparent impression verification. Her team ensures non-incentivized, brand-safe ad delivery across all MATINIXX screens.',
    mandate: [
      'Direct sponsor onboarding, homepage spotlight campaigns, and programmatic video inventory',
      'Strategic agency and ad-network partner account management and campaign reporting',
      'Brand-safety standards, 10-minute default ad-interval pacing, and advertiser ROI transparency',
    ],
    deskEmail: 'partnerships@matinixx.in',
  },
];

function MemberPortrait({ member }: { member: KeyMember }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#16171D] via-[#0D0D0F] to-[#1D0812] flex flex-col items-center justify-center p-6 text-center">
        <span className="font-display text-4xl font-bold text-[#FF3B9A] tracking-tight">
          {member.initials}
        </span>
        <span className="text-xs text-[#B8BEC6] mt-2">{member.name}</span>
      </div>
    );
  }

  return (
    <img
      src={member.portraitUrl}
      alt={`${member.name} — ${member.role}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.03]"
    />
  );
}

export function OurKeyMembersPage() {
  const [activeDepartment, setActiveDepartment] = useState<LeadershipDepartment>('All');
  const [selectedMember, setSelectedMember] = useState<KeyMember | null>(null);
  const closeModalBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedCardRef = useRef<HTMLElement | null>(null);

  const visibleMembers = useMemo(() => {
    if (activeDepartment === 'All') return KEY_MEMBERS;
    return KEY_MEMBERS.filter((m) => m.department === activeDepartment);
  }, [activeDepartment]);

  useEffect(() => {
    if (!selectedMember) return;
    const handleTvBack = (e: Event) => {
      e.preventDefault();
      setSelectedMember(null);
      window.requestAnimationFrame(() => lastFocusedCardRef.current?.focus());
    };
    window.addEventListener('matinixx:tv-back', handleTvBack);
    const focusTimer = window.setTimeout(() => {
      closeModalBtnRef.current?.focus();
    }, 40);
    return () => {
      window.removeEventListener('matinixx:tv-back', handleTvBack);
      window.clearTimeout(focusTimer);
    };
  }, [selectedMember]);

  const handleOpenMember = (member: KeyMember, triggerEl: HTMLElement | null) => {
    lastFocusedCardRef.current = triggerEl;
    setSelectedMember(member);
  };

  const handleCloseMember = () => {
    setSelectedMember(null);
    window.requestAnimationFrame(() => lastFocusedCardRef.current?.focus());
  };

  return (
    <div className="pt-24 pb-20 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      {/* Editorial Leadership Header */}
      <section className="pb-10 border-b border-[#B8BEC6]/12">
        <p className="text-xs sm:text-sm font-semibold text-[#FF3B9A] mb-3">
          MATINIXX Entertainment Private Limited · Leadership & Governance
        </p>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#ECEEF0] tracking-tight leading-[1.08]">
              Our Key Members
            </h1>
            <p className="text-sm sm:text-base text-[#B8BEC6] leading-relaxed mt-4 max-w-2xl">
              Meet the founders, studio heads, financial stewards, and streaming engineers guiding MATINIXX from our headquarters in Andheri West, Mumbai — building a 100% free, advertiser-supported OTT platform with transparent viewer rewards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#B8BEC6] tabular-nums shrink-0">
            <div>
              <span className="font-display text-2xl font-bold text-[#ECEEF0] block">06</span>
              <span>Core Executive Leaders</span>
            </div>
            <div className="h-8 w-px bg-[#B8BEC6]/15 hidden sm:block" aria-hidden="true" />
            <div>
              <span className="font-display text-2xl font-bold text-[#ECEEF0] block">12+</span>
              <span>Indian & Global Languages</span>
            </div>
            <div className="h-8 w-px bg-[#B8BEC6]/15 hidden sm:block" aria-hidden="true" />
            <div>
              <span className="font-display text-2xl font-bold text-[#FF3B9A] block">Mumbai</span>
              <span>Andheri West - 40058</span>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Department Filter Bar (100% TV Remote Controllable) */}
      <section className="py-6 flex flex-wrap items-center justify-between gap-4" aria-label="Filter Key Members by Department">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Leadership departments">
          {DEPARTMENTS.map((dept, idx) => {
            const active = activeDepartment === dept;
            return (
              <button
                key={dept}
                type="button"
                role="tab"
                aria-selected={active}
                data-tv-initial={idx === 0 ? 'true' : undefined}
                data-tv-focusable="true"
                onClick={() => setActiveDepartment(dept)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#D8006C] text-[#ECEEF0]'
                    : 'bg-[#0D0D0F] border border-[#B8BEC6]/15 text-[#B8BEC6] hover:border-[#D8006C]/75 hover:text-[#ECEEF0]'
                }`}
              >
                {dept}
              </button>
            );
          })}
        </div>
        <p className="text-xs sm:text-sm text-[#B8BEC6]/80 tabular-nums">
          Showing {visibleMembers.length} {visibleMembers.length === 1 ? 'member' : 'members'}
        </p>
      </section>

      {/* Leadership Portrait Grid */}
      <section aria-label="Executive Leadership Directory" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
        {visibleMembers.map((member) => (
          <article
            key={member.id}
            data-testid={`key-member-card-${member.id}`}
            className="group rounded-2xl bg-[#0D0D0F] border border-[#B8BEC6]/12 hover:border-[#D8006C]/70 transition-colors overflow-hidden flex flex-col"
          >
            <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#050507]">
              <MemberPortrait member={member} />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/55 to-transparent pointer-events-none"
              />
            </div>

            <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#FF3B9A] mb-1">
                  {member.department}
                  <span className="text-[#B8BEC6]/45 mx-1.5" aria-hidden="true">·</span>
                  <span className="text-[#B8BEC6]">{member.location}</span>
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#ECEEF0] tracking-tight">
                  {member.name}
                </h2>
                <p className="text-sm font-semibold text-[#B8BEC6] mt-0.5">{member.role}</p>
                <p className="text-xs sm:text-sm text-[#B8BEC6]/80 leading-relaxed mt-3">
                  {member.summary}
                </p>
              </div>

              <div className="pt-4 border-t border-[#B8BEC6]/10 flex items-center justify-between gap-3">
                <span className="text-xs text-[#B8BEC6]/70 truncate">{member.tenureLabel}</span>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={(e) => handleOpenMember(member, e.currentTarget)}
                  aria-label={`View full profile of ${member.name}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/[0.06] border border-[#B8BEC6]/20 text-xs font-semibold text-[#ECEEF0] hover:bg-[#D8006C] hover:border-[#D8006C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Profile
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* Registered Corporate Office & Governance Block */}
      <section className="mt-14 rounded-2xl bg-[#0D0D0F] border border-[#B8BEC6]/12 p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <div className="max-w-2xl">
          <div className="flex flex-col items-start mb-4">
            <BrandLogo size="md" asLink={false} className="-ml-[4px]" />
            <p className="text-sm font-medium text-[#ECEEF0]/90 mt-1">
              Entertainment Private Limited, Andheri West Mumbai -40058
            </p>
          </div>
          <p className="text-xs sm:text-sm text-[#B8BEC6]/85 leading-relaxed">
            For content commissioning, studio licensing, strategic advertising alliances, or media inquiries, connect directly with our executive desks at our Andheri West studio headquarters.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#B8BEC6]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#FF3B9A]" />
              Andheri West, Mumbai - 40058, Maharashtra, India
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#FF3B9A]" />
              MATINIXX Entertainment Private Limited
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#FF3B9A]" />
              Free OTT & Watch & Earn Leadership
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/partner"
            data-tv-focusable="true"
            className="px-5 py-2.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-sm font-bold hover:bg-[#F20A7E] transition-colors whitespace-nowrap"
          >
            Strategic Partners
          </Link>
          <Link
            to="/advertiser"
            data-tv-focusable="true"
            className="px-5 py-2.5 rounded-lg bg-white/[0.06] border border-[#B8BEC6]/20 text-[#ECEEF0] text-sm font-semibold hover:border-[#D8006C] transition-colors whitespace-nowrap"
          >
            Advertise on MATINIXX
          </Link>
          <Link
            to="/help"
            data-tv-focusable="true"
            className="px-5 py-2.5 rounded-lg bg-white/[0.06] border border-[#B8BEC6]/20 text-[#B8BEC6] hover:text-[#ECEEF0] hover:border-[#D8006C] text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Contact Support
          </Link>
        </div>
      </section>

      {/* Member Detail Modal (100% TV Remote D-Pad & Back Key Controlled) */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedMember.name} leadership profile`}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseMember();
          }}
        >
          <div className="w-full max-w-3xl rounded-2xl bg-[#0D0D0F] border border-[#D8006C]/70 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-5 max-h-[88vh]">
            <div className="md:col-span-2 relative aspect-[4/3] md:aspect-auto bg-[#050507]">
              <MemberPortrait member={selectedMember} />
            </div>

            <div className="md:col-span-3 p-6 sm:p-7 overflow-y-auto flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <p className="text-xs font-semibold text-[#FF3B9A]">
                      {selectedMember.department}
                      <span className="text-[#B8BEC6]/45 mx-1.5" aria-hidden="true">·</span>
                      <span className="text-[#B8BEC6]">{selectedMember.location}</span>
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#ECEEF0] mt-1">
                      {selectedMember.name}
                    </h2>
                    <p className="text-sm font-semibold text-[#B8BEC6] mt-0.5">{selectedMember.role}</p>
                  </div>

                  <button
                    ref={closeModalBtnRef}
                    type="button"
                    data-tv-focusable="true"
                    onClick={handleCloseMember}
                    aria-label="Close member profile"
                    className="p-2 rounded-lg text-[#B8BEC6] hover:text-[#ECEEF0] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-sm text-[#ECEEF0]/90 leading-relaxed">{selectedMember.bio}</p>

                <div className="mt-5 pt-4 border-t border-[#B8BEC6]/12">
                  <h3 className="font-display text-sm font-bold text-[#ECEEF0] mb-2.5">
                    Key Responsibilities
                  </h3>
                  <ul className="space-y-2 text-xs sm:text-sm text-[#B8BEC6] leading-relaxed">
                    {selectedMember.mandate.map((point) => (
                      <li key={point} className="flex items-start gap-2.5">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#D8006C] shrink-0" aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-[#B8BEC6]/12 flex flex-wrap items-center justify-between gap-3">
                <a
                  href={`mailto:${selectedMember.deskEmail}`}
                  data-tv-focusable="true"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#FF3B9A] hover:underline"
                >
                  <Mail className="w-4 h-4" />
                  {selectedMember.deskEmail}
                </a>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={handleCloseMember}
                  className="px-4 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold hover:bg-[#F20A7E] transition-colors cursor-pointer"
                >
                  Close Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
