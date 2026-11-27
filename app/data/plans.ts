import { useRuntimeConfig } from '#imports';
import type { BillingPlan } from '@/types/billing';

/**
 * The Mnemio plan catalog — the one place to edit plans and features.
 *
 * Mnemio sells a single paid plan (Premium) alongside a free tier, so this is a
 * two-entry list, not the three-tier shape Paddle's starter kit assumes. `Free`
 * never reaches checkout.
 *
 * Premium's Paddle price IDs come from env (`NUXT_PUBLIC_PADDLE_PRICE_*`), not
 * from here: they are environment-scoped (a sandbox `pri_...` does not exist in
 * production), so local dev uses sandbox IDs and production uses live ones.
 *
 * Feature labels are i18n keys resolved through `useT()`, not literal copy — see
 * `pricing.features.*` in `app/i18n/{en,uk}.json`.
 */
export interface Plan {
    /** Stable internal id. `premium` mirrors `UserPlan` in `@/types/billing`. */
    id: 'free' | 'premium';
    /** i18n key for the plan name. */
    nameKey: string;
    /** Feature rows. `included: false` renders a struck-through/dimmed row. */
    features: { key: string; included: boolean }[];
    /** Renders the emphasised, brand-bordered card. */
    featured: boolean;
}

export const PLANS: Plan[] = [
    {
        id: 'free',
        nameKey: 'pricing.freePlanName',
        featured: false,
        features: [
            { key: 'pricing.features.srs', included: true },
            { key: 'pricing.features.decksUnlimited', included: true },
            { key: 'pricing.features.aiLimited', included: true },
            { key: 'pricing.features.aiUnlimited', included: false },
            { key: 'pricing.features.advancedStats', included: false },
            { key: 'pricing.features.prioritySupport', included: false },
        ],
    },
    {
        id: 'premium',
        nameKey: 'pricing.premiumPlanName',
        featured: true,
        features: [
            { key: 'pricing.features.srs', included: true },
            { key: 'pricing.features.decksUnlimited', included: true },
            { key: 'pricing.features.aiUnlimited', included: true },
            { key: 'pricing.features.advancedStats', included: true },
            { key: 'pricing.features.prioritySupport', included: true },
        ],
    },
];

/**
 * Countries where the Paddle price carries a country override (see Paddle price
 * `unit_price_overrides`) AND we show the tax-INCLUSIVE total: the customer sees
 * exactly $6 / $60. Everywhere else we show the price before VAT plus "+ VAT",
 * and the VAT-inclusive total on the pricing page. Must match the overrides set
 * on the Paddle prices. Unknown country: show Paddle's total (what is charged).
 */
export const TAX_INCLUSIVE_COUNTRIES: readonly string[] = ['UA'];

/** Free trial length, in days, configured on both Premium prices in Paddle. */
export const TRIAL_DAYS = 7;

/**
 * Premium price IDs from runtime config ('' when unset). Call it in setup, like
 * any composable, and keep the result.
 */
export const usePremiumPriceIds = (): Record<BillingPlan, string> => {
    const { paddlePriceMonthly, paddlePriceAnnual } = useRuntimeConfig().public;
    return { monthly: paddlePriceMonthly, annual: paddlePriceAnnual };
};
