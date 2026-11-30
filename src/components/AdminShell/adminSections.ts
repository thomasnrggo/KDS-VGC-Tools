/** One admin page, for the admin portal's menu and home page. */
export interface AdminSection {
  href: string;
  label: string;
  /** What it's for, in a line — the home page's card and the page's subtitle. */
  description: string;
  /** Only admins (not moderators) can use it. */
  adminOnly?: boolean;
}

export interface AdminGroup {
  label: string;
  sections: AdminSection[];
}

/**
 * Every admin page, grouped by what it feeds: the metagame data, the Matchup
 * Planner's defaults, the Team Builder's data, and the site itself. Add a
 * page here and it's in the menu and on /admin.
 */
export const ADMIN_GROUPS: AdminGroup[] = [
  {
    label: "Metagame",
    sections: [
      {
        href: "/admin/meta-events",
        label: "Meta events",
        description:
          "The official events behind the metagame: upload, rename, leave out, and the job.",
      },
      {
        href: "/admin/meta-sets",
        label: "Meta sets",
        description: "The common spreads the metagame's sets are calced with.",
      },
      {
        href: "/admin/archetypes",
        label: "Archetypes",
        description: "Archetype rules, and sample teams for each.",
      },
    ],
  },
  {
    label: "Matchup Planner",
    sections: [
      {
        href: "/admin/seasons",
        label: "Seasons",
        description: "Each regulation's seasons, their dates and default set.",
      },
      {
        href: "/admin/default-teams",
        label: "Default teams",
        description: "The default opponents, beside the meta's common teams and event winners.",
      },
    ],
  },
  {
    label: "Team Builder",
    sections: [
      {
        href: "/admin/learnsets",
        label: "Learnsets",
        description: "Moves added to or removed from a Pokémon's learnset.",
      },
    ],
  },
  {
    label: "Site",
    sections: [
      {
        href: "/admin/regulations",
        label: "Regulations",
        description:
          "Prepare a new regulation as a draft — its Pokémon, items and Mega Stones — and choose the current one.",
        adminOnly: true,
      },
      {
        href: "/admin/features",
        label: "Features",
        description: "Turn sections and previews on or off for everyone.",
        adminOnly: true,
      },
      {
        href: "/admin/users",
        label: "Users",
        description: "Who's a moderator or an admin.",
        adminOnly: true,
      },
    ],
  },
];

/** The section a path is in (its own page or one under it), if any. */
export function adminSectionFor(pathname: string): AdminSection | undefined {
  return ADMIN_GROUPS.flatMap((group) => group.sections).find(
    (section) => pathname === section.href || pathname.startsWith(`${section.href}/`),
  );
}

/** The groups a role can use: moderators don't see the admin-only pages. */
export function adminGroupsFor(isAdmin: boolean): AdminGroup[] {
  return ADMIN_GROUPS.map((group) => ({
    ...group,
    sections: group.sections.filter((section) => isAdmin || !section.adminOnly),
  })).filter((group) => group.sections.length > 0);
}
