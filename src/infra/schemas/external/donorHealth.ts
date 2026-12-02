import { z } from "zod";

const externalDonorHealthMetaSchema = z.object({
  account_id: z.number(),
  account_name: z.string(),
  months: z.number(),
  lapse_months: z.number(),
  /** YYYY-MM */
  current_month: z.string(),
  /** YYYY-MM — meses anteriores vêm zerados */
  data_start_month: z.string().nullable(),
  /** YYYY-MM — antes disso os cancelamentos são estimados */
  cancel_history_reliable_from: z.string().nullable(),
  generated_at: z.string(),
});

const externalDonorHealthSummarySchema = z.object({
  /** YYYY-MM */
  last_closed_month: z.string().nullable(),
  revenue: z.number().nullable(),
  revenue_yoy_pct: z.number().nullable(),
  donors: z.number().nullable(),
  donors_yoy_pct: z.number().nullable(),
  loyal_donors: z.number().nullable(),
  loyal_share_pct: z.number().nullable(),
  new_lapses_last_12m: z.number().nullable(),
  canceled_formal_last_12m: z.number().nullable(),
});

const externalDonorHealthMonthSchema = z.object({
  /** YYYY-MM */
  month: z.string(),
  is_partial: z.boolean(),
  revenue_total: z.number(),
  revenue_by_type: z.object({
    bank_slip: z.number(),
    pix: z.number(),
    credit_card: z.number(),
    automatic_pix: z.number(),
  }),
  donations: z.number(),
  donors: z.number(),
  loyal_donors: z.number().nullable(),
  new_lapses: z.number().nullable(),
  lapses_no_return: z.number().nullable(),
  recovered: z.number().nullable(),
  new_subscriptions: z.number(),
  canceled_subscriptions_history: z.number().nullable(),
  canceled_subscriptions_estimate: z.number().nullable(),
});

const externalDonorHealthSchema = z.object({
  data: z.object({
    meta: externalDonorHealthMetaSchema,
    summary: externalDonorHealthSummarySchema,
    months: z.array(externalDonorHealthMonthSchema),
  }),
});

export { externalDonorHealthSchema };
