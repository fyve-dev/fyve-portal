/**
 * Seed: crea los 20 módulos y el primer administrador.
 * Uso: npx prisma db seed   (lee SEED_ADMIN_USERNAME / SEED_ADMIN_PASSWORD de .env)
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { MODULES, moduleSlug } from "../lib/modules";

const prisma = new PrismaClient();

async function main() {
  for (const [i, m] of MODULES.entries()) {
    await prisma.module.upsert({
      where: { number: m.number },
      update: { name: m.name, order: i + 1 },
      create: { number: m.number, name: m.name, slug: moduleSlug(m.number, m.name), order: i + 1 },
    });
  }
  console.log(`✔ ${MODULES.length} módulos`);

  const username = process.env.SEED_ADMIN_USERNAME?.toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!username || !password) {
    console.log("· SEED_ADMIN_USERNAME / SEED_ADMIN_PASSWORD no definidos; se omite el admin");
    return;
  }
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    console.log(`· El usuario "${username}" ya existe`);
    return;
  }
  const id = randomUUID();
  await prisma.user.create({
    data: {
      id,
      name: "Administrador",
      email: `${username}@usuarios.fyve.local`,
      username,
      displayUsername: username,
      role: "admin",
      emailVerified: true,
      accounts: {
        create: {
          id: randomUUID(),
          accountId: id,
          providerId: "credential",
          password: await hashPassword(password),
        },
      },
    },
  });
  console.log(`✔ Administrador "${username}" creado`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
