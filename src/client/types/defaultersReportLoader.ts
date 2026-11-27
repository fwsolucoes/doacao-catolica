import type { DefaultingDonorsJson } from "~/domain/entities/defaultingDonors";

type DefaultersReportLoader = {
  defaultingDonors: DefaultingDonorsJson;
  months: number;
  campaigns?: { id: string; name: string }[];
  canViewFinancial: boolean;
  canExportFinancial: boolean;
};

export type { DefaultersReportLoader };
