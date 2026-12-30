import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    followers {
      totalCount
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    repositories(
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
      first: 100
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      totalRepositoryContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          firstDay
          contributionDays {
            date
            contributionCount
            contributionLevel
            weekday
          }
        }
      }
    }
  }
}
`;

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

function computeStreaks(days) {
  let longest = { length: 0, start: null, end: null, dates: [] };
  let run = { length: 0, start: null, end: null, dates: [] };

  for (const day of days) {
    if (day.count > 0) {
      if (run.length === 0) run.start = day.date;
      run.length += 1;
      run.end = day.date;
      run.dates.push(day.date);
      if (run.length > longest.length) {
        longest = {
          length: run.length,
          start: run.start,
          end: run.end,
          dates: [...run.dates],
        };
      }
    } else {
      run = { length: 0, start: null, end: null, dates: [] };
    }
  }

  // Current streak: count backwards from the latest day (allow today to be 0 if yesterday > 0)
  let current = { length: 0, start: null, end: null };
  if (days.length > 0) {
    let idx = days.length - 1;
    if (days[idx].count === 0 && idx > 0 && days[idx - 1].count > 0) {
      idx -= 1;
    }
    if (days[idx].count > 0) {
      current.end = days[idx].date;
      while (idx >= 0 && days[idx].count > 0) {
        current.start = days[idx].date;
        current.length += 1;
        idx -= 1;
      }
    }
  }

  return { current, longest };
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('No GITHUB_TOKEN set; skipping GitHub API fetch (cards will use sample data).');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const login = config.username;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${login}-profile-cards`,
    },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL error ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${login}" not found.`);
  }

  const cc = user.contributionsCollection;
  const weeks = cc.contributionCalendar.weeks.map((w) => ({
    firstDay: w.firstDay,
    days: w.contributionDays.map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: LEVEL_MAP[d.contributionLevel] ?? 0,
      weekday: d.weekday,
    })),
  }));

  const flatDays = weeks.flatMap((w) => w.days);
  const streaks = computeStreaks(flatDays);

  let totalStars = 0;
  const langBytes = new Map();
  for (const repo of user.repositories.nodes) {
    totalStars += repo.stargazerCount ?? 0;
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      if (!name) continue;
      const prev = langBytes.get(name) ?? { name, size: 0, color: edge.node.color };
      prev.size += edge.size;
      langBytes.set(name, prev);
    }
  }

  const sortedLangs = [...langBytes.values()].sort((a, b) => b.size - a.size);
  const totalLangBytes = sortedLangs.reduce((sum, l) => sum + l.size, 0);

  const commits =
    (cc.totalCommitContributions ?? 0) + (cc.restrictedContributionsCount ?? 0);

  const payload = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits,
      prs: Math.max(user.pullRequests?.totalCount ?? 0, cc.totalPullRequestContributions ?? 0),
      issues: Math.max(user.issues?.totalCount ?? 0, cc.totalIssueContributions ?? 0),
      stars: totalStars,
      repos: user.repositories.totalCount ?? 0,
      followers: user.followers?.totalCount ?? 0,
    },
    languages: sortedLangs.map((l) => ({
      name: l.name,
      size: l.size,
      percent: totalLangBytes > 0 ? (l.size / totalLangBytes) * 100 : 0,
      color: l.color,
    })),
    calendar: {
      totalContributions: cc.contributionCalendar.totalContributions ?? 0,
      startDate: flatDays[0]?.date ?? null,
      endDate: flatDays[flatDays.length - 1]?.date ?? null,
      weeks,
      currentStreak: streaks.current,
      longestStreak: streaks.longest,
    },
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(
    `Fetched GitHub data for ${login}: ${payload.calendar.totalContributions} contributions, ${payload.stats.commits} commits, ${payload.stats.stars} stars, ${payload.stats.repos} repos -> ${path.relative(ROOT, OUT_PATH)}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
