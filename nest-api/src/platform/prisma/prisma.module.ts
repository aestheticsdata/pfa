import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Global, Module } from "@nestjs/common";
import { UnitOfWork } from "@shared-kernel/unit-of-work";
import { PrismaService } from "./prisma.service";

@Global()
@Module({
  providers: [PrismaService, PrismaUnitOfWork, { provide: UnitOfWork, useExisting: PrismaUnitOfWork }],
  exports: [PrismaService, PrismaUnitOfWork, UnitOfWork],
})
export class PrismaModule {}
