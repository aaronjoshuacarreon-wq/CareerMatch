import { useEffect, useState } from "react";
import { type AdminStats, getAdminStats } from "../../services/companies";

type AdminStatsBarProps = {
  refreshTrigger?: number;
};

export function AdminStatsBar({ refreshTrigger = 0 }: AdminStatsBarProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);

  useEffect(() => {
    let active = true;
    void getAdminStats()
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        // Keep stats non-blocking if a count query fails
      });
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  const cards = [
    {
      label: "Partner Companies",
      value: stats ? String(stats.totalCompanies) : "—",
      sub: stats ? `${stats.activeCompanies} active` : "Loading...",
    },
    {
      label: "Job Postings",
      value: stats ? String(stats.totalJobs) : "—",
      sub: stats ? `${stats.publishedJobs} published` : "Loading...",
    },
    {
      label: "Applications",
      value: stats ? String(stats.totalApplications) : "—",
      sub: "Total submitted",
    },
  ];

  return (
    <section
      aria-label="Platform statistics"
      className="grid gap-4 sm:grid-cols-3"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs"
        >
          <div className="cm-gradient h-1 w-full" aria-hidden="true" />
          <div className="p-5">
            <p className="text-xs font-semibold tracking-wide text-[#64748B] uppercase">
              {card.label}
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-[#17223F]">
              {card.value}
            </p>
            <p className="mt-1 text-xs text-[#64748B]">{card.sub}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
