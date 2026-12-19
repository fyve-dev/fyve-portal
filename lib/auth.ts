import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin, username } from "better-auth/plugins";
import { prisma } from "./prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // No hay registro público: el administrador crea las cuentas.
    disableSignUp: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 días
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      jobTitle: { type: "string", required: false, input: false },
      // input: false es indispensable: nadie puede darse permisos desde /api/auth/update-user.
      canManageProducts: { type: "boolean", required: false, defaultValue: false, input: false },
      canManageSuppliers: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },
  plugins: [
    username({ minUsernameLength: 3, maxUsernameLength: 32 }),
    admin({ defaultRole: "employee", adminRoles: ["admin"] }),
    nextCookies(), // debe ir al final
  ],
});

export type Session = typeof auth.$Infer.Session;
