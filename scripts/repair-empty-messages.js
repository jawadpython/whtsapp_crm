import { prisma } from '../src/utils/prisma.js';
import { isPlaceholderMediaBody } from '../src/utils/whatsappMessageContent.js';

const deleted = await prisma.message.deleteMany({
  where: {
    mediaType: null,
    mediaUrl: null,
    OR: [{ body: null }, { body: '' }],
  },
});

console.log(`Removed ${deleted.count} empty ghost messages`);

const placeholderMessages = await prisma.message.findMany({
  where: {
    mediaUrl: { not: null },
    body: { startsWith: '[' },
  },
  select: { id: true, body: true },
});

let clearedPlaceholders = 0;

for (const message of placeholderMessages) {
  if (isPlaceholderMediaBody(message.body)) {
    await prisma.message.update({
      where: { id: message.id },
      data: { body: null },
    });
    clearedPlaceholders += 1;
  }
}

console.log(`Cleared ${clearedPlaceholders} media placeholder labels`);

await prisma.$disconnect();
