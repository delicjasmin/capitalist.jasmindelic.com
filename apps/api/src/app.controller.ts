import { Controller, Get, Inject } from "@nestjs/common";
import { AppService } from "./app.service";

@Controller()
export class AppController {
  constructor(
    @Inject(AppService)
    private readonly appService: AppService,
  ) {}

  /** Liveness for load balancers — does not wait on Redis. */
  @Get("health")
  getHealth(): { ok: true } {
    return this.appService.getHealth();
  }
}
