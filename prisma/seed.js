import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { config as loadDotenv } from 'dotenv';
import { DEFAULT_PIPELINE_STAGES } from '../src/utils/constants.js';

loadDotenv();

const prisma = new PrismaClient();

const DEFAULT_LABELS = [
  { name: 'Hot', color: '#ef4444' },
  { name: 'Follow-up', color: '#f59e0b' },
  { name: 'Pricing', color: '#2563eb' },
  { name: 'Support', color: '#8b5cf6' },
];

const DEFAULT_TEMPLATES = [
  {
    title: 'Welcome',
    category: 'General',
    body: 'Hello {name}, thank you for contacting Synet. How can we help you today?',
  },
  {
    title: 'Quote Request',
    category: 'Sales',
    body: 'Hi {name}, please share your project scope and deadline so we can prepare a quotation.',
  },
  {
    title: 'Follow-up',
    category: 'Sales',
    body: 'Hi {name}, just checking in on your request. Let us know if you have any questions.',
  },
];

const main = async () => {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME ?? 'Admin';

  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in environment');
  }

  const passwordHash = await bcrypt.hash(password, Number(process.env.BCRYPT_ROUNDS ?? 12));

  const admin = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      passwordHash,
      name,
      role: 'ADMIN',
      isActive: true,
    },
    update: {
      name,
      passwordHash,
      role: 'ADMIN',
      isActive: true,
      deletedAt: null,
    },
  });

  await prisma.whatsAppSession.upsert({
    where: { sessionKey: process.env.WHATSAPP_SESSION_KEY ?? 'default' },
    create: {
      sessionKey: process.env.WHATSAPP_SESSION_KEY ?? 'default',
      displayName: process.env.WHATSAPP_SESSION_NAME ?? 'Main Account',
      status: 'DISCONNECTED',
      isActive: true,
    },
    update: {
      displayName: process.env.WHATSAPP_SESSION_NAME ?? 'Main Account',
      isActive: true,
      deletedAt: null,
    },
  });

  for (const label of DEFAULT_LABELS) {
    await prisma.label.upsert({
      where: { name: label.name },
      create: label,
      update: { color: label.color, deletedAt: null },
    });
  }

  for (const [index, stage] of DEFAULT_PIPELINE_STAGES.entries()) {
    await prisma.pipelineStage.upsert({
      where: { key: stage.key },
      create: {
        key: stage.key,
        name: stage.name,
        color: stage.color,
        sortOrder: index,
        isWon: stage.isWon ?? false,
        isLost: stage.isLost ?? false,
        isActive: true,
      },
      update: {
        name: stage.name,
        color: stage.color,
        sortOrder: index,
        isWon: stage.isWon ?? false,
        isLost: stage.isLost ?? false,
        isActive: true,
        deletedAt: null,
      },
    });
  }

  for (const template of DEFAULT_TEMPLATES) {
    const existing = await prisma.messageTemplate.findFirst({
      where: { title: template.title, deletedAt: null },
    });

    if (!existing) {
      await prisma.messageTemplate.create({
        data: {
          ...template,
          createdById: admin.id,
          isActive: true,
        },
      });
    }
  }

  await prisma.appSetting.upsert({
    where: { key: 'business' },
    create: {
      key: 'business',
      value: {
        timezone: process.env.BUSINESS_TIMEZONE ?? 'Africa/Casablanca',
        hoursStart: '09:00',
        hoursEnd: '18:00',
        days: [1, 2, 3, 4, 5],
        afterHoursAutoReply: false,
        afterHoursMessage:
          'Thanks for your message. We are currently closed and will reply during business hours.',
        companyName: process.env.COMPANY_NAME ?? 'Synet',
      },
    },
    update: {},
  });

  await prisma.appSetting.upsert({
    where: { key: 'automation' },
    create: {
      key: 'automation',
      value: {
        autoContactedOnReply: false,
        autoAssignEnabled: false,
      },
    },
    update: {},
  });

  console.log(`Admin user ready: ${email}`);
  console.log(`Seeded ${DEFAULT_LABELS.length} labels and ${DEFAULT_TEMPLATES.length} templates`);
};

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
