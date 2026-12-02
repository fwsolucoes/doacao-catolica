import type { DonorHealthSearchParams } from "~/app/search/donorHealthSearchParams";
import type { DonorHealth } from "../entities/donorHealth";

type DonorHealthGatewayDTO = {
  getDonorHealth(
    accountReference: string,
    searchParams: DonorHealthSearchParams,
  ): Promise<DonorHealth>;
};

export type { DonorHealthGatewayDTO };
