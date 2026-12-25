import React from "react";
import { ExternalLink, Users, Briefcase, Star, Clock } from "lucide-react";

export function CompanyHero({ company }) {
  if (!company) return null;

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-card to-card border border-border p-4 md:p-6">
      <div
        className={`absolute top-0 right-0 w-96 h-96 ${company.accent}/5 blur-[100px] rounded-full -mr-48 -mt-48`}
      ></div>

      <div className="relative z-10 flex flex-col md:flex-row items-center gap-5">
        <div className="flex-1 text-center md:text-left space-y-2">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <h1 className="text-2xl md:text-3xl font-black text-foreground tracking-tight">
              {company.name}{" "}
              <span className="text-brand">Interview Kit</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-brand/20 text-brand text-xs font-bold border border-brand/30">
              PREMIUM
            </span>
          </div>

          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
            {company.description ||
              `Get interview-ready for ${company.name} with this dedicated sheet of DSA problems.`}
          </p>
        </div>
      </div>
    </div>
  );
}
