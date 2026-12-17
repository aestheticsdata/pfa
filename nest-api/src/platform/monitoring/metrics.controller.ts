import { Controller, Get, Res, UseGuards } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Response } from "express";
import { LoopbackOnlyGuard } from "./loopback-only.guard";
import { MetricsService } from "./metrics.service";

/**
 * `GET /api/metrics` (IKN-2), Prometheus text format. No session guard — the Iknos collector
 * scrapes 127.0.0.1:6100 directly. Refused twice to everyone else: the vhost denies the path
 * (PFA-315, DEPLOY.md), and LoopbackOnlyGuard answers 404 to anything nginx forwarded (PFA-316).
 */
// Not in the OpenAPI document (PFA-314): a scrape target for the Iknos collector, not an API.
@ApiExcludeController()
@Controller("metrics")
@UseGuards(LoopbackOnlyGuard)
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get()
  async metrics(@Res({ passthrough: true }) res: Response): Promise<string> {
    res.setHeader("Content-Type", this.metricsService.contentType);
    return this.metricsService.metricsText();
  }
}
