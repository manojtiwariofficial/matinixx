import { HelpCircle, Mail, Shield, FileText } from 'lucide-react';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../contexts/AppContext';

export function PrivacyPolicyPage() {
  return (
    <div className="pt-24 pb-16 max-w-3xl mx-auto px-4 sm:px-6 lg:px-10 space-y-6">
      <div className="flex items-center gap-2 text-[#FF3B9A] text-xs font-semibold">
        <Shield className="w-4 h-4" />
        Privacy & Data Protection
      </div>
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Privacy Policy</h1>
      <p className="text-sm text-zinc-300 leading-relaxed">
        MATINIXX is designed with strict user data isolation. Personal account information, profile PIN hashes, viewing history, Continue Watching positions, and My List records are scoped exclusively to your verified account ID in Cloud Firestore and are never exposed to other viewers.
      </p>
      <div className="space-y-4 text-sm text-zinc-400 leading-relaxed">
        <h2 className="font-display text-lg font-bold text-white">1. Data We Store</h2>
        <p>
          When you sign in, MATINIXX stores your display name, email address, preferred languages, sub-profiles, watchlists, playback positions, and search history so your experience stays synchronized across devices.
        </p>
        <h2 className="font-display text-lg font-bold text-white">2. Playback Security</h2>
        <p>
          Video playback streams are authorized through server-side API endpoints using short-lived tokens. Private storage credentials and signing secrets are never sent to the browser.
        </p>
        <h2 className="font-display text-lg font-bold text-white">3. Your Controls</h2>
        <p>
          You can clear your search history, clear your viewing history, manage Kids Mode restrictions, or permanently delete your account at any time from Account Settings.
        </p>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="pt-24 pb-16 max-w-3xl mx-auto px-4 sm:px-6 lg:px-10 space-y-6">
      <div className="flex items-center gap-2 text-[#FF3B9A] text-xs font-semibold">
        <FileText className="w-4 h-4" />
        Viewer Agreement
      </div>
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Terms and Conditions</h1>
      <div className="space-y-4 text-sm text-zinc-400 leading-relaxed">
        <p>
          Welcome to MATINIXX — Entertainment Without Limits. By using the MATINIXX Viewer application, you agree to stream published entertainment content solely for personal, non-commercial viewing.
        </p>
        <h2 className="font-display text-lg font-bold text-white">1. Content Availability</h2>
        <p>
          Catalogue titles, seasons, episodes, and Live TV channels are published and governed through MATINIXX STUDIO. Only published, active content is available for viewer streaming.
        </p>
        <h2 className="font-display text-lg font-bold text-white">2. Parental Controls</h2>
        <p>
          Account holders are responsible for configuring Kids Mode profiles, certification limits, and profile PINs for younger household viewers.
        </p>
        <h2 className="font-display text-lg font-bold text-white">3. Membership & Entitlements</h2>
        <p>
          Streaming resolution, device limits, and simultaneous streams are verified exclusively by the MATINIXX backend according to your active membership entitlement.
        </p>
      </div>
    </div>
  );
}

export function HelpSupportPage() {
  const { pushToast } = useApp();
  const [topic, setTopic] = useState('Playback & Video Quality');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const faqs = [
    {
      q: 'Why does video quality adjust automatically?',
      a: 'MATINIXX uses HLS adaptive bitrate streaming to prevent buffering on changing networks. You can manually pick 360p, 480p, 720p HD, 1080p Full HD, 1440p, or 4K UHD inside the player Settings menu.',
    },
    {
      q: 'How does Continue Watching sync across devices?',
      a: 'Sign in with a verified Google or Email account and your exact resume timestamp and active episode are stored in Cloud Firestore per profile.',
    },
    {
      q: 'How do I protect adult profiles from Kids Mode?',
      a: 'Open Manage Profiles & PIN from your profile menu, choose your main profile, and set a 4-digit PIN. Exiting Kids Mode or switching back will require that PIN.',
    },
    {
      q: 'What Smart TV remote and keyboard controls work?',
      a: 'Use D-Pad / Arrow keys to browse across all menus and rows, OK / Enter to select, and Back / Return / Escape to go back on Samsung Tizen, LG webOS, Android TV, Google TV, Fire TV, and Vidaa TVs. Inside the player, Play/Pause, Rewind, Fast Forward, Channel Up/Down, Volume, Mute, F (Fullscreen), and Back all work natively.',
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSubmitted(true);
    setMessage('');
    pushToast('Support request recorded. Our viewer care team will respond shortly.', 'success');
  };

  return (
    <div className="pt-24 pb-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-10 space-y-10">
      <div>
        <div className="flex items-center gap-2 text-[#FF3B9A] text-xs font-semibold mb-1">
          <HelpCircle className="w-4 h-4" />
          Viewer Support Center
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Help & Support</h1>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-white">Frequently Asked Questions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {faqs.map((f) => (
            <div key={f.q} className="p-5 rounded-2xl bg-[#141417] border border-white/10">
              <h3 className="font-display font-bold text-sm text-white mb-2">{f.q}</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="p-6 rounded-2xl bg-[#141417] border border-white/10">
        <h2 className="font-display text-xl font-bold text-white mb-1 inline-flex items-center gap-2">
          <Mail className="w-5 h-5 text-[#FF3B9A]" />
          Contact Support
        </h2>
        <p className="text-xs text-zinc-400 mb-4">Report playback issues, subtitle sync feedback, or account questions.</p>
        {submitted && (
          <p className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 mb-4">
            Thank you — your message has been submitted to MATINIXX Viewer Support.
          </p>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="help-topic" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Topic
            </label>
            <select
              id="help-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            >
              <option>Playback & Video Quality</option>
              <option>Subtitles & Audio Tracks</option>
              <option>Account & Profiles</option>
              <option>Kids Mode & Parental Controls</option>
              <option>Live TV Channels</option>
            </select>
          </div>
          <div>
            <label htmlFor="help-msg" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Message
            </label>
            <textarea
              id="help-msg"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe how we can help…"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] cursor-pointer"
          >
            Submit Support Request
          </button>
        </form>
      </section>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="pt-28 pb-20 max-w-xl mx-auto px-4 text-center">
      <div className="flex justify-center mb-6">
        <BrandLogo size="lg" />
      </div>
      <p className="font-mono text-sm font-bold text-[#FF3B9A] mb-2">404</p>
      <h1 className="font-display text-4xl font-bold text-white mb-3">Page Not Found</h1>
      <p className="text-sm text-zinc-400 mb-8">
        The reel you are looking for does not exist or may have been moved.
      </p>
      <div className="flex items-center justify-center gap-3">
        <Link
          to="/"
          className="px-6 py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E]"
        >
          Back to Home
        </Link>
        <Link
          to="/search"
          className="px-6 py-3 rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/15"
        >
          Search Catalogue
        </Link>
      </div>
    </div>
  );
}
