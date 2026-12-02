import { SearchParams } from "../shared/searchParams";

type Filter = {
  start_date?: string;
  end_date?: string;
  /** Paginação padrão do Laravel — `toExternal` geraria `pagesize` */
  per_page?: number;
};

class TransferSearchParams extends SearchParams<Filter> {}

export { TransferSearchParams };
