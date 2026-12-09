/** Read-only inventory for the independent permissions and admin-only annulment. No personal data is printed. */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
try {
  const rows = await prisma.moduleAccess.findMany({
    where: { canView: true, user: { role: { not: "admin" } } },
    select: { userId: true, module: { select: { number: true } }, canSubmitForms: true, canUploadDocs: true, canApprove: true },
  });
  const formsWithoutDocuments = rows.filter(r => r.canSubmitForms && !r.canUploadDocs);
  const losingAnnulment = rows.filter(r => r.module.number === "05" && r.canApprove);
  const count = entries => ({ employees: new Set(entries.map(r => r.userId)).size, moduleGrants: entries.length });
  console.log(JSON.stringify({
    note: "Includes active and deactivated employee accounts. Read-only; no rows were changed.",
    formsWithoutDocumentManagement: count(formsWithoutDocuments),
    losingEntryAnnulment: count(losingAnnulment),
  }, null, 2));
} catch (error) {
  console.error("Could not read permission impact:", error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
