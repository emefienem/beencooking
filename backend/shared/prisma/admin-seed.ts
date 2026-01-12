// backend/shared/prisma/admin-seed.ts
import bcrypt from "bcrypt";
import { Logger } from "../src/logger/logger";
import { GlobalPrisma } from "../src/database/global-prisma";
import {
  AdminRole,
  Currency,
  SupportedCountry,
  UserRole,
} from "../src/generated/prisma";
async function seedAdminUsers() {
  try {
    Logger.info("Starting admin user seeding...");

    // default super admin (change password immediately after first login)
    const superAdminEmail = "admin@ebinum.com";
    const superAdminPassword = "ChangeMe123!";

    // check if super admin already exists
    const existingSuperAdmin = await GlobalPrisma.globalUser.findUnique({
      where: { email: superAdminEmail },
    });

    const userId = crypto.randomUUID();

    if (!existingSuperAdmin) {
      const hashedPassword = await bcrypt.hash(superAdminPassword, 12);

      await GlobalPrisma.globalUser.create({
        data: {
          id: userId,
          email: superAdminEmail,
          passwordHash: hashedPassword,
          role: UserRole.ADMIN,
          country: SupportedCountry.IT,
          defaultCurrency: Currency.EUR,
          isActive: true,
          emailVerified: true,
          shardKey: userId,
          adminProfile: {
            create: {
              role: AdminRole.SUPER_ADMIN,
              isActive: true,
            },
          },
        },
      });

      Logger.info(`Super admin created: ${superAdminEmail}`);
      Logger.warn(`Default password: ${superAdminPassword}`);
      Logger.warn("CHANGE THIS PASSWORD IMMEDIATELY AFTER FIRST LOGIN!");
    } else {
      Logger.info("Super admin already exists");
    }

    // seed other admin roles
    const adminUsers = [
      {
        email: "risk@ebinum.com",
        password: "RiskOps123!",
        role: AdminRole.RISK_OPS,
      },
      {
        email: "support@ebinum.com",
        password: "Support123!",
        role: AdminRole.SUPPORT,
      },
    ];

    for (const admin of adminUsers) {
      const existingAdmin = await GlobalPrisma.globalUser.findUnique({
        where: { email: admin.email },
      });

      const userId = crypto.randomUUID();
      if (!existingAdmin) {
        const hashedPassword = await bcrypt.hash(admin.password, 12);

        await GlobalPrisma.globalUser.create({
          data: {
            id: userId,
            email: admin.email,
            passwordHash: hashedPassword,
            role: UserRole.ADMIN,
            country: SupportedCountry.IT,
            defaultCurrency: Currency.EUR,
            isActive: true,
            emailVerified: true,
            shardKey: userId,
            adminProfile: {
              create: {
                role: admin.role,
                isActive: true,
              },
            },
          },
        });

        Logger.info(`${admin.role} admin created: ${admin.email}`);
      }
    }

    // seed emergency control record
    const emergencyControl =
      await GlobalPrisma.adminEmergencyControl.findFirst();
    if (!emergencyControl) {
      await GlobalPrisma.adminEmergencyControl.create({
        data: {
          globalDisabled: false,
        },
      });
      Logger.info("Emergency control record created");
    }

    // seed system settings
    const systemSettings = [
      { key: "system:maintenance_mode", value: "false" },
      { key: "system:payments_enabled", value: "true" },
      { key: "system:risk_engine_enabled", value: "true" },
      { key: "system:webhooks_enabled", value: "true" },
    ];

    for (const setting of systemSettings) {
      await GlobalPrisma.systemSetting.upsert({
        where: { key: setting.key },
        update: { value: setting.value },
        create: { key: setting.key, value: setting.value },
      });
    }

    Logger.info("System settings seeded");

    // seed initial IP allowlist (empty by default)
    const allowlistCount = await GlobalPrisma.adminIPAllowlist.count();
    if (allowlistCount === 0) {
      Logger.info("IP allowlist initialized (empty)");
    }

    Logger.info("Admin seeding completed successfully");
  } catch (error: any) {
    Logger.error("Admin seeding failed:", error);
    throw error;
  } finally {
    await GlobalPrisma.$disconnect();
  }
}

// run the seed function
seedAdminUsers()
  .then(() => {
    Logger.info("Admin seeding completed");
    process.exit(0);
  })
  .catch((error) => {
    Logger.error("Admin seeding failed:", error);
    process.exit(1);
  });
