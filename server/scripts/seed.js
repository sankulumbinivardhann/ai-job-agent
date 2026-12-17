// Demo data, so the results, My jobs, History and cover letter screens can be explored
// without spending JSearch/Gemini quota. All companies are fictional and every apply
// link points to example.com.
//
//   npm run seed -- --email you@example.com          add demo data to your account
//   npm run seed -- --email you@example.com --reset  remove it again
//
// Sign in with Google once first: the script attaches data to an existing user.
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.model.js';
import { Search } from '../src/models/Search.model.js';
import { Job } from '../src/models/Job.model.js';
import { SavedJob } from '../src/models/SavedJob.model.js';
import { CoverLetter } from '../src/models/CoverLetter.model.js';

const SEED_PREFIX = 'seed:';
const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY);

function parseArgs(argv) {
  const args = { reset: argv.includes('--reset') };
  const i = argv.indexOf('--email');
  args.email = i >= 0 ? argv[i + 1]?.toLowerCase() : undefined;
  return args;
}

const SOURCES = {
  linkedin: { name: 'LinkedIn', domain: 'linkedin.com' },
  naukri: { name: 'Naukri', domain: 'naukri.com' },
  indeed: { name: 'Indeed', domain: 'in.indeed.com' },
  glassdoor: { name: 'Glassdoor', domain: 'glassdoor.co.in' },
  careers: { name: 'Company site', domain: 'example.com' },
};

const FULL_STACK_JOBS = [
  ['Full Stack Developer (MERN)', 'Northwind Labs', 'Bengaluru, Karnataka, IN', 'INR 14L–20L / year', 'linkedin', 1, 91, ['React', 'Node.js', 'MongoDB', 'Express'], [], 'Your MERN stack and REST API work match the core of this role.'],
  ['Software Engineer – Full Stack', 'Bluepeak Systems', 'Bengaluru, Karnataka, IN', null, 'naukri', 2, 84, ['JavaScript', 'React', 'Node.js'], ['TypeScript'], 'Strong frontend + backend overlap; TypeScript is the main gap.'],
  ['Frontend-leaning Full Stack Engineer', 'Lumen Analytics', 'Remote, India', 'INR 12L–16L / year', 'indeed', 3, 78, ['React', 'SCSS', 'REST APIs'], ['GraphQL'], 'Good fit for your React depth; they also use GraphQL.'],
  ['Node.js Developer', 'Orbital Payments', 'Bengaluru, Karnataka, IN', 'INR 15L–22L / year', 'glassdoor', 1, 74, ['Node.js', 'MongoDB'], ['Kafka', 'AWS'], 'Backend-heavy payments role; event streaming experience is preferred.'],
  ['Full Stack Engineer II', 'Saffron Software', 'Hyderabad, Telangana, IN', null, 'linkedin', 5, 71, ['React', 'Node.js'], ['AWS', 'Docker'], 'Matches your stack; asks for cloud deployment experience.'],
  ['React Developer', 'Greenleaf Health', 'Pune, Maharashtra, IN', 'INR 10L–14L / year', 'naukri', 4, 66, ['React', 'JavaScript'], ['Redux Toolkit', 'Jest'], 'Frontend-only role; testing experience would help.'],
  ['Backend Engineer (Python)', 'Cobalt Logistics', 'Bengaluru, Karnataka, IN', null, 'indeed', 6, 48, ['REST APIs', 'SQL'], ['Python', 'Django'], 'Different primary language from your experience.'],
  ['Junior Web Developer', 'Quanta Retail Tech', 'Chennai, Tamil Nadu, IN', 'INR 5L–7L / year', 'careers', 8, 42, ['HTML', 'CSS', 'JavaScript'], ['PHP'], 'Below your experience level and uses PHP.'],
];

const BACKEND_JOBS = [
  ['Backend Developer – Node.js', 'Orbital Payments', 'Remote, India', 'INR 16L–24L / year', 'linkedin', 3, 82, ['Node.js', 'Express', 'MongoDB'], ['Redis'], 'Close match for API and database work; caching experience is a plus.'],
  ['API Engineer', 'Northwind Labs', 'Remote, India', null, 'glassdoor', 4, 69, ['Node.js', 'REST APIs'], ['OpenAPI', 'AWS'], 'Good API background; wants AWS and contract-first design.'],
  ['Platform Engineer', 'Bluepeak Systems', 'Remote, India', null, 'naukri', 5, 52, ['Node.js'], ['Kubernetes', 'Terraform', 'Go'], 'Infrastructure-heavy; several missing platform skills.'],
];

function buildJob(row, i, { search, user, prefix }) {
  const [role, company, location, salary, source, daysAgo, score, matchedSkills, missingSkills, reason] = row;
  const externalId = `${SEED_PREFIX}${prefix}-${i + 1}`;
  return {
    search,
    user,
    externalId,
    role,
    company,
    location,
    isRemote: location.startsWith('Remote'),
    postedAt: ago(daysAgo),
    salary,
    employmentType: 'Full-time',
    source: SOURCES[source],
    applyUrl: `https://example.com/demo-jobs/${prefix}-${i + 1}`,
    description: [
      `${company} is hiring a ${role}. (Demo listing created by the seed script; the company is fictional.)`,
      '',
      'What you will do',
      `- Build and maintain features across our ${matchedSkills.slice(0, 2).join(' and ')} codebase`,
      '- Work with product and design on new features from idea to release',
      '- Review code and help keep the system reliable',
      '',
      'What we are looking for',
      `- Experience with ${[...matchedSkills, ...missingSkills].join(', ')}`,
      '- Clear written communication',
    ].join('\n'),
    match: {
      score,
      matchedSkills,
      missingSkills,
      reason,
      summary: [`${role} at ${company}`, `Stack: ${[...matchedSkills, ...missingSkills].slice(0, 4).join(', ')}`, `Location: ${location}`],
      method: 'ai',
    },
    dedupeKey: `${company}|${role}|${location}`.toLowerCase(),
  };
}

function feed(steps, start) {
  return steps.map(([type, message, meta = {}], i) => ({ seq: i + 1, type, message, meta, at: new Date(start.getTime() + i * 4000) }));
}

async function removeSeedData(userId) {
  const seeded = { user: userId, externalId: mongoose.trusted({ $regex: `^${SEED_PREFIX}` }) };
  const [jobIds, searchIds] = await Promise.all([Job.distinct('_id', seeded), Job.distinct('search', seeded)]);
  const inJobs = mongoose.trusted({ $in: jobIds });
  await Promise.all([SavedJob.deleteMany({ user: userId, job: inJobs }), CoverLetter.deleteMany({ user: userId, job: inJobs })]);
  await Job.deleteMany({ user: userId, _id: inJobs });
  await Search.deleteMany({ user: userId, _id: mongoose.trusted({ $in: searchIds }) });
  return { searches: searchIds.length, jobs: jobIds.length };
}

async function createSeedData(user) {
  const started1 = ago(1);
  const fullStack = await Search.create({
    user: user._id,
    input: { role: 'Full Stack Developer', location: 'Bangalore', experienceYears: 3 },
    status: 'completed',
    queriesUsed: ['Full Stack Developer in Bangalore', 'MERN Stack Developer in Bangalore', 'React Node.js Developer in Bangalore', 'Software Engineer Full Stack in India'],
    rounds: 2,
    stats: { found: FULL_STACK_JOBS.length, duplicatesRemoved: 3, scored: FULL_STACK_JOBS.length, strongMatches: 5 },
    summary: 'I ran 4 searches across 2 rounds and found 8 jobs, 5 of them strong matches. TypeScript and AWS come up often in postings you are missing.',
    startedAt: started1,
    finishedAt: new Date(started1.getTime() + 52_000),
    createdAt: started1,
    steps: feed(
      [
        ['plan', 'Planning searches: Full Stack Developer, MERN Stack Developer, React Node.js Developer', { tool: null, server: null }],
        ['search', "Searching 'Full Stack Developer' in Bangalore… found 4 jobs (via LinkedIn, Naukri)", { tool: 'search_jobs', server: 'job-search', found: 4 }],
        ['score', 'Scored 4 jobs, 2 strong matches', { tool: 'matcher', server: null, scored: 4, strong: 2 }],
        ['search', "Searching 'MERN Stack Developer' in Bangalore… found 3 jobs (via Indeed, Glassdoor)", { tool: 'search_jobs', server: 'job-search', found: 3 }],
        ['dedupe', 'Removed 2 duplicates', { tool: 'search_jobs', server: 'job-search', removed: 2 }],
        ['score', 'Scored 1 job, 1 strong match', { tool: 'matcher', server: null, scored: 1, strong: 1 }],
        ['retry', 'Too few strong matches (3 of 5), broadening the search…', { tool: null, server: null }],
        ['search', "Searching 'Software Engineer Full Stack' in India… found 4 jobs (via LinkedIn, Naukri)", { tool: 'search_jobs', server: 'job-search', found: 4 }],
        ['dedupe', 'Removed 1 duplicate', { tool: 'search_jobs', server: 'job-search', removed: 1 }],
        ['score', 'Scored 3 jobs, 2 strong matches', { tool: 'matcher', server: null, scored: 3, strong: 2 }],
        ['done', 'Done! Found 8 jobs, 5 strong matches.', { tool: null, server: null }],
      ],
      started1,
    ),
  });

  const started2 = ago(3);
  const backend = await Search.create({
    user: user._id,
    input: { role: 'Backend Developer', location: 'Remote', experienceYears: 3 },
    status: 'cancelled',
    queriesUsed: ['Backend Developer Node.js remote India'],
    rounds: 1,
    stats: { found: BACKEND_JOBS.length, duplicatesRemoved: 0, scored: BACKEND_JOBS.length, strongMatches: 1 },
    startedAt: started2,
    finishedAt: new Date(started2.getTime() + 20_000),
    createdAt: started2,
    steps: feed(
      [
        ['plan', 'Planning searches: Backend Developer, Node.js API Engineer, Platform Engineer', { tool: null, server: null }],
        ['search', "Searching 'Backend Developer Node.js' remote… found 3 jobs (via LinkedIn, Glassdoor, Naukri)", { tool: 'search_jobs', server: 'job-search', found: 3 }],
        ['score', 'Scored 3 jobs, 1 strong match', { tool: 'matcher', server: null, scored: 3, strong: 1 }],
        ['done', 'Search cancelled. Kept what was found so far: 3 jobs, 1 strong match.', { tool: null, server: null }],
      ],
      started2,
    ),
  });

  const jobs = await Job.insertMany([
    ...FULL_STACK_JOBS.map((row, i) => buildJob(row, i, { search: fullStack._id, user: user._id, prefix: 'fullstack' })),
    ...BACKEND_JOBS.map((row, i) => buildJob(row, i, { search: backend._id, user: user._id, prefix: 'backend' })),
  ]);
  const byId = Object.fromEntries(jobs.map((j) => [j.externalId.slice(SEED_PREFIX.length), j]));

  await SavedJob.insertMany([
    { user: user._id, job: byId['fullstack-1']._id, status: 'interview', notes: 'Technical round on Thursday. Revise MongoDB indexing.', appliedAt: ago(6) },
    { user: user._id, job: byId['fullstack-2']._id, status: 'applied', appliedAt: ago(1) },
    { user: user._id, job: byId['fullstack-3']._id, status: 'saved' },
    { user: user._id, job: byId['backend-1']._id, status: 'saved', notes: 'Ask about the on-call rotation.' },
    { user: user._id, job: byId['fullstack-6']._id, status: 'rejected', appliedAt: ago(9) },
  ]);

  const job = byId['fullstack-2'];
  await CoverLetter.create({
    user: user._id,
    job: job._id,
    version: 1,
    content: [
      `Dear ${job.company} team,`,
      '',
      `I am excited to apply for the ${job.role} role. I have three years of experience building web applications end to end with React, Node.js and MongoDB, and the mix of frontend and backend work in this role is exactly where I do my best work.`,
      '',
      'In my current role I own features from the database schema to the UI: designing REST APIs in Express, writing MongoDB aggregations, and building accessible React interfaces. I care about clean, well-tested code and enjoy reviewing and improving it with my team.',
      '',
      'I have not used TypeScript in production yet, but I already rely on JSDoc types and I am confident I can ramp up quickly.',
      '',
      `I would welcome the chance to discuss how I can contribute to ${job.company}.`,
      '',
      'Kind regards,',
      user.name,
    ].join('\n'),
  });

  return { searches: 2, jobs: jobs.length };
}

async function main() {
  const { email, reset } = parseArgs(process.argv.slice(2));
  if (!email) {
    console.error('Usage: npm run seed -- --email you@example.com [--reset]');
    process.exitCode = 1;
    return;
  }

  await connectDB();
  try {
    const user = await User.findOne({ email }).lean();
    if (!user) {
      console.error(`No user with that email. Sign in with Google once, then run the seed again.`);
      process.exitCode = 1;
      return;
    }

    const removed = await removeSeedData(user._id);
    if (reset) {
      console.log(`Removed demo data: ${removed.searches} searches, ${removed.jobs} jobs.`);
      return;
    }
    const created = await createSeedData(user);
    console.log(`Added demo data: ${created.searches} searches, ${created.jobs} jobs, 5 saved jobs, 1 cover letter.`);
    console.log('Open the app: Dashboard → recent searches, My jobs, History.');
  } finally {
    await disconnectDB();
  }
}

main().catch((err) => {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
});
