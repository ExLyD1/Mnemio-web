<template>
    <section
        class="mx-auto max-w-5xl px-4 py-8 transition-[margin] duration-300 sm:px-10"
        :class="aiOpen ? 'lg:mr-[360px]' : ''"
    >
        <NuxtLink
            to="/decks"
            class="mb-5 flex w-fit items-center gap-1.5 text-small text-cream-dim transition-colors hover:text-cream"
        >
            <ArrowLeft class="size-4" /> {{ t('deck.backToDecks') }}
        </NuxtLink>

        <SharedPageLoader v-if="loading && !ready" />

        <div v-else-if="ready && store.deck" class="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            <div class="min-w-0 flex flex-col gap-5">
                <div class="relative">
                    <SharedCoverArt :swatch="swatch" class="p-6">
                        <div class="relative flex flex-col gap-[18px]">
                            <div class="flex items-start justify-between gap-3">
                                <div class="min-w-0">
                                    <p class="text-eyebrow uppercase text-on-color/70">
                                        {{ eyebrow }}
                                    </p>
                                    <SharedPill
                                        v-if="store.deck.importedFrom === 'anki'"
                                        tone="on-plum"
                                        class="mt-2"
                                        >{{ t('deck.fromAnki') }}</SharedPill
                                    >
                                    <h1
                                        class="mt-1 break-words font-display text-h1 leading-[1.1] text-on-color"
                                    >
                                        {{ store.deck.title }}
                                    </h1>
                                    <!-- words → definitions. The bare "UK → EN"
                                     reads as a direction with no stated subject,
                                     so QA reported it backwards; the title spells
                                     out which side is which. -->
                                    <p class="mt-1 text-small text-on-color/80" :title="langHint">
                                        {{ displayLangCode(store.deck.targetLanguage) }} →
                                        {{ displayLangCode(store.deck.sourceLanguage) }}
                                    </p>
                                </div>
                            </div>
                            <div class="flex flex-wrap gap-2.5">
                                <UiButton
                                    variant="on-cover"
                                    :disabled="!store.deck.cards.length"
                                    :title="t('deck.studyNowHint')"
                                    @click="navigateTo(`/study/${id}`)"
                                >
                                    {{ t('deck.studyNow') }}
                                </UiButton>
                                <UiButton
                                    v-if="deckStat.due > 0"
                                    variant="on-cover-ghost"
                                    :title="t('review.reviewDueHint')"
                                    @click="navigateTo({ path: '/review', query: { decks: id } })"
                                >
                                    {{
                                        t('review.reviewDueShortcut').replace(
                                            '{n}',
                                            String(deckStat.due),
                                        )
                                    }}
                                </UiButton>
                                <UiButton
                                    v-if="!isOwner"
                                    variant="on-cover-ghost"
                                    :title="t('deck.copyToLibrary')"
                                    @click="onCopy"
                                >
                                    <BookCopy class="size-4" /> {{ t('deck.copyToLibrary') }}
                                </UiButton>
                                <UiButton
                                    variant="on-cover-ghost"
                                    :title="t('deck.share')"
                                    @click="onShare"
                                >
                                    <Share2 class="size-4" /> {{ t('deck.share') }}
                                </UiButton>
                            </div>
                        </div>
                    </SharedCoverArt>
                    <div v-if="isOwner" class="absolute right-4 top-4">
                        <UiDropdownMenu :items="menuItems" align="right" @select="onMenuSelect">
                            <template #trigger="{ toggle }">
                                <button
                                    type="button"
                                    class="grid size-9 place-items-center rounded-full bg-veil/20 text-on-color backdrop-blur transition-colors hover:bg-veil/35"
                                    :aria-label="t('deck.menuAria')"
                                    @click="toggle"
                                >
                                    <MoreVertical class="size-4" />
                                </button>
                            </template>
                        </UiDropdownMenu>
                    </div>
                </div>

                <div
                    class="flex flex-wrap gap-x-7 gap-y-1.5 rounded-2xl border border-line bg-bg-surface px-[22px] py-3.5"
                >
                    <button
                        v-for="chip in statChips"
                        :key="chip.key"
                        type="button"
                        class="flex items-baseline gap-1.5 transition-opacity hover:opacity-80 active:scale-95"
                        :aria-pressed="filter === chip.key"
                        @click="filter = chip.key"
                    >
                        <span class="font-display text-h2 leading-none text-cream">{{
                            chip.count
                        }}</span>
                        <span
                            class="flex items-center gap-1.5 text-small transition-colors"
                            :class="
                                filter === chip.key
                                    ? 'text-brand-bright underline underline-offset-2'
                                    : 'text-brand-muted'
                            "
                        >
                            <span
                                v-if="chip.dot"
                                :class="['size-2.5 rounded-full', chip.dot]"
                                aria-hidden="true"
                            />
                            {{ chip.label }}
                        </span>
                    </button>
                </div>

                <div class="rounded-[20px] border border-line bg-bg-surface p-2">
                    <template v-if="store.deck.cards.length">
                        <div class="p-2">
                            <UiInputSearch
                                v-model="search"
                                variant="dark"
                                :placeholder="t('deck.cardSearchPlaceholder')"
                                class="border border-line"
                            />
                        </div>

                        <div class="sm:max-h-[420px] sm:overflow-y-auto">
                            <SharedCardRow
                                v-for="(card, i) in visibleCards"
                                :key="card.id"
                                :index="i + 1"
                                :card="card"
                                :state="cardState(card)"
                                :readonly="!isOwner"
                                @edit="openEdit"
                                @delete="askDeleteCard"
                            />
                            <div
                                v-if="!filteredCards.length"
                                class="px-4 py-10 text-center text-body text-brand-muted"
                            >
                                {{ t('deck.noCardsMatch') }}
                            </div>
                            <div
                                v-else-if="filteredCards.length > visibleCardCount"
                                class="flex justify-center py-3"
                            >
                                <button
                                    type="button"
                                    class="text-small text-brand-muted hover:text-cream"
                                    @click="visibleCardCount += CARD_PAGE"
                                >
                                    {{ t('common.loadMore') }}
                                    ({{ filteredCards.length - visibleCardCount }}
                                    {{ t('deck.statTotal').toLowerCase() }})
                                </button>
                            </div>
                        </div>
                    </template>

                    <div v-else class="px-4 py-10 text-center text-body text-brand-muted">
                        {{ t('card.emptyTitle') }}.
                        <NuxtLink
                            v-if="isOwner"
                            :to="`/decks/${id}/cards/add`"
                            class="text-lavender hover:underline"
                        >
                            {{ t('deck.addFirstCard') }}
                        </NuxtLink>
                    </div>
                </div>
            </div>

            <aside class="flex flex-col gap-4 self-start lg:sticky lg:top-6">
                <div class="rounded-[20px] border border-line bg-bg-surface-2 p-6">
                    <div class="grid place-items-center">
                        <SharedProgressRing
                            :pct="deckStat.masteredPct"
                            :label="t('deck.statMastered')"
                        />
                    </div>
                    <div class="mt-4 w-full border-t border-line pt-4">
                        <SharedBreakdownBar :segments="breakdownSegments" />
                    </div>
                </div>

                <div
                    class="flex flex-col gap-3 rounded-[20px] border border-line bg-mimi-ambient p-[18px]"
                >
                    <SharedMimi pose="point" :message="coachTip" placement="left" :size="64" />
                </div>

                <!-- Owner: authoring controls. Non-owner viewing a public deck: copy CTA. -->
                <div v-if="isOwner" class="flex flex-col gap-2">
                    <!-- Opens the chat with THIS deck attached — the only way
                     Mimi can append to a specific deck. -->
                    <UiButton variant="ghost" @click="navigateTo(`/ai?deckId=${id}`)">
                        <MessageCircle class="size-4" /> {{ t('deck.askMimi') }}
                    </UiButton>
                    <UiButton variant="ghost" @click="aiOpen = true">
                        <Sparkles class="size-4" /> {{ t('ai.launchAppend') }}
                    </UiButton>
                    <UiButton variant="primary" @click="navigateTo(`/decks/${id}/cards/add`)">
                        {{ t('card.addCards') }}
                    </UiButton>
                </div>

                <div
                    v-else
                    class="flex flex-col gap-3 rounded-[20px] border border-line bg-bg-surface p-[18px]"
                >
                    <p class="text-eyebrow uppercase text-brand-muted">
                        {{ t('deck.sharedDeck') }}
                    </p>
                    <p class="text-small text-cream-dim">{{ t('deck.sharedDeckNote') }}</p>
                    <UiButton variant="primary" @click="onCopy">
                        <BookCopy class="size-4" /> {{ t('deck.copyToLibrary') }}
                    </UiButton>
                </div>
            </aside>
        </div>

        <UiEmptyState
            v-else
            :title="isNotFound ? t('deck.notFoundTitle') : t('deck.loadErrorTitle')"
            :message="isNotFound ? t('deck.notFoundMessage') : (loadError?.message ?? '')"
        >
            <template #action>
                <UiButton v-if="!isNotFound" variant="primary" @click="load">
                    {{ t('common.retry') }}
                </UiButton>
                <UiButton :variant="isNotFound ? 'primary' : 'ghost'" @click="navigateTo('/decks')">
                    {{ t('deck.backToDecks') }}
                </UiButton>
            </template>
        </UiEmptyState>

        <UiConfirmDialog
            v-model="confirmOpen"
            :title="t('deck.deleteTitle')"
            :message="t('deck.deleteMessage')"
            :confirm-label="t('deck.delete')"
            destructive
            :loading="remove.loading.value"
            @confirm="onConfirmDelete"
        />

        <UiModal v-model="editOpen" :title="t('card.edit')">
            <div class="flex flex-col gap-4">
                <CardTermSuggestInput
                    v-model="editWord"
                    :lang="store.deck?.targetLanguage ?? 'en'"
                    :existing-words="existingWords"
                    source="card_edit"
                >
                    <template #default="{ value, onInput, onKeydown, onBlur, ariaExpanded }">
                        <UiInputField
                            :model-value="value"
                            :label="t('card.word')"
                            :aria-expanded="ariaExpanded"
                            aria-haspopup="listbox"
                            aria-autocomplete="list"
                            autocomplete="off"
                            autocapitalize="off"
                            spellcheck="false"
                            @input="onInput"
                            @keydown="onKeydown"
                            @blur="onBlur"
                        />
                    </template>
                </CardTermSuggestInput>
                <UiTextarea v-model="editDefinition" :label="t('card.definition')" :rows="3" />
                <CardTranslationSuggestion
                    :term="editWord"
                    :from="store.deck?.targetLanguage ?? 'en'"
                    :to="store.deck?.sourceLanguage ?? 'en'"
                    :definition-empty="editDefinition.trim().length === 0"
                    source="card_edit"
                    @accept="editDefinition = $event"
                />
                <UiInputField v-model="editPhonetic" :label="t('card.phonetic')" />
            </div>
            <template #footer>
                <UiButton variant="ghost" @click="editOpen = false">{{
                    t('common.cancel')
                }}</UiButton>
                <UiButton
                    variant="primary"
                    :disabled="
                        updateCard.loading.value || !editWord.trim() || !editDefinition.trim()
                    "
                    @click="saveEdit"
                >
                    <UiSpinner v-if="updateCard.loading.value" size="sm" class="mr-2" />
                    {{ t('common.save') }}
                </UiButton>
            </template>
        </UiModal>

        <UiConfirmDialog
            v-model="cardConfirmOpen"
            :title="t('card.deleteTitle')"
            :message="t('card.deleteMessage')"
            :confirm-label="t('card.delete')"
            destructive
            :loading="deleteCard.loading.value"
            @confirm="confirmDeleteCard"
        />

        <AiImportPanel
            v-if="ready && store.deck && isOwner"
            v-model="aiOpen"
            :deck="{
                id: store.deck.id,
                sourceLanguage: store.deck.sourceLanguage,
                targetLanguage: store.deck.targetLanguage,
            }"
            @done="onAiDone"
        />
        <!-- H1: only after a user's very first deck, offer one short first round. -->
        <UiModal
            v-model="firstRoundOpen"
            size="sm"
            @update:model-value="!$event && closeFirstRound()"
        >
            <div class="flex flex-col items-center gap-4 text-center">
                <SharedMimi mood="good" :size="96" />
                <h2 class="font-display text-h2 text-cream">{{ t('deck.readyTitle') }}</h2>
                <p class="text-body text-cream-dim">
                    {{ t('deck.firstRoundBody').replace('{n}', String(FIRST_ROUND)) }}
                </p>
                <UiButton variant="primary" class="w-full" @click="startFirstRound">
                    {{ t('deck.learnFirst').replace('{n}', String(FIRST_ROUND)) }}
                </UiButton>
                <UiButton variant="ghost" class="w-full" @click="closeFirstRound">
                    {{ t('deck.later') }}
                </UiButton>
            </div>
        </UiModal>
    </section>
</template>

<script setup lang="ts">
import {
    ArrowLeft,
    MoreVertical,
    Pencil,
    Trash2,
    Sparkles,
    Share2,
    BookCopy,
    MessageCircle,
} from 'lucide-vue-next';
import { useDecks, useCards, useSrsStore, useToast, useT, useApiError } from '#imports';
import { isAuthExpiry } from '@/composables/useToast';
import { swatchFor } from '@/utils/coverSwatches';
import { displayLangCode, subjectLabel } from '@/utils/subjects';
import { copyDeck } from '@/api/discover';
import { useAuthStore } from '@/stores/auth';
import { useAnalytics } from '@/composables/useAnalytics';
import type { Card, DeckStats } from '@/types/deck';

definePageMeta({ layout: 'default' });

const route = useRoute();
const id = computed(() => String(route.params.id));

const { store, fetchOne, fetchList, remove } = useDecks();
const { updateCard, deleteCard } = useCards();
const srs = useSrsStore();
const toast = useToast();
const { t } = useT();
const { apiErrorText } = useApiError();
const auth = useAuthStore();
const analytics = useAnalytics();

// The deck page serves two roles. When you own the deck you get the full
// authoring UI (edit/add/delete). When you open a *public* deck owned by someone
// else (e.g. via a shared link), `GET /decks/:id` still returns it with
// `isOwner: false` and viewer-scoped stats, so we render a read-only view:
// study/practice (in place) + copy-to-library, but no editing. The server's
// `isOwner` is authoritative; fall back to an ownerId check for older responses.
const isOwner = computed(
    () =>
        store.deck?.isOwner ??
        (!!store.deck && !!auth.currentUser && store.deck.ownerId === auth.currentUser.id),
);

useSeo({ title: t('seo.deckDetailTitle'), description: t('seo.appDesc'), noindex: true });

// Only treat the loaded deck as renderable when it matches the current route —
// guards against a stale/previous deck flashing for the new URL.
const ready = computed(() => !!store.deck && store.deck.id === id.value);

// A real 404 means the deck is missing or you don't own it. Anything else
// (auth/network) shouldn't masquerade as "deck deleted" — offer a retry instead.
const loadError = computed(() => fetchOne.error.value);
const isNotFound = computed(() => {
    const code = loadError.value?.code;
    return code === 'NOT_FOUND' || code === 'DECK_NOT_FOUND';
});

const confirmOpen = ref(false);
const aiOpen = ref(false);

const onAiDone = () => fetchOne.execute(id.value);

const editOpen = ref(false);
const editCardId = ref<string | null>(null);
// For the "already in deck" badge in CardTermSuggestInput — excludes the
// card currently being edited, so the edit modal doesn't flag the card's
// own existing word as a duplicate of itself.
const existingWords = computed(() =>
    (store.deck?.cards ?? []).filter((c) => c.id !== editCardId.value).map((c) => c.word),
);

const editWord = ref('');
const editDefinition = ref('');
const editPhonetic = ref('');
const cardConfirmOpen = ref(false);
const pendingCardId = ref<string | null>(null);

const openEdit = (cardId: string) => {
    const c = store.deck?.cards.find((x) => x.id === cardId);
    if (!c) return;
    editCardId.value = cardId;
    editWord.value = c.word;
    editDefinition.value = c.definition;
    editPhonetic.value = c.phonetic ?? '';
    editOpen.value = true;
};

const saveEdit = async () => {
    if (!editCardId.value) return;
    await updateCard.execute(id.value, editCardId.value, {
        word: editWord.value.trim(),
        definition: editDefinition.value.trim(),
        phonetic: editPhonetic.value.trim() || null,
    });
    if (updateCard.error.value) {
        if (!isAuthExpiry(updateCard.error.value.code)) {
            toast.error(apiErrorText(updateCard.error.value));
        }
        return;
    }
    editOpen.value = false;
    toast.success(t('card.updated'));
    await fetchOne.execute(id.value);
};

const askDeleteCard = (cardId: string) => {
    pendingCardId.value = cardId;
    cardConfirmOpen.value = true;
};

const confirmDeleteCard = async () => {
    if (!pendingCardId.value) return;
    await deleteCard.execute(id.value, pendingCardId.value);
    if (deleteCard.error.value) {
        if (!isAuthExpiry(deleteCard.error.value.code)) {
            toast.error(apiErrorText(deleteCard.error.value));
        }
    } else {
        toast.success(t('card.deleted'));
        await fetchOne.execute(id.value);
    }
    cardConfirmOpen.value = false;
    pendingCardId.value = null;
};

const EMPTY_STATS: DeckStats = {
    total: 0,
    mastered: 0,
    learning: 0,
    new: 0,
    due: 0,
    masteredPct: 0,
};

const swatch = computed(() => store.deck?.coverColor ?? swatchFor(id.value));
const deckStat = computed(() => store.deck?.stats ?? EMPTY_STATS);
const FIRST_ROUND = 5;
const FIRST_ROUND_SEEN = 'mnemio_first_round_offered';
const firstRoundOpen = ref(false);
// Only a learner's very first deck: someone with other decks (a tutor making a
// 7th deck for a student) or any study history never sees it, and it shows once.
const maybeOfferFirstRound = async () => {
    if (route.query.created !== '1' || localStorage.getItem(FIRST_ROUND_SEEN)) return;
    if (!store.deck?.cards.length) return;
    await Promise.all([fetchList.execute({ force: true }), srs.fetchAll().catch(() => {})]);
    const firstDeck = store.total <= 1;
    const neverStudied = Object.keys(srs.progress).length === 0;
    if (firstDeck && neverStudied) {
        firstRoundOpen.value = true;
        localStorage.setItem(FIRST_ROUND_SEEN, '1');
        analytics.track('first_round_offer_shown', { deck_id: id.value });
    }
};
const closeFirstRound = () => {
    firstRoundOpen.value = false;
    navigateTo({ query: {} }, { replace: true });
};
const startFirstRound = () => {
    analytics.track('first_round_offer_clicked', {
        deck_id: id.value,
        card_count: store.deck?.cards.length ?? 0,
    });
    return navigateTo(`/study/${id.value}/flashcard?mode=srs&first=${FIRST_ROUND}`);
};
const eyebrow = computed(() => (store.deck ? subjectLabel(t, store.deck.subject) : ''));
// Spells out the language pair the "XX → YY" line compresses.
const langHint = computed(() => {
    const d = store.deck;
    if (!d) {
        return '';
    }
    return t('deck.langHint')
        .replace('{words}', displayLangCode(d.targetLanguage))
        .replace('{definitions}', displayLangCode(d.sourceLanguage));
});
const coachTip = computed(() => {
    if (!store.deck?.cards.length) {
        return t('deck.coachEmpty');
    }
    if (deckStat.value.due > 0) {
        return t('deck.coachReview', deckStat.value.due);
    }
    return t('deck.coachStudy', store.deck.cards.length);
});

const breakdownSegments = computed(() => [
    { label: t('deck.statMastered'), count: deckStat.value.mastered, color: 'bg-lavender' },
    { label: t('deck.statLearning'), count: deckStat.value.learning, color: 'bg-brand' },
    { label: t('deck.statNew'), count: deckStat.value.new, color: 'bg-brand-muted' },
]);

const search = ref('');
const filter = ref('all');
// Stats row doubles as the legend: each chip filters the list and shows its dot colour.
const statChips = computed(() => [
    { key: 'all', label: t('deck.statTotal'), count: store.deck?.cards.length ?? 0, dot: '' },
    {
        key: 'mastered',
        label: t('deck.statMastered'),
        count: deckStat.value.mastered,
        dot: 'bg-lavender',
    },
    {
        key: 'learning',
        label: t('deck.statLearning'),
        count: deckStat.value.learning,
        dot: 'bg-brand',
    },
    {
        key: 'new',
        label: t('deck.statNew'),
        count: deckStat.value.new,
        dot: 'border border-brand-muted',
    },
]);
const CARD_PAGE = 50;
const visibleCardCount = ref(CARD_PAGE);
const isDue = (card: Card): boolean => {
    const p = srs.progress[card.id];
    return !!p && new Date(p.nextReviewAt).getTime() <= Date.now();
};

const filteredCards = computed(() => {
    const cards = store.deck?.cards ?? [];
    const q = search.value.trim().toLowerCase();
    return cards.filter((card) => {
        if (q) {
            const haystack = `${card.word} ${card.definition} ${card.phonetic ?? ''}`.toLowerCase();
            if (!haystack.includes(q)) {
                return false;
            }
        }
        switch (filter.value) {
            case 'new':
                return cardState(card) === 'new';
            case 'mastered':
            case 'learning':
                return cardState(card) === filter.value;
            case 'due':
                return isDue(card);
            default:
                return true;
        }
    });
});

// Reset visible window when filter or search changes.
watch([search, filter], () => {
    visibleCardCount.value = CARD_PAGE;
});

const visibleCards = computed(() => filteredCards.value.slice(0, visibleCardCount.value));

const menuItems = computed(() => [
    { key: 'edit', label: t('deck.edit'), icon: Pencil },
    { key: 'delete', label: t('deck.delete'), icon: Trash2, danger: true },
]);

const onShare = async () => {
    const url = `${window.location.origin}/decks/${id.value}`;
    try {
        await navigator.clipboard.writeText(url);
        toast.success(t('deck.linkCopied'));
        return;
    } catch {
        // Clipboard API unavailable (older browser / insecure context) — fall back.
    }
    try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        toast.success(t('deck.linkCopied'));
    } catch {
        toast.error(t('deck.linkCopyError'));
    }
};

const cardState = (card: Card): 'mastered' | 'learning' | 'new' => {
    const p = srs.progress[card.id];
    if (!p) return 'new';
    return p.repetitions >= 3 ? 'mastered' : 'learning';
};

const onMenuSelect = (key: string) => {
    if (key === 'edit') {
        navigateTo(`/decks/${id.value}/edit`);
    } else if (key === 'delete') {
        confirmOpen.value = true;
    }
};

const onConfirmDelete = async () => {
    await remove.execute(id.value);
    if (remove.error.value) {
        if (!isAuthExpiry(remove.error.value.code)) {
            toast.error(apiErrorText(remove.error.value));
        }
    } else {
        toast.success(t('deck.deleted'));
        await navigateTo('/decks');
    }
    confirmOpen.value = false;
};

const loading = ref(true);

const load = async () => {
    loading.value = true;
    // `GET /decks/:id` returns the deck for any authed user when it's public
    // (with `isOwner`), or 404s when it's private and not yours — the empty
    // state surfaces that with a retry; no toast needed.
    await fetchOne.execute(id.value);
    // SRS enriches card state chips; it should not block first paint of the deck.
    srs.fetchAll().catch(() => {});
    loading.value = false;
    void maybeOfferFirstRound();
};

const onCopy = async () => {
    if (!auth.isAuthenticated) {
        await navigateTo(`/login?next=${encodeURIComponent(`/decks/${id.value}`)}`);
        return;
    }
    try {
        const copy = await copyDeck(id.value);
        analytics.track('deck_copied_from_discover', {
            deck_id: id.value,
            viewer_authenticated: true,
            entry_point: 'deck_detail',
        });
        toast.success(t('discover.copied'));
        await navigateTo(`/decks/${copy.id}`);
    } catch {
        toast.error(t('discover.copyError'));
    }
};

watch(id, load, { immediate: true });

onBeforeUnmount(() => {
    store.deck = null;
});
</script>
