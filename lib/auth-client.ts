import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";

// Solo inicio y cierre de sesión. La gestión de usuarios usa server actions (lib/users-actions.ts).
export const authClient = createAuthClient({
  plugins: [usernameClient()],
});
