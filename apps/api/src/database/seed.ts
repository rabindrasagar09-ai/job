import * as dotenv from 'dotenv';
import * as path from 'node:path';
import mongoose from 'mongoose';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();
import {
  AccountStatus,
  BillingInterval,
  OWNER_DECISION_DEFAULTS,
  PlatformRole,
} from '@job-portal/shared';
import { hashPassword } from '../common/utils/crypto.util';
import { UserSchema } from './schemas/user.schema';
import { CategorySchema, IndustrySchema, SkillSchema } from './schemas/taxonomy.schema';
import { PlanSchema } from './schemas/billing.schema';
import { PlatformSettingSchema } from './schemas/platform.schema';

async function seed() {
  const uri =
    process.env.MONGODB_URI ||
    'mongodb://localhost:27017/job_portal?replicaSet=rs0';
  await mongoose.connect(uri);

  const UserModel = mongoose.model('User', UserSchema);
  const CategoryModel = mongoose.model('Category', CategorySchema);
  const IndustryModel = mongoose.model('Industry', IndustrySchema);
  const SkillModel = mongoose.model('Skill', SkillSchema);
  const PlanModel = mongoose.model('Plan', PlanSchema);
  const SettingModel = mongoose.model('PlatformSetting', PlatformSettingSchema);

  // 1. Seed editable Platform Admin account (replace password in prod)
  const adminEmail = 'admin@portal.example.com';
  const existingAdmin = await UserModel.findOne({ emailNormalized: adminEmail });
  if (!existingAdmin) {
    await UserModel.create({
      name: 'Platform Administrator',
      email: adminEmail,
      emailNormalized: adminEmail,
      passwordHash: await hashPassword('AdminChangeMe123!'),
      platformRole: PlatformRole.PLATFORM_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      verifiedAt: new Date(),
    });
    console.log(`Seeded platform admin: ${adminEmail}`);
  }

  // 2. Seed editable taxonomy examples (editable via /admin/categories, /admin/industries, /admin/skills)
  const sampleCategories = [
    { name: 'Software Engineering', slug: 'software-engineering', description: 'Backend, frontend, mobile, and infrastructure roles.' },
    { name: 'Product & Design', slug: 'product-design', description: 'Product management, UX research, and interface design.' },
    { name: 'Data & Analytics', slug: 'data-analytics', description: 'Data engineering, BI, and applied analytics.' },
    { name: 'Sales & Growth', slug: 'sales-growth', description: 'Account executives, partnerships, and marketing.' },
  ];
  for (const cat of sampleCategories) {
    await CategoryModel.findOneAndUpdate(
      { slug: cat.slug },
      { $setOnInsert: { ...cat, active: true } },
      { upsert: true },
    );
  }

  const sampleIndustries = [
    { name: 'Information Technology', slug: 'information-technology' },
    { name: 'Financial Services', slug: 'financial-services' },
    { name: 'Healthcare', slug: 'healthcare' },
    { name: 'E-Commerce', slug: 'e-commerce' },
  ];
  for (const ind of sampleIndustries) {
    await IndustryModel.findOneAndUpdate(
      { slug: ind.slug },
      { $setOnInsert: { ...ind, active: true } },
      { upsert: true },
    );
  }

  const sampleSkills = [
    'TypeScript',
    'Node.js',
    'Next.js',
    'NestJS',
    'MongoDB',
    'PostgreSQL',
    'Redis',
    'Product Strategy',
  ];
  for (const skill of sampleSkills) {
    const slug = skill.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await SkillModel.findOneAndUpdate(
      { slug },
      {
        $setOnInsert: {
          name: skill,
          nameNormalized: skill.toLowerCase(),
          slug,
          active: true,
        },
      },
      { upsert: true },
    );
  }

  // 3. Seed illustrative plan placeholders (Module 13: not final pricing)
  const illustrativePlans = [
    {
      code: 'free-placeholder',
      name: 'Free (Placeholder)',
      description: 'Illustrative starter allowance pending owner pricing sign-off.',
      priceMinor: 0,
      currency: 'INR',
      interval: BillingInterval.DAYS_15,
      limits: { activeJobs: 1, totalJobPosts: 1, featuredCredits: 0, teamMembers: 2 },
      features: ['Basic listing', 'Standard support'],
      active: true,
      isIllustrativePlaceholder: true,
    },
    {
      code: 'starter-placeholder',
      name: 'Starter (Placeholder)',
      description: 'Illustrative plan placeholder — configure final pricing in Admin.',
      priceMinor: 199900,
      currency: 'INR',
      interval: BillingInterval.MONTHLY,
      limits: { activeJobs: 5, totalJobPosts: 5, featuredCredits: 0, teamMembers: 5 },
      features: ['Basic applicant management'],
      active: true,
      isIllustrativePlaceholder: true,
    },
    {
      code: 'professional-placeholder',
      name: 'Professional (Placeholder)',
      description: 'Illustrative plan placeholder — configure final pricing in Admin.',
      priceMinor: 499900,
      currency: 'INR',
      interval: BillingInterval.MONTHLY,
      limits: { activeJobs: 20, totalJobPosts: 20, featuredCredits: 5, teamMembers: 15 },
      features: ['Featured credits', 'Reports', 'Team access'],
      active: true,
      isIllustrativePlaceholder: true,
    },
  ];
  for (const plan of illustrativePlans) {
    await PlanModel.findOneAndUpdate(
      { code: plan.code },
      { $setOnInsert: plan },
      { upsert: true },
    );
  }

  // 4. Seed unresolved Owner Decision placeholders (Page 32)
  for (const setting of OWNER_DECISION_DEFAULTS) {
    await SettingModel.findOneAndUpdate(
      { key: setting.key },
      { $setOnInsert: setting },
      { upsert: true },
    );
  }

  console.log('Seed complete.');
  await mongoose.disconnect();
}

void seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
