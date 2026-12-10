import { ProfileClient } from "@/components/auth/ProfileClient";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function PerfilPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const activeSessionsCount = await prisma.session.count({
    where: {
      userId: user.id,
      expiresAt: { gt: new Date() },
    },
  });

  return (
    <ProfileClient
      user={user}
      initialActiveSessionsCount={activeSessionsCount}
    />
  );
}
