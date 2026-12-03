import type { PolicySection } from '../components/Layout';

interface PoliciesPageProps {
  activeSection: PolicySection;
  onSelectSection: (section: PolicySection) => void;
}

export function PoliciesPage({ activeSection, onSelectSection }: PoliciesPageProps) {
  const tabs: { id: PolicySection; label: string }[] = [
    { id: 'refund', label: 'Refund policy' },
    { id: 'privacy', label: 'Privacy policy' },
    { id: 'terms', label: 'Terms of enrollment' },
    { id: 'rules', label: 'Community rules' },
  ];

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 md:py-20">
      <p className="text-xs font-mono text-[#D4FF3A] mb-3">Foundry by IVO · Legal &amp; Conduct</p>
      <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white mb-6 sm:mb-8">
        Policies &amp; Community Standards
      </h1>

      <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[#292B27] border border-[#353734] rounded-xl w-full sm:w-auto mb-8 sm:mb-10">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectSection(tab.id)}
            className={`px-3 sm:px-4 py-2.5 sm:py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer text-center whitespace-normal sm:whitespace-nowrap ${
              activeSection === tab.id
                ? 'bg-[#D4FF3A] text-[#222320] font-semibold'
                : 'text-[#A2A6A0] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-8 md:p-12 space-y-6 text-sm md:text-base text-[#A2A6A0] leading-relaxed">
        {activeSection === 'refund' && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-white">Refund Policy</h2>
            <p className="text-xs font-mono text-[#D4FF3A]">Last updated: December 2026</p>
            <p className="text-white font-medium">
              I want you to join only if the course is right for you.
            </p>
            <ul className="space-y-3 list-disc pl-5">
              <li>
                <strong className="text-white">Before the cohort starts:</strong> full refund if
                you ask at least 7 days before the first live session.
              </li>
              <li>
                <strong className="text-white">After the cohort starts:</strong> you can ask for a
                full refund within 48 hours after Live Session 1. After that, payments are not
                refundable.
              </li>
              <li>
                <strong className="text-white">Emergencies:</strong> if you can&apos;t continue
                after the cohort starts, you can transfer your seat to a later cohort once, if one
                is available.
              </li>
              <li>
                <strong className="text-white">If I cancel or reschedule:</strong> if I cancel the
                cohort or move it to dates you can&apos;t make, you get a full refund or a seat in
                the new cohort, whichever you prefer.
              </li>
              <li>
                <strong className="text-white">Installments:</strong> the same rules apply to your
                deposit. If you&apos;re refunded, the balance is no longer due.
              </li>
              <li>
                <strong className="text-white">Early-bird seats:</strong> if you&apos;re refunded,
                the testimonial and showcase commitment ends too.
              </li>
              <li>
                <strong className="text-white">How to ask:</strong> email{' '}
                <a href="mailto:inioluwa@ivostudio.com.ng" className="underline text-[#D4FF3A]">
                  inioluwa@ivostudio.com.ng
                </a>{' '}
                with your name and the email you paid with. Approved refunds go back to your original
                payment method within 7 working days (subject to Paystack processing timelines).
              </li>
            </ul>
          </section>
        )}

        {activeSection === 'privacy' && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-white">Privacy Policy</h2>
            <p className="text-xs font-mono text-[#D4FF3A]">
              Last updated: December 2026 · Nigeria Data Protection Act 2023
            </p>
            <p>
              <strong className="text-white">Who we are:</strong> Foundry by IVO, run by Inioluwa
              Oladipupo (IVO). Contact:{' '}
              <a href="mailto:inioluwa@ivostudio.com.ng" className="underline text-[#D4FF3A]">
                inioluwa@ivostudio.com.ng
              </a>
              .
            </p>
            <div>
              <h3 className="font-display text-lg font-semibold text-white mb-2">What we collect</h3>
              <ul className="space-y-2 list-disc pl-5">
                <li>
                  <strong className="text-white">Waitlist and enrollment:</strong> your name, email,
                  WhatsApp number, level, school or studio, whether you have a portfolio site, your
                  biggest struggle, and how many projects you have ready.
                </li>
                <li>
                  <strong className="text-white">Payments:</strong> Paystack handles your payment.
                  We receive the payment reference and status, never your full card details.
                </li>
                <li>
                  <strong className="text-white">Cohort activity:</strong> messages in the community
                  group, your deliverables and, if you agree, your live site for the showcase.
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-white mb-2">How we use it</h3>
              <ul className="space-y-2 list-disc pl-5">
                <li>To run the waitlist, the cohort and the community</li>
                <li>
                  To send updates about the course by email and WhatsApp, which you agreed to when
                  you signed up
                </li>
                <li>To confirm payments and manage seats</li>
                <li>To improve the course</li>
              </ul>
            </div>
            <p>
              <strong className="text-white">Who handles it for us:</strong> Tally (forms), Google
              (Sheets and Firebase), Paystack (payments), and WhatsApp or Discord (community). Some
              of these may store data outside Nigeria. We don&apos;t sell your data.
            </p>
            <p>
              <strong className="text-white">Recordings:</strong> live sessions are recorded and
              shared only with the cohort. You can keep your camera off. We only show your work or
              testimonial publicly if you say yes.
            </p>
            <p>
              <strong className="text-white">How long we keep it:</strong> enrollment records are
              kept for 2 years and waitlist data is kept until you ask us to remove it.
            </p>
            <p>
              <strong className="text-white">Your choices:</strong> you can ask to see, correct or
              delete your data, or stop updates, at any time by emailing{' '}
              <a href="mailto:inioluwa@ivostudio.com.ng" className="underline text-[#D4FF3A]">
                inioluwa@ivostudio.com.ng
              </a>
              . Every message will also tell you how to stop.
            </p>
            <p>
              <strong className="text-white">Age:</strong> this course is for people 18 or older.
            </p>
            <p>
              <strong className="text-white">Changes:</strong> if this policy changes, the date
              above will change too.
            </p>
          </section>
        )}

        {activeSection === 'terms' && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-white">Terms of Enrollment</h2>
            <ul className="space-y-3 list-disc pl-5">
              <li>
                <strong className="text-white">Your seat is personal.</strong> Don&apos;t share your
                access, the recordings or the course materials.
              </li>
              <li>
                <strong className="text-white">Your work is yours.</strong> You own your projects
                and your site. You may use the templates, prompts and checklists for your own work,
                but not resell them.
              </li>
              <li>
                <strong className="text-white">No guarantees.</strong> The course gives you skills
                and a finished portfolio. I can&apos;t promise a job, an admission or income.
              </li>
              <li>
                <strong className="text-white">Third-party tools change.</strong> Google AI Studio,
                Firebase, GitHub and hosting providers can change their features, limits and prices.
                I&apos;ll teach what works at the time and tell you about changes I know of.
              </li>
              <li>
                <strong className="text-white">Costs outside the course:</strong> you pay for your
                own domain and anything beyond free tiers.
              </li>
              <li>
                <strong className="text-white">Attendance:</strong> live sessions are recorded, but
                daily deliverables and the showcase work best when you take part live.
              </li>
              <li>
                <strong className="text-white">Certificate:</strong> a certificate of completion is
                issued if you submit your live site by Day 14 and at least 10 of the 14
                deliverables.
              </li>
              <li>
                <strong className="text-white">Showcase and testimonials:</strong> early-bird
                students agree to give a short testimonial and present in the showcase. For everyone
                else, it&apos;s optional.
              </li>
              <li>
                <strong className="text-white">Conduct:</strong> see the community rules. I may
                remove anyone who breaks them, with no refund.
              </li>
            </ul>
          </section>
        )}

        {activeSection === 'rules' && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-white">Community Rules</h2>
            <ul className="space-y-3 list-disc pl-5">
              <li>Be kind and respectful.</li>
              <li>Share real work. Say when something is AI-generated.</li>
              <li>Give useful feedback: say what works and what could be better.</li>
              <li>
                Don&apos;t share other people&apos;s work or messages outside the group without
                their permission.
              </li>
              <li>No spam or self-promotion without asking first.</li>
              <li>Keep it on topic: portfolios, AI, code and the cohort.</li>
              <li>
                Report problems to{' '}
                <a href="mailto:inioluwa@ivostudio.com.ng" className="underline text-[#D4FF3A]">
                  inioluwa@ivostudio.com.ng
                </a>
                .
              </li>
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
