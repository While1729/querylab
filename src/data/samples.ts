/**
 * Three deterministic, hand-crafted sample datasets that make QueryLab useful
 * within one click. Everything is synthetic — no real customer or repository
 * data is included — and generated with a seeded PRNG so tests stay stable.
 */

export type SampleIcon = 'orders' | 'github' | 'scores';

export interface SampleQuery {
  id: string;
  title: string;
  description: string;
  sql: string;
}

export interface SampleTableData {
  name: string;
  rows: Array<Record<string, unknown>>;
}

export interface SampleDataset {
  id: string;
  title: string;
  tagline: string;
  description: string;
  icon: SampleIcon;
  tables: SampleTableData[];
  queries: SampleQuery[];
  totalRows: number;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function isoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function weightedPick<T>(rng: () => number, options: Array<{ value: T; weight: number }>): T {
  const total = options.reduce((sum, option) => sum + option.weight, 0);
  let roll = rng() * total;
  for (const option of options) {
    roll -= option.weight;
    if (roll <= 0) return option.value;
  }
  return options[options.length - 1].value;
}

// ---------------------------------------------------------------------------
// 1. E-commerce orders
// ---------------------------------------------------------------------------

const PRODUCTS = [
  { product_id: 101, product_name: 'AeroPods Mini', category: 'Audio', unit_price: 89 },
  { product_id: 102, product_name: 'Orbit Mechanical Keyboard', category: 'Electronics', unit_price: 129 },
  { product_id: 103, product_name: 'Lumen Desk Lamp', category: 'Home Office', unit_price: 64 },
  { product_id: 104, product_name: 'Trailhead Backpack', category: 'Lifestyle', unit_price: 118 },
  { product_id: 105, product_name: 'Flux USB-C Hub', category: 'Electronics', unit_price: 59 },
  { product_id: 106, product_name: 'Cloudline Notebook Set', category: 'Stationery', unit_price: 24 },
  { product_id: 107, product_name: 'SonicWave Speaker', category: 'Audio', unit_price: 74 },
  { product_id: 108, product_name: 'Nimbus Ergo Mouse', category: 'Electronics', unit_price: 48 },
  { product_id: 109, product_name: 'Terra Ceramic Mug', category: 'Home Office', unit_price: 22 },
  { product_id: 110, product_name: 'Starlit Projector', category: 'Lifestyle', unit_price: 210 },
  { product_id: 111, product_name: 'Kite Travel Adapter', category: 'Accessories', unit_price: 32 },
  { product_id: 112, product_name: 'Pulse Fitness Band', category: 'Wearables', unit_price: 96 },
];

const CUSTOMERS = [
  'Maya Chen',
  'Liam Okafor',
  'Sofia Rossi',
  'Noah Kim',
  'Aisha Rahman',
  'Lucas Silva',
  'Emma Novak',
  'Arjun Mehta',
  'Chloe Martin',
  'Diego Torres',
  'Hana Sato',
  'Ethan Walker',
  'Zara Ali',
  'Oliver Schmidt',
  'Nia Mensah',
  'Mateo Garcia',
  'Freya Larsen',
  'Ravi Patel',
  'Amara Nwosu',
  'Leo Dubois',
  'Ines Costa',
  'Kai Tanaka',
  'Mila Petrova',
  'Owen Murphy',
  'Priya Nair',
  'Samir Haddad',
  'Tessa de Vries',
  'Yuki Mori',
  'Lena Fischer',
  'Andre Lima',
  'Nora Svensson',
  'Tariq Aziz',
];

function buildOrdersSample(): SampleDataset {
  const rng = mulberry32(20250117);
  const orders: Array<Record<string, unknown>> = [];

  for (let index = 0; index < 240; index += 1) {
    const month = Math.floor(index / 20);
    const day = randInt(rng, 1, 28);
    const orderDate = `2025-${pad2(month + 1)}-${pad2(day)}`;
    const region = weightedPick(rng, [
      { value: 'North America', weight: 32 },
      { value: 'Europe', weight: 28 },
      { value: 'Asia Pacific', weight: 27 },
      { value: 'Latin America', weight: 13 },
    ]);
    const channel = weightedPick(rng, [
      { value: 'Web', weight: 34 },
      { value: 'Mobile App', weight: 30 },
      { value: 'Marketplace', weight: 22 },
      { value: 'Retail Partner', weight: 14 },
    ]);
    const product = PRODUCTS[Math.floor(rng() ** 1.2 * PRODUCTS.length)];
    const holidayBoost = month >= 10 && rng() < 0.5 ? 1 : 0;
    const quantity = randInt(rng, 1, 3) + holidayBoost;

    let discount = weightedPick(rng, [
      { value: 0, weight: 30 },
      { value: 0.05, weight: 32 },
      { value: 0.1, weight: 24 },
      { value: 0.15, weight: 14 },
    ]);
    if (channel === 'Marketplace') discount += 0.05;
    if (channel === 'Retail Partner') discount = Math.max(0, discount - 0.05);
    if (month === 10 || month === 11) discount += 0.05;
    discount = Math.min(0.3, round(discount, 2));

    const status = weightedPick(rng, [
      { value: 'completed', weight: 80 },
      { value: 'pending', weight: 7 },
      { value: 'refunded', weight: 7 },
      { value: 'cancelled', weight: 6 },
    ]);

    const revenue = round(product.unit_price * quantity * (1 - discount), 2);

    orders.push({
      order_id: 10001 + index,
      order_date: orderDate,
      customer_name: CUSTOMERS[Math.floor(rng() * CUSTOMERS.length)],
      region,
      channel,
      product_id: product.product_id,
      quantity,
      unit_price: product.unit_price,
      discount,
      revenue,
      status,
      is_vip: rng() < 0.22,
    });
  }

  return {
    id: 'ecommerce',
    title: 'E-commerce Orders',
    tagline: '240 orders · 12 products',
    description:
      'A full year of store orders across regions, channels, and product lines — perfect for joins, seasonality, and revenue slices.',
    icon: 'orders',
    tables: [
      { name: 'orders', rows: orders },
      { name: 'products', rows: PRODUCTS.map((product) => ({ ...product })) },
    ],
    queries: [
      {
        id: 'orders-monthly-revenue',
        title: 'Monthly revenue trend',
        description: 'Completed order revenue by month — a 12-point line chart.',
        sql: `SELECT substr(order_date, 1, 7) AS month,
       ROUND(SUM(revenue), 2) AS revenue,
       COUNT(*) AS orders
FROM orders
WHERE status = 'completed'
GROUP BY month
ORDER BY month;`,
      },
      {
        id: 'orders-region-revenue',
        title: 'Revenue by region',
        description: 'Compare completed revenue across the four regions.',
        sql: `SELECT region,
       ROUND(SUM(revenue), 2) AS revenue,
       COUNT(*) AS orders
FROM orders
WHERE status = 'completed'
GROUP BY region
ORDER BY revenue DESC;`,
      },
      {
        id: 'orders-channel-mix',
        title: 'Channel mix',
        description: 'Which sales channel brings in the most revenue?',
        sql: `SELECT channel,
       ROUND(SUM(revenue), 2) AS revenue,
       COUNT(*) AS orders
FROM orders
WHERE status = 'completed'
GROUP BY channel
ORDER BY revenue DESC;`,
      },
      {
        id: 'orders-top-products',
        title: 'Top products by revenue',
        description: 'Join orders with products to rank the catalog.',
        sql: `SELECT p.product_name,
       p.category,
       SUM(o.quantity) AS units_sold,
       ROUND(SUM(o.revenue), 2) AS revenue
FROM orders o
JOIN products p ON p.product_id = o.product_id
WHERE o.status = 'completed'
GROUP BY p.product_id, p.product_name, p.category
ORDER BY revenue DESC
LIMIT 8;`,
      },
    ],
    totalRows: orders.length + PRODUCTS.length,
  };
}

// ---------------------------------------------------------------------------
// 2. GitHub open-source metrics
// ---------------------------------------------------------------------------

const REPO_SEEDS: Array<[name: string, language: string, license: string, stars: number]> = [
  ['tinyrouter', 'TypeScript', 'MIT', 18400],
  ['inkwell-ui', 'TypeScript', 'MIT', 9200],
  ['patchwork-db', 'Rust', 'Apache-2.0', 24700],
  ['delta-queue', 'Go', 'MIT', 7600],
  ['moss-graphql', 'TypeScript', 'MIT', 12800],
  ['pixel-forge', 'C++', 'GPL-3.0', 5400],
  ['solar-cli', 'Rust', 'MIT', 11300],
  ['drift-orm', 'Python', 'BSD-3-Clause', 8900],
  ['lumen-cache', 'Go', 'Apache-2.0', 6700],
  ['quill-markdown', 'JavaScript', 'MIT', 14200],
  ['nori-test', 'Python', 'MIT', 9300],
  ['harbor-proxy', 'Go', 'Apache-2.0', 7800],
  ['ember-state', 'TypeScript', 'MIT', 6100],
  ['cobalt-json', 'Rust', 'MIT', 6900],
  ['atlas-charts', 'JavaScript', 'ISC', 10400],
  ['zephyr-rpc', 'Rust', 'Apache-2.0', 8200],
  ['bramble-cms', 'Python', 'MIT', 4900],
  ['fathom-logger', 'Go', 'MIT', 5700],
  ['violet-css', 'JavaScript', 'MIT', 15900],
  ['kestrel-auth', 'TypeScript', 'Apache-2.0', 7200],
  ['opal-migrations', 'Python', 'MIT', 3600],
  ['ridge-monitor', 'Go', 'Apache-2.0', 4400],
  ['tango-env', 'Rust', 'MIT', 3100],
  ['willow-docs', 'TypeScript', 'MIT', 4100],
];

function buildGithubSample(): SampleDataset {
  const rng = mulberry32(20250211);
  const repos: Array<Record<string, unknown>> = REPO_SEEDS.map(([repoName, language, license, stars], index) => {
    const created = new Date(Date.UTC(2021 + (index % 4), (index * 5) % 12, 1 + ((index * 7) % 27)));
    return {
      repo_id: index + 1,
      repo_name: repoName,
      language,
      stars,
      forks: Math.round(stars * (0.11 + rng() * 0.12)),
      open_issues: randInt(rng, 12, 240),
      license,
      created_at: isoDate(created),
      is_featured: stars >= 12000,
    };
  });

  const weekStart = Date.UTC(2025, 8, 29); // Monday, 2025-09-29
  const weekly: Array<Record<string, unknown>> = [];
  for (let weekIndex = 0; weekIndex < 12; weekIndex += 1) {
    const week = isoDate(new Date(weekStart + weekIndex * 7 * 86_400_000));
    const trend = 0.88 + weekIndex * 0.035;
    for (const repo of repos) {
      const stars = Number(repo.stars);
      const starsGained = Math.round((stars / 100) * (0.55 + rng() * 0.75) * trend);
      const prsOpened = randInt(rng, 6, 30) + Math.floor(stars / 6000);
      const prsMerged = Math.round(prsOpened * (0.6 + rng() * 0.32));
      const issuesOpened = randInt(rng, 4, 24);
      const issuesClosed = Math.round(issuesOpened * (0.52 + rng() * 0.4));
      const contributors = randInt(rng, 3, 22) + Math.floor(stars / 4500);
      weekly.push({
        week,
        repo_id: repo.repo_id,
        stars_gained: starsGained,
        prs_opened: prsOpened,
        prs_merged: prsMerged,
        issues_opened: issuesOpened,
        issues_closed: issuesClosed,
        contributors,
      });
    }
  }

  return {
    id: 'github',
    title: 'GitHub OSS Metrics',
    tagline: '24 repos · 12 weeks of activity',
    description:
      'Track stars, pull requests, and contributor momentum across a fictional open-source portfolio. Great for trends and rankings.',
    icon: 'github',
    tables: [
      { name: 'repos', rows: repos },
      { name: 'weekly_activity', rows: weekly },
    ],
    queries: [
      {
        id: 'github-weekly-stars',
        title: 'Weekly star growth',
        description: 'Total stars gained per week across all repositories.',
        sql: `SELECT week,
       SUM(stars_gained) AS stars_gained,
       SUM(prs_merged) AS prs_merged
FROM weekly_activity
GROUP BY week
ORDER BY week;`,
      },
      {
        id: 'github-top-repos',
        title: 'Top 10 repositories',
        description: 'Rank repositories by total stars.',
        sql: `SELECT repo_name, stars, language
FROM repos
ORDER BY stars DESC
LIMIT 10;`,
      },
      {
        id: 'github-language-share',
        title: 'Stars by language',
        description: 'See which languages dominate the star count — try a pie chart.',
        sql: `SELECT language,
       SUM(stars) AS stars,
       COUNT(*) AS repos
FROM repos
GROUP BY language
ORDER BY stars DESC;`,
      },
      {
        id: 'github-merge-rate',
        title: 'PR merge rate by repo',
        description: 'Which projects merge the highest share of opened pull requests?',
        sql: `SELECT r.repo_name,
       ROUND(100.0 * SUM(w.prs_merged) / SUM(w.prs_opened), 1) AS merge_rate_pct,
       SUM(w.prs_opened) AS prs_opened
FROM weekly_activity w
JOIN repos r ON r.repo_id = w.repo_id
GROUP BY r.repo_id, r.repo_name
ORDER BY merge_rate_pct DESC
LIMIT 10;`,
      },
    ],
    totalRows: repos.length + weekly.length,
  };
}

// ---------------------------------------------------------------------------
// 3. Student scores
// ---------------------------------------------------------------------------

const STUDENT_NAMES = [
  'Ava Thompson',
  'Benjamin Liu',
  'Camila Flores',
  'Daniel Osei',
  'Elena Petrova',
  'Felix Wagner',
  'Grace Kim',
  'Hugo Martins',
  'Isla Campbell',
  'Jun Park',
  'Klara Novak',
  'Liam Chen',
  'Mina Sato',
  'Noor Hassan',
  'Oscar Lindqvist',
  'Priya Iyer',
  'Quinn Harper',
  'Rafael Souza',
  'Sara Ahmed',
  'Theo Laurent',
  'Uma Patel',
  'Victor Popescu',
  'Wendy Zhao',
  'Xavier Brown',
  'Yara Haddad',
  'Zane Miller',
  'Amelia Clarke',
  'Bilal Khan',
  'Cora Bennett',
  'Dmitri Volkov',
  'Esme Laurent',
  'Farid Rahimi',
  'Gina Moretti',
  'Henry Adams',
  'Ivy Nakamura',
  'Jonas Berg',
  'Keiko Tanaka',
  'Luca Romano',
  'Maya Singh',
  'Nolan Reed',
  'Olga Ivanova',
  'Pablo Herrera',
  'Qi Zhang',
  'Rosa Delgado',
  'Sven Eriksson',
  'Talia Cohen',
  'Umar Farouk',
  'Vera Kovač',
];

const SUBJECTS: Array<[subject: string, offset: number]> = [
  ['Mathematics', -1.5],
  ['Physics', -3],
  ['Computer Science', 3.5],
  ['English', 4],
  ['Literature', 1],
];

function buildScoresSample(): SampleDataset {
  const rng = mulberry32(20250309);
  const students: Array<Record<string, unknown>> = [];
  const scores: Array<Record<string, unknown>> = [];
  const classes = ['CS-1', 'CS-2', 'CS-3'];

  STUDENT_NAMES.forEach((fullName, index) => {
    const ability = (rng() + rng() + rng()) / 3; // roughly bell-shaped, 0..1
    const classIndex = index % classes.length;
    students.push({
      student_id: 2001 + index,
      full_name: fullName,
      class_name: classes[classIndex],
      study_hours_per_week: round(5 + rng() * 17 + ability * 3, 1),
      attendance_rate: round(0.84 + rng() * 0.16, 3),
      is_scholarship: rng() < 0.25,
    });

    SUBJECTS.forEach(([subject, offset], subjectIndex) => {
      const noise = (rng() - 0.5) * 14;
      const classBonus = classIndex === 0 ? 2 : classIndex === 2 ? -1.5 : 0;
      const raw = 58 + ability * 30 + offset + classBonus + noise + (subjectIndex % 2 === 0 ? 2 : 0);
      const score = Math.max(38, Math.min(100, Math.round(raw)));
      scores.push({
        student_id: 2001 + index,
        subject,
        score,
      });
    });
  });

  return {
    id: 'scores',
    title: 'Student Scores',
    tagline: '48 students · 240 exam results',
    description:
      'A tidy classroom dataset with study habits, attendance, and five subject scores — ideal for distributions and correlation checks.',
    icon: 'scores',
    tables: [
      { name: 'students', rows: students },
      { name: 'scores', rows: scores },
    ],
    queries: [
      {
        id: 'scores-subject-averages',
        title: 'Subject averages',
        description: 'Average, lowest, and highest score for each subject.',
        sql: `SELECT subject,
       ROUND(AVG(score), 1) AS avg_score,
       MIN(score) AS min_score,
       MAX(score) AS max_score
FROM scores
GROUP BY subject
ORDER BY avg_score DESC;`,
      },
      {
        id: 'scores-class-averages',
        title: 'Class averages',
        description: 'Join students and scores to compare class performance.',
        sql: `SELECT s.class_name,
       ROUND(AVG(sc.score), 1) AS avg_score,
       COUNT(*) AS exams
FROM students s
JOIN scores sc ON sc.student_id = s.student_id
GROUP BY s.class_name
ORDER BY avg_score DESC;`,
      },
      {
        id: 'scores-bands',
        title: 'Grade distribution',
        description: 'Bucket every exam result into familiar letter bands.',
        sql: `SELECT CASE
         WHEN score >= 90 THEN 'A (90-100)'
         WHEN score >= 80 THEN 'B (80-89)'
         WHEN score >= 70 THEN 'C (70-79)'
         WHEN score >= 60 THEN 'D (60-69)'
         ELSE 'F (<60)'
       END AS band,
       COUNT(*) AS count
FROM scores
GROUP BY band
ORDER BY band;`,
      },
      {
        id: 'scores-study-scatter',
        title: 'Study hours vs. score',
        description: 'Each dot is one student — try switching the chart type.',
        sql: `SELECT s.study_hours_per_week,
       ROUND(AVG(sc.score), 1) AS avg_score,
       s.full_name
FROM students s
JOIN scores sc ON sc.student_id = s.student_id
GROUP BY s.student_id, s.study_hours_per_week, s.full_name
ORDER BY avg_score DESC;`,
      },
    ],
    totalRows: students.length + scores.length,
  };
}

let cachedDatasets: SampleDataset[] | null = null;

/** Returns the three built-in datasets (built once per JS context). */
export function getSampleDatasets(): SampleDataset[] {
  if (!cachedDatasets) {
    cachedDatasets = [buildOrdersSample(), buildGithubSample(), buildScoresSample()];
  }
  return cachedDatasets;
}

export function getSampleDataset(id: string): SampleDataset | undefined {
  return getSampleDatasets().find((dataset) => dataset.id === id);
}

export const SAMPLE_IDS = ['ecommerce', 'github', 'scores'] as const;