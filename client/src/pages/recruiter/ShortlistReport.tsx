/**
 * Printable shortlist report. Opens in a clean page (no sidebar) and the "Download PDF" button
 * uses the browser's "Save as PDF", so the report keeps real, selectable text.
 */
import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Printer, ArrowLeft } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Feedback';
import { useApi, useDocumentTitle } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { STATUS_LABEL } from '../../lib/utils';
import type { CandidateCardData, MatchEntry } from '../../lib/types';
import { HiremindLogo } from '../../components/brand/HiremindLogo';
import { isNative } from '../../lib/native';

type Entry = MatchEntry & {
  candidate: CandidateCardData;
  mandatory: { met: number; total: number };
  preferred: { met: number; total: number };
  missing: { label: string; priority: string }[];
  evidenceSources: string[];
};

interface Data {
  shortlist: { id: string; name: string; jdId: string; jdTitle: string; totalScreened: number; eligibleCount: number; engine: string; createdAt: string; requirements: { jobTitle?: string; requirements?: { label: string; priority: string }[] } };
  ranked: Entry[];
  nearMisses: Entry[];
}

const STATUS_TEXT: Record<string, string> = { demonstrated: 'Demonstrated', claimed: 'Claimed only', related: 'Related only', met: 'Met', partial: 'Partly met', unmet: 'Missing', review: 'Needs review' };
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

function Report({ id }: { id: string }) {
  const { user } = useAuth();
  const { data, error } = useApi<Data>(`/recruiter/shortlists/${id}`, [id]);
  useDocumentTitle(data ? `${data.shortlist.name} — report` : 'Shortlist report');
  // Print styles: A4, no app chrome.
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `@media print { @page { size: A4; margin: 14mm; } .no-print { display: none !important; } body { background: #fff !important; } .page-break { break-before: page; } .avoid-break { break-inside: avoid; } }`;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  if (error) return <p className="p-10 text-center text-miss-600">{error}</p>;
  if (!data)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  const s = data.shortlist;
  const reqs = s.requirements.requirements || [];
  const mandatory = reqs.filter((r) => r.priority === 'mandatory');
  const preferred = reqs.filter((r) => r.priority === 'preferred');

  return (
    <div className="min-h-screen bg-mist print:bg-white">
      <div className="no-print sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[820px] items-center justify-between gap-3 px-5 py-3">
          <Button variant="secondary" size="sm" icon={<ArrowLeft className="size-4" />} to={`/recruiter/shortlists/${s.id}`}>
            Back to shortlist
          </Button>
          {isNative ? (
            <span className="text-right text-[12px] text-muted">To save as PDF, open this report on the website.</span>
          ) : (
            <Button size="sm" icon={<Printer className="size-4" />} onClick={() => window.print()}>
              Download PDF
            </Button>
          )}
        </div>
      </div>

      <article className="mx-auto my-6 max-w-[820px] bg-white px-10 py-9 text-[13px] leading-relaxed text-ink shadow-[var(--shadow-card)] print:my-0 print:max-w-none print:px-0 print:py-0 print:shadow-none">
        <header className="border-b-2 border-ink pb-4">
          <div className="flex items-center gap-3"><HiremindLogo size={20} /><span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-700">Evidence-based shortlist report</span></div>
          <h1 className="mt-1 text-[24px] font-semibold leading-tight">{s.requirements.jobTitle || s.jdTitle}</h1>
          <p className="mt-1 text-muted">
            {user?.company ? `${user.company} · ` : ''}Prepared by {user?.fullName} · {fmtDate(s.createdAt)}
          </p>
        </header>

        <section className="mt-5 grid grid-cols-3 gap-3 text-center">
          {[
            ['Profiles screened', s.totalScreened],
            ['Met every mandatory requirement', s.eligibleCount],
            ['Shortlisted in this report', data.ranked.length],
          ].map(([label, v]) => (
            <div key={label as string} className="rounded-lg border border-line px-3 py-3">
              <p className="text-[22px] font-semibold tabular-nums">{v}</p>
              <p className="text-[11.5px] text-muted">{label}</p>
            </div>
          ))}
        </section>

        <section className="mt-5">
          <h2 className="text-[15px] font-semibold">Requirements used</h2>
          <p className="mt-1">
            <span className="font-medium">Mandatory:</span> {mandatory.map((r) => r.label).join(', ') || '—'}
          </p>
          <p>
            <span className="font-medium">Preferred:</span> {preferred.map((r) => r.label).join(', ') || '—'}
          </p>
          <p className="mt-1 text-[12px] text-muted">
            Only candidates with every mandatory requirement are ranked. Score = 55% mandatory strength + 20% preferred + 5% optional + 10% evidence depth + 10% profile–JD similarity.
          </p>
        </section>

        <section className="mt-5">
          <h2 className="text-[15px] font-semibold">Ranked shortlist</h2>
          {data.ranked.length ? (
            <table className="mt-2 w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-ink">
                  <th className="py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-2">Candidate</th>
                  <th className="py-1.5 pr-2 text-right">Score</th>
                  <th className="py-1.5 pr-2">Mandatory</th>
                  <th className="py-1.5 pr-2">Preferred</th>
                  <th className="py-1.5 pr-2">Evidence from</th>
                  <th className="py-1.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.ranked.map((e) => (
                  <tr key={e.id} className="avoid-break border-b border-line align-top">
                    <td className="py-1.5 pr-2 tabular-nums">{e.rank}</td>
                    <td className="py-1.5 pr-2">
                      <span className="font-medium">{e.candidate.fullName}</span>
                      <span className="block text-muted">{[e.candidate.city, e.candidate.state].filter(Boolean).join(', ')}</span>
                      {e.candidate.placement?.placed && <span className="block text-[11px] text-brand-700">Placed at {e.candidate.placement.placements.map((p) => p.company).join(', ')}</span>}
                    </td>
                    <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{Math.round(e.score)}</td>
                    <td className="py-1.5 pr-2 tabular-nums">
                      {e.mandatory.met}/{e.mandatory.total}
                    </td>
                    <td className="py-1.5 pr-2 tabular-nums">
                      {e.preferred.met}/{e.preferred.total}
                    </td>
                    <td className="py-1.5 pr-2">{e.evidenceSources.join(', ') || '—'}</td>
                    <td className="py-1.5">{STATUS_LABEL[e.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-muted">No candidate met every mandatory requirement.</p>
          )}
        </section>

        {data.ranked.map((e, idx) => (
          <section key={e.id} className={`${idx === 0 ? 'page-break' : ''} avoid-break mt-6 border-t border-line pt-4`}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[15px] font-semibold">
                #{e.rank} {e.candidate.fullName}
              </h3>
              <span className="text-[14px] font-semibold tabular-nums">{Math.round(e.score)}/100</span>
            </div>
            <p className="text-muted">
              {[e.candidate.education, e.candidate.institution].filter(Boolean).join(' · ')}
              {e.candidate.graduationYear ? ` · ${e.candidate.graduationYear}` : ''}
            </p>
            {e.explanation && <p className="mt-1.5">{e.explanation}</p>}
            <table className="mt-2 w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-1 pr-2 font-medium">Requirement</th>
                  <th className="py-1 pr-2 font-medium">Result</th>
                  <th className="py-1 font-medium">Strongest evidence</th>
                </tr>
              </thead>
              <tbody>
                {e.requirements.map((r) => {
                  const best = [...r.evidence].sort((a, b) => b.strength - a.strength)[0];
                  return (
                    <tr key={r.requirementId} className="border-b border-line/70 align-top">
                      <td className="py-1 pr-2">
                        {r.label} <span className="text-muted">({r.priority})</span>
                      </td>
                      <td className="py-1 pr-2">{STATUS_TEXT[r.status] || r.status}</td>
                      <td className="py-1">{best ? `${best.sourceTitle}: “${best.excerpt.slice(0, 140)}${best.excerpt.length > 140 ? '…' : ''}”` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {e.hiddenSkills.length > 0 && (
              <p className="mt-2 text-[12px]">
                <span className="font-medium">Skills found in their work (not listed by the candidate):</span> {e.hiddenSkills.map((h) => `${h.skill} (${h.confidence})`).join(', ')}
              </p>
            )}
          </section>
        ))}

        <footer className="mt-8 border-t border-line pt-3 text-[11px] text-muted">
          Generated by Hiremind AI on {fmtDate(new Date().toISOString())}. Evidence excerpts are quoted from candidate profiles. External links are shown as provided; use “Verify GitHub links” on a profile to check them. Gender, date of birth and contact details are never used in matching.
        </footer>
      </article>
    </div>
  );
}

export default function ShortlistReport() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(`/recruiter/shortlists/${id}/report`)}`} replace />;
  if (user.role !== 'recruiter') return <Navigate to="/candidate" replace />;
  return <Report id={id!} />;
}
