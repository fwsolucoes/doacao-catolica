import { DonorHealthSearchParams } from "~/app/search/donorHealthSearchParams";
import type { DonorHealthGatewayDTO } from "~/domain/gateways/donorHealth";

type InputProps = {
  accountReference: string;
  months: number;
  lapseMonths: number;
};

class GetDonorHealthUseCase {
  constructor(private gateway: DonorHealthGatewayDTO) {}

  async execute(input: InputProps) {
    const searchParams = new DonorHealthSearchParams({
      filter: { months: input.months, lapse_months: input.lapseMonths },
    });

    const report = await this.gateway.getDonorHealth(input.accountReference, searchParams);
    return report.toJson();
  }
}

export { GetDonorHealthUseCase };
