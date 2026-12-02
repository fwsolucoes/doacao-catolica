import type { GetDonorHealthUseCase } from "~/app/useCases/donorHealth/getDonorHealthUseCase";
import { HttpAdapter } from "~/infra/adapters/httpAdapter";
import { SchemaValidatorAdapter } from "~/infra/adapters/schemaValidatorAdapter";
import { donorHealthQuerySchema } from "~/infra/schemas/internal/donorHealth";
import type { RouteDTO } from "~/main/types/route";

class GetDonorHealthController {
  constructor(private useCase: GetDonorHealthUseCase) {}

  async handle(route: RouteDTO) {
    const { campaignId } = route.params;
    if (!campaignId) throw HttpAdapter.badRequest("campaignId is required");

    const query = new SchemaValidatorAdapter(donorHealthQuerySchema).validate(
      route.query,
    );

    return await this.useCase.execute({
      accountReference: campaignId,
      months: query.months,
      lapseMonths: query.lapse_months,
    });
  }
}

export { GetDonorHealthController };
