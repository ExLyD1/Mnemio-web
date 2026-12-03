import type { Money, Subscription } from '@/types/billing';

const CARD_BRANDS: Record<string, string> = {
    visa: 'Visa',
    mastercard: 'Mastercard',
    american_express: 'American Express',
    amex: 'American Express',
    discover: 'Discover',
    jcb: 'JCB',
    maestro: 'Maestro',
    union_pay: 'UnionPay',
    diners_club: 'Diners Club',
};

/** "Visa •••• 4242", or '' when no card is on file. Paddle sends lowercase brand keys. */
export const formatCard = (method: Subscription['paymentMethod'] | undefined): string => {
    if (!method) {
        return '';
    }
    const key = method.brand.toLowerCase();
    const name = CARD_BRANDS[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
    return `${name} •••• ${method.last4}`;
};

export const formatMoney = (money: Money | null | undefined, locale: string): string => {
    if (!money || !Number.isFinite(money.amount) || !money.currency) {
        return '—';
    }
    try {
        return new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: money.currency,
        }).format(money.amount);
    } catch {
        return '—';
    }
};
export const formatDate = (date: string | null | undefined, locale: string): string => {
    if (!date || !Number.isFinite(Date.parse(date))) {
        return '—';
    }
    return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(new Date(date));
};
/** PricePreview uses minor units; checkout events and our backend use major units. */
export const fromMinorUnits = (amount: string, currency: string): number =>
    Number(amount) /
    10 **
        (new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
            .maximumFractionDigits ?? 2);

/** "in 3 hours" / "tomorrow" for a future ISO date; '' when missing. */
export const formatRelativeDue = (date: string | null | undefined, locale: string): string => {
    if (!date) {
        return '';
    }
    const minutes = Math.max(1, Math.ceil((Date.parse(date) - Date.now()) / 60000));
    const [amount, unit] =
        minutes < 60
            ? ([minutes, 'minute'] as const)
            : minutes < 1440
              ? ([Math.ceil(minutes / 60), 'hour'] as const)
              : ([Math.ceil(minutes / 1440), 'day'] as const);
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(amount, unit);
};
