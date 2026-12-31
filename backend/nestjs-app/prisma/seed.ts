import { PrismaClient } from '../generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  // Create roles
  const adminRole = await prisma.role.upsert({
    where: { name: 'ADMIN' },
    update: {},
    create: {
      name: 'ADMIN',
      description: 'Platform administrator',
    },
  });

  const userRole = await prisma.role.upsert({
    where: { name: 'USER' },
    update: {},
    create: {
      name: 'USER',
      description: 'Regular platform user',
    },
  });

  // Create permissions
  const permissions = [
    { key: 'users.manage', description: 'Manage platform users' },
    { key: 'providers.manage', description: 'Manage AI providers' },
    { key: 'models.manage', description: 'Manage AI models' },
    { key: 'conversations.create', description: 'Create conversations' },
    { key: 'conversations.read', description: 'Read conversations' },
    { key: 'usage.read', description: 'View usage information' },
  ];

  for (const permission of permissions) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: {},
      create: permission,
    });
  }

  console.log('Roles and permissions seeded successfully');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });