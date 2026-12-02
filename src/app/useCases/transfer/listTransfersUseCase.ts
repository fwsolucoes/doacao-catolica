import { TransferSearchParams } from "~/app/search/transferSearchParams";
import type { TransferGatewayDTO } from "~/domain/gateways/transfer";

const PAGE_LIMIT = 10;

type InputProps = {
  campaignPublicId: string;
  startDate?: string;
  endDate?: string;
  page?: number;
};

class ListTransfersUseCase {
  constructor(private gateway: TransferGatewayDTO) {}

  async execute(input: InputProps) {
    const { campaignPublicId, startDate, endDate, page } = input;

    const searchParams = new TransferSearchParams({
      page,
      filter: {
        start_date: startDate,
        end_date: endDate,
        per_page: PAGE_LIMIT,
      },
    });

    const result = await this.gateway.listTransfers(
      campaignPublicId,
      searchParams,
    );

    return result.toJson();
  }
}

export { ListTransfersUseCase };
