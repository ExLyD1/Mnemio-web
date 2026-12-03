/**
 * Mnemio analytics event contract — the single source of truth for event names,
 * property shapes, and user-profile props. See docs/analytics-strategy.md (what/why)
 * and docs/analytics-implementation-plan.md (how).
 *
 * This module is shared in spirit with the backend (separate repo). Until the
 * distribution mechanism is decided (private npm pkg vs submodule — see plan
 * blocker #1), the backend keeps a byte-identical copy. Property names are
 * snake_case and enum values are fixed HERE and nowhere else, so client and
 * server can never drift.
 *
 * Rule: components/stores never import an analytics SDK — they call useAnalytics()
 * (client) which is typed against this union.
 */

import type { CancelReason } from '@/types/billing';
import type { Subject } from '@/utils/subjects';

export type Plan = 'free' | 'trial' | 'premium';
export type StudyModeProp = 'flashcard' | 'multiple_choice' | 'srs';
export type AiFeature = 'generate_deck' | 'enrich_words' | 'suggestion' | 'deck_from_image';
export type Grade = 'again' | 'hard' | 'good' | 'easy';
export type GradeCounts = Partial<Record<Grade, number>>;
export type CreationSource =
    'manual' | 'ai_generated' | 'ai_from_image' | 'ai_chat' | 'anki_import' | 'imported' | 'copied';
export type OnboardingStepProps = { step_name: string; step_index: number; total_steps: number };
export type BillingPlanProp = 'monthly' | 'annual';
export type PaywallContext = 'ai_budget' | 'feature';

/**
 * The discriminated union of every tracked event. `props` is exactly what the
 * call-site must pass; super-props (plan, locale, platform, attribution) are
 * merged automatically by the client and must never be hand-set here.
 */
export type AnalyticsEvent =
    | { name: 'cancel_flow_started'; props: Record<string, never> }
    | { name: 'cancel_reason_selected'; props: { reason: CancelReason } }
    | { name: 'cancel_flow_abandoned'; props: { step: number } }
    | { name: 'pause_offered'; props: Record<string, never> }
    | { name: 'subscription_paused'; props: { months: number } }
    | { name: 'subscription_resumed'; props: { from: 'cancelled' | 'paused' } }
    | { name: 'plan_change_previewed'; props: { to: BillingPlanProp; when: 'now' | 'renewal' } }
    | { name: 'plan_changed'; props: { to: BillingPlanProp; when: 'now' | 'renewal' } }
    | { name: 'payment_method_updated'; props: { context: string } }
    | { name: 'invoice_downloaded'; props: Record<string, never> }
    | { name: 'checkout_payment_failed'; props: { code: string } }
    | { name: 'appearance_changed'; props: { setting: 'mascot' | 'palette'; value: string } }
    // ── Lifecycle / acquisition ───────────────────────────────────────────────
    | { name: 'app_opened'; props: { is_authenticated: boolean; entry_path: string } }
    | { name: 'signup_started'; props: { method: 'email' | 'google'; entry_point: string } }
    // Landing (H3): CTA clicks and the try-before-signup demo.
    | {
          name: 'landing_cta_clicked';
          props: {
              cta: 'get_started' | 'demo_signup' | 'goal';
              section: 'hero' | 'final' | 'demo';
          };
      }
    | {
          name: 'demo_card_answered';
          props: { position: number; card_count: number; good: boolean; section: 'hero' | 'demo' };
      }
    | { name: 'demo_completed'; props: { score: number; section: 'hero' | 'demo' } }
    | { name: 'login_started'; props: { method: 'email' | 'google'; entry_point: string } }
    // A sign-in/up that ended on /auth/oauth/error (reason = server code).
    | { name: 'signup_failed'; props: { reason: string; in_app_browser: string } }
    | { name: 'in_app_browser_banner_shown'; props: { app: string } }
    | {
          name: 'in_app_browser_escape';
          props: { app: string; action: 'open_browser' | 'copy_link' };
      }
    | {
          name: 'email_verification_failed';
          props: { error_code: string };
      }
    // ── Onboarding ────────────────────────────────────────────────────────────
    // Profile setup (/onboarding page: name, username, avatar, goals).
    | { name: 'profile_setup_completed'; props: { interests_count: number; goal: string } }
    // "How it works" slides on the dashboard (first run only).
    | { name: 'onboarding_step_viewed'; props: OnboardingStepProps }
    | { name: 'onboarding_step_completed'; props: OnboardingStepProps }
    | { name: 'onboarding_skipped'; props: OnboardingStepProps }
    | { name: 'onboarding_completed'; props: { cta: 'create_deck' | 'dashboard' } }
    // /onboarding: "What are you learning?" (asked there, or carried over from the landing page).
    | {
          name: 'learning_goal_selected';
          props: { subject: Subject; source: 'onboarding' | 'landing' };
      }
    | {
          name: 'onboarding_start_chosen';
          props: {
              choice: 'starter_deck' | 'ai_deck' | 'skip';
              subject: Subject | 'none';
              deck_id?: string;
          };
      }
    // A request behind useAsync failed. `expected` = normal-use outcome (filter it off failure
    // charts); `message` only for VALIDATION_ERROR/UNKNOWN, whose text never echoes user input.
    | {
          name: 'api_error';
          props: {
              error_code: string;
              screen: string;
              expected: boolean;
              status?: number;
              endpoint?: string;
              message?: string;
          };
      }
    // ── Content creation ──────────────────────────────────────────────────────
    | {
          name: 'deck_created';
          props: {
              deck_id: string;
              creation_source: CreationSource;
              card_count: number;
              source_language?: string;
              target_language?: string;
              /** Omitted where the client can't know it; first_value_reached is exact. */
              is_first_deck?: boolean;
              is_public: boolean;
              /** The subject the server stored (spec 002). */
              subject?: Subject;
          };
      }
    | {
          name: 'deck_copied_from_discover';
          props: { deck_id: string; viewer_authenticated: boolean; entry_point: string };
      }
    | {
          name: 'card_added';
          props: {
              deck_id: string;
              method: 'manual' | 'ai' | 'ai_enriched' | 'bulk';
              count: number;
          };
      }
    // ── Study / engagement ────────────────────────────────────────────────────
    | {
          name: 'study_session_started';
          props: { study_mode: StudyModeProp; deck_id: string; card_count: number };
      }
    | {
          name: 'study_card_answered';
          props: {
              study_mode: StudyModeProp;
              deck_id: string;
              correct: boolean;
              grade?: Grade;
              /** 1-based answer number in this round, and the round's size. */
              position?: number;
              card_count?: number;
              srs?: boolean;
          };
      }
    // H1: "Learn the first 5" on a freshly created deck.
    | { name: 'first_round_offer_clicked'; props: { deck_id: string; card_count: number } }
    | { name: 'first_round_offer_shown'; props: { deck_id: string } }
    | {
          name: 'study_session_abandoned';
          props: {
              study_mode: StudyModeProp;
              deck_id: string;
              cards_reviewed: number;
              duration_sec: number;
          };
      }
    | {
          name: 'review_due_cleared';
          props: {
              cards_reviewed: number;
              // Which /review scope was cleared, and how many decks it touched.
              scope?: 'all' | 'single' | 'multi';
              deck_count?: number;
          };
      }
    | {
          // A review started from the /review hub.
          name: 'practice_decks_selected';
          props: {
              selection_mode: 'single' | 'multi' | 'all';
              deck_count: number;
              card_count: number;
              order?: 'mixed' | 'by_deck';
          };
      }
    // "Remove from Practice" on the /review hub (resets the deck's SRS progress).
    | { name: 'practice_deck_removed'; props: { deck_id: string } }
    | {
          // A library tab / subject / language chip changed (spec 002).
          name: 'library_filter_changed';
          props: {
              scope: 'all' | 'my' | 'learning';
              subject: Subject | null;
              lang: string | null;
          };
      }
    | {
          name: 'card_suggestion_accepted';
          props: { kind: 'completion' | 'translation'; source: string };
      }
    | { name: 'study_front_side_changed'; props: { front_side: 'term' | 'definition' | 'random' } }
    // ── AI features ───────────────────────────────────────────────────────────
    | { name: 'ai_feature_viewed'; props: { ai_feature: AiFeature; context: string } }
    | { name: 'ai_feature_started'; props: { ai_feature: AiFeature; context: string } }
    | {
          name: 'ai_feature_completed';
          props: {
              ai_feature: AiFeature;
              context: string;
              result_size: number;
              duration_ms: number;
              accepted?: boolean;
          };
      }
    // ── Monetization (client side of the funnel) ──────────────────────────────
    | {
          name: 'paywall_viewed';
          props: { trigger_context: PaywallContext; ai_feature?: string; cap_per_day?: number };
      }
    | { name: 'paywall_dismissed'; props: { trigger_context: PaywallContext } }
    | {
          name: 'checkout_started';
          props: { billing_plan: BillingPlanProp; trigger_context?: string };
      }
    | { name: 'checkout_abandoned'; props: { billing_plan?: BillingPlanProp } }
    | { name: 'billing_portal_opened'; props: Record<string, never> }
    // ── Retention loops ───────────────────────────────────────────────────────
    | { name: 'streak_extended'; props: { streak_length: number } }
    | { name: 'streak_broken'; props: { previous_length: number } }
    | { name: 'daily_goal_reached'; props: { goal: number } }
    | { name: 'weekly_goal_reached'; props: { goal: number } }
    // ── Server-fired (backend repo; defined here so the union is shared) ───────
    | { name: 'account_created'; props: { method: 'email' | 'google' } }
    | { name: 'login_completed'; props: { method: 'email' | 'google' } }
    | {
          name: 'study_session_completed';
          props: {
              study_mode: string;
              deck_id: string;
              cards_count: number;
              correct_count: number;
              duration_sec: number;
              srs_enabled: boolean;
              is_review_run: boolean;
          };
      }
    | { name: 'achievement_unlocked'; props: { achievement_key: string } }
    | {
          name: 'first_value_reached';
          props: { milestone: 'first_deck' | 'first_session' | 'first_review' };
      }
    | {
          name: 'ai_cap_reached';
          props: { ai_feature: AiFeature; cap_per_day: number };
      }
    | {
          name: 'subscription_started';
          props: {
              billing_plan: BillingPlanProp;
              status: 'trialing' | 'active';
              price: number;
              trigger_context?: string;
          };
      }
    | { name: 'trial_started'; props: { billing_plan: BillingPlanProp } }
    | { name: 'trial_converted'; props: { billing_plan: BillingPlanProp; price: number } }
    | { name: 'subscription_renewed'; props: { billing_plan: BillingPlanProp; price: number } }
    | {
          name: 'subscription_canceled';
          props: { billing_plan: BillingPlanProp; reason?: string };
      };

export type EventName = AnalyticsEvent['name'];

/** The props object required for a given event name. */
export type PropsFor<N extends EventName> = Extract<AnalyticsEvent, { name: N }>['props'];

/**
 * Mixpanel `$set` allowlist — user-level profile props. NO PII: never email,
 * name, or raw card content. A dev assertion in useAnalytics warns if an
 * unknown key is set.
 */
export interface UserProps {
    plan: Plan;
    signup_date?: string;
    app_locale?: string;
    native_language?: string;
    learning_language?: string;
    daily_goal_tier?: string;
    lifetime_decks_created?: number;
    current_streak?: number;
    is_ever_paid?: boolean;
}

/** Allowlisted user-prop keys, used for the dev-time PII guard. */
export const USER_PROP_KEYS: ReadonlyArray<keyof UserProps> = [
    'plan',
    'signup_date',
    'app_locale',
    'native_language',
    'learning_language',
    'daily_goal_tier',
    'lifetime_decks_created',
    'current_streak',
    'is_ever_paid',
];

/**
 * The small set of conversion events mirrored to GA4 (acquisition only).
 * Mixpanel stays the product source of truth.
 */
export const GA4_CONVERSION_EVENTS: ReadonlySet<EventName> = new Set([
    // FE-fired only: server events (account_created, subscription_started) never
    // pass through here, so listing them did nothing.
    'signup_started',
    'onboarding_completed',
    'checkout_started',
]);
