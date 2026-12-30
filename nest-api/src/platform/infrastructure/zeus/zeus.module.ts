import { ExternalCalls } from "@infrastructure/zeus/external-calls";
import { Global, Module } from "@nestjs/common";

@Global()
@Module({
  providers: [ExternalCalls],
  exports: [ExternalCalls],
})
export class ZeusModule {}
