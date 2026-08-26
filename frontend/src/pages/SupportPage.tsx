import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import api from "../api/client";
import {
  Activity,
  BookOpen,
  ChevronDown,
  Loader2,
  Mail,
  MessageSquare,
  Search,
  Send,
  CheckCircle2,
  X,
  Menu,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const CATEGORIES = [
  "Payments",
  "Payouts & settlements",
  "Webhooks & API",
  "Business verification",
  "Account access",
  "Billing",
  "Something else",
] as const;

const FAQS: { category: (typeof CATEGORIES)[number]; q: string; a: string }[] =
  [
    {
      category: "Payments",
      q: 'Why is a payment stuck in "processing"?',
      a: "Most payments settle within a few minutes. If one sits in processing longer than 30 minutes, the issuing bank is usually still confirming the charge — check the payment's timeline for the latest status before contacting us.",
    },
    {
      category: "Payments",
      q: "Can I accept payments in a currency I haven't enabled?",
      a: "Not yet. Enable additional currencies from Settings → Business verification once your account is approved for cross-border settlement.",
    },
    {
      category: "Payouts & settlements",
      q: "How long do payouts take to reach my bank account?",
      a: "Local payouts typically land within 1 business day. Cross-border payouts can take 2–4 business days depending on the receiving bank.",
    },
    {
      category: "Payouts & settlements",
      q: "Why was my payout delayed?",
      a: "Payouts are held if there's a pending dispute, a mismatch during our routine verification checks, or if your payout schedule is set to manual. Check the payout's status page for the specific reason.",
    },
    {
      category: "Webhooks & API",
      q: "My webhook endpoint isn't receiving events",
      a: "Confirm your endpoint returns a 2xx response within 10 seconds and that it's verified in Webhook Management. Failed deliveries are retried with backoff for 24 hours, then marked as failed.",
    },
    {
      category: "Webhooks & API",
      q: "How do I verify a webhook signature?",
      a: "Every event is signed with your endpoint's signing secret. Compare the X-Ebinum-Signature header against an HMAC-SHA256 hash of the raw request body — the full example is in the API reference.",
    },
    {
      category: "Business verification",
      q: "What documents do I need for KYC?",
      a: "A government-issued ID for your account owner, proof of business registration, and a recent proof of address. You can track review status from Settings → Business verification.",
    },
    {
      category: "Billing",
      q: "Where can I see my transaction fees?",
      a: "Every transaction's fee breakdown is on its detail page, and a monthly summary is available under Billing once it's live for your account.",
    },
  ];

type Stage = "idle" | "submitting" | "sent";

function SupportPage() {
  const { merchant } = useAuth();
  const isAuthenticated = !!merchant;

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    category: CATEGORIES[0] as string,
    subject: "",
    message: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [stage, setStage] = useState<Stage>("idle");

  const filteredFaqs = useMemo(() => {
    return FAQS.filter((f) => {
      const matchesCategory = activeCategory
        ? f.category === activeCategory
        : true;
      const matchesSearch = search.trim()
        ? (f.q + f.a).toLowerCase().includes(search.trim().toLowerCase())
        : true;
      return matchesCategory && matchesSearch;
    });
  }, [search, activeCategory]);

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleSubmit = async () => {
    const next: Record<string, string> = {};
    if (!isAuthenticated) {
      if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
        next.email = "Enter a valid email so we can reply";
    }
    if (!form.subject.trim())
      next.subject = "Give your request a short subject";
    if (!form.message.trim() || form.message.trim().length < 20)
      next.message = "Add a few more details (at least 20 characters)";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setStage("submitting");
    try {
      if (isAuthenticated) {
        await api.submitSupportTicket({
          category: form.category,
          subject: form.subject.trim(),
          message: form.message.trim(),
        });
      } else {
        await api.submitPublicSupportTicket({
          name: form.name.trim() || undefined,
          email: form.email.trim(),
          category: form.category,
          subject: form.subject.trim(),
          message: form.message.trim(),
        });
      }
      setStage("sent");
    } catch (err: any) {
      toast.error(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          "Couldn't send your message. Try again.",
      );
      setStage("idle");
    }
  };

  const resetForm = () => {
    setForm({
      name: "",
      email: "",
      category: CATEGORIES[0],
      subject: "",
      message: "",
    });
    setStage("idle");
  };

  return (
    <div className="w-full px-8">
      <header className="sticky top-0 z-40 h-16 border-b border-slate-200 bg-white/90 backdrop-blur-xl">
        <div className="h-full px-4 md:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 -ml-2"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label="Toggle navigation"
            >
              {mobileNavOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
            <a href="/" className="flex items-center gap-2">
              <img src="/ebinum-logo.svg" alt="EBINUM" className="h-6" />
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-700">Support</span>
            </a>
          </div>
        </div>
      </header>
      <div className="flex flex-wrap items-start justify-between gap-4 mt-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Support
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Find an answer below, or send us a message and we'll get back to
            you.
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[12.5px] font-medium text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
          </span>
          All systems operational
        </div>
      </div>

      {/* Quick channels */}
      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        <a
          href="mailto:support@ebinum.com"
          className="group flex items-start gap-3.5 rounded-2xl border border-border bg-card p-5 transition hover:border-secondary/40 hover:shadow-sm"
        >
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Mail className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-foreground">Email us</p>
            <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
              support@ebinum.com
            </p>
          </div>
        </a>

        <a
          href="#"
          className="group flex items-start gap-3.5 rounded-2xl border border-border bg-card p-5 transition hover:border-secondary/40 hover:shadow-sm"
        >
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <BookOpen className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-foreground">Documentation</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              API reference and guides
            </p>
          </div>
        </a>

        <a
          href="#"
          className="group flex items-start gap-3.5 rounded-2xl border border-border bg-card p-5 transition hover:border-secondary/40 hover:shadow-sm"
        >
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Activity className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-foreground">System status</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Uptime and incident history
            </p>
          </div>
        </a>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
            Frequently asked questions
          </h2>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search for an answer…"
              className="w-full rounded-lg border border-input bg-surface py-2.5 pl-10 pr-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="mt-3.5 flex flex-wrap gap-2">
            <button
              onClick={() => setActiveCategory(null)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                activeCategory === null
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              All topics
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() =>
                  setActiveCategory(c === activeCategory ? null : c)
                }
                className={`cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                  activeCategory === c
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="mt-5 divide-y divide-border rounded-2xl border border-border bg-card">
            {filteredFaqs.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">
                No results for "{search}". Try a different search, or send us a
                message.
              </div>
            )}
            {filteredFaqs.map((faq, i) => {
              const isOpen = openIndex === i;
              return (
                <div key={faq.q}>
                  <button
                    onClick={() => setOpenIndex(isOpen ? null : i)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left"
                    aria-expanded={isOpen}
                  >
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">
                        {faq.category}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {faq.q}
                      </p>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4">
                      <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                        {faq.a}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="h-fit rounded-2xl border border-border bg-card p-6">
          {stage === "sent" ? (
            <div className="py-4 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-success/15 text-success">
                <CheckCircle2 className="h-5.5 w-5.5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold tracking-tight text-foreground">
                Message sent
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
                We usually reply within one business day.{" "}
                {isAuthenticated
                  ? "You'll hear from us at your account email."
                  : "You'll hear from us at the email you provided."}
              </p>
              <button
                onClick={resetForm}
                className="mt-5 cursor-pointer text-[13px] font-medium text-secondary hover:text-primary"
              >
                Send another message
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <MessageSquare className="h-4.5 w-4.5 text-secondary" />
                <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                  Contact support
                </h2>
              </div>
              <p className="mt-1.5 text-[13px] text-muted-foreground">
                {isAuthenticated
                  ? "Can't find what you need? Tell us what's going on."
                  : "Having trouble accessing your account, or have a question before signing up? Tell us what's going on."}
              </p>

              <div className="mt-5 space-y-4">
                {!isAuthenticated && (
                  <>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-foreground">
                        Name (optional)
                      </label>
                      <input
                        type="text"
                        value={form.name}
                        onChange={(e) => handleChange("name", e.target.value)}
                        disabled={stage === "submitting"}
                        placeholder="Your name"
                        className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-foreground">
                        Email
                      </label>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => handleChange("email", e.target.value)}
                        disabled={stage === "submitting"}
                        placeholder="you@example.com"
                        aria-invalid={!!errors.email}
                        className={`w-full rounded-lg border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 ${
                          errors.email
                            ? "border-destructive focus:ring-destructive"
                            : "border-input"
                        }`}
                      />
                      {errors.email && (
                        <p className="mt-1.5 text-[12.5px] text-destructive">
                          {errors.email}
                        </p>
                      )}
                    </div>
                  </>
                )}

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-foreground">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => handleChange("category", e.target.value)}
                    disabled={stage === "submitting"}
                    className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-foreground">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={form.subject}
                    onChange={(e) => handleChange("subject", e.target.value)}
                    disabled={stage === "submitting"}
                    placeholder="A payment isn't showing up"
                    aria-invalid={!!errors.subject}
                    className={`w-full rounded-lg border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 ${
                      errors.subject
                        ? "border-destructive focus:ring-destructive"
                        : "border-input"
                    }`}
                  />
                  {errors.subject && (
                    <p className="mt-1.5 text-[12.5px] text-destructive">
                      {errors.subject}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-foreground">
                    Message
                  </label>
                  <textarea
                    value={form.message}
                    onChange={(e) => handleChange("message", e.target.value)}
                    disabled={stage === "submitting"}
                    rows={5}
                    placeholder="Include a transaction ID or timestamp if you have one — it helps us find the issue faster."
                    aria-invalid={!!errors.message}
                    className={`w-full resize-none rounded-lg border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 ${
                      errors.message
                        ? "border-destructive focus:ring-destructive"
                        : "border-input"
                    }`}
                  />
                  {errors.message && (
                    <p className="mt-1.5 text-[12.5px] text-destructive">
                      {errors.message}
                    </p>
                  )}
                </div>

                <button
                  onClick={handleSubmit}
                  disabled={stage === "submitting"}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary py-3 text-[15px] font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/92 active:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {stage === "submitting" ? (
                    <>
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      Sending…
                    </>
                  ) : (
                    <>
                      Send message
                      <Send className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default SupportPage;
