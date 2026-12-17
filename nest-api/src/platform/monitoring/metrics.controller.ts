import { Controller, Get, Res } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Response } from "express";
import { MetricsService } from "./metrics.service";

/**
 * `GET /api/metrics` (IKN-2), Prometheus text format. No session guard — the Iknos collector
 * scrapes 127.0.0.1:6100 directly; the public vhost denies this path at nginx (see DEPLOY.md).
 */
// Not in the OpenAPI document (PFA-314): a scrape target for the Iknos collector, not an API.
@ApiExcludeController()
@Controller("metrics")
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get()
  async metrics(@Res({ passthrough: true }) res: Response): Promise<string> {
    res.setHeader("Content-Type", this.metricsService.contentType);
    return this.metricsService.metricsText();
  }
}
