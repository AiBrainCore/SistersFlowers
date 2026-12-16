import { prisma } from "@/lib/db";
import {
  isB2bInterestKey,
  type B2bInterestKey,
} from "@/lib/b2b/types";

export async function setContactInterests(input: {
  contactId: string;
  interests: B2bInterestKey[];
}) {
  const keys = [...new Set(input.interests.filter(isB2bInterestKey))];
  await prisma.$transaction([
    prisma.b2bContactInterest.deleteMany({
      where: {
        contactId: input.contactId,
        interestKey: { notIn: keys },
      },
    }),
    ...keys.map((interestKey) =>
      prisma.b2bContactInterest.upsert({
        where: {
          contactId_interestKey: {
            contactId: input.contactId,
            interestKey,
          },
        },
        create: { contactId: input.contactId, interestKey },
        update: {},
      }),
    ),
  ]);
  return prisma.b2bContactInterest.findMany({
    where: { contactId: input.contactId },
    orderBy: { interestKey: "asc" },
  });
}
