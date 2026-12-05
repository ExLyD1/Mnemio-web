<template>
    <div class="w-full max-w-3xl">
        <div
            class="fc relative mx-auto w-full cursor-pointer outline-none"
            :class="{ flipped: revealed }"
            role="button"
            tabindex="0"
            :aria-label="revealed ? t('study.showFront') : t('study.revealAnswer')"
            @click="$emit('flip')"
            @keydown.enter.prevent="$emit('flip')"
        >
            <!-- The unrevealed face is `card-dark`, which is a LIGHT lavender
                 gradient in light mode, so its ink stays on the cream ladder. -->
            <div
                class="face front absolute inset-0 rounded-[24px] border border-line-strong bg-plum-card p-6 shadow-flash-card sm:p-10"
            >
                <img
                    v-if="card.type === 'image' && card.imageUrl"
                    :src="mediaUrl(card.imageUrl)"
                    :alt="card.word"
                    class="max-h-48 max-w-full object-contain"
                />
                <p
                    class="fc-word w-full whitespace-pre-line break-words font-display text-cream"
                    :class="
                        frontText.length > 180
                            ? 'fc-long'
                            : frontText.length > 60
                              ? 'fc-medium'
                              : ''
                    "
                >
                    {{ frontText }}
                </p>
            </div>

            <!-- The revealed face is the plum card gradient in BOTH themes, so all
                 of its ink comes from the on-plum ladder (cream would be dark ink
                 on plum in light mode). Hairlines are on-plum too, not `line`. -->
            <div
                class="face back relative min-h-[260px] rounded-[24px] border border-on-plum/25 bg-card-plum p-5 text-on-plum shadow-flash-card sm:min-h-[340px] sm:p-8"
            >
                <!-- The back mirrors the front setting: the side shown first stays as the
                     big heading on the left, and the answer (with examples) fills the right. -->
                <div
                    class="back-grid grid h-full gap-4 sm:gap-x-6"
                    :class="emphasizeWord ? 'word-first' : 'meaning-first'"
                >
                    <div
                        class="area-word flex flex-col gap-2 text-left"
                        :class="emphasizeWord ? promptClass : answerClass"
                    >
                        <p v-if="!emphasizeWord" class="text-eyebrow uppercase text-on-plum-faint">
                            {{ t('card.word') }}
                        </p>
                        <div
                            class="flex flex-wrap items-baseline gap-2"
                            :class="emphasizeWord && reserveTopRight ? 'pr-28 sm:pr-0' : ''"
                        >
                            <p
                                class="whitespace-pre-line break-words font-display text-on-plum"
                                :class="
                                    card.word.length > 60
                                        ? 'text-base sm:text-lg'
                                        : emphasizeWord
                                          ? 'text-2xl sm:text-4xl'
                                          : 'text-xl sm:text-2xl'
                                "
                            >
                                {{ card.word }}
                            </p>
                            <SharedPill v-if="card.pos" tone="on-plum">
                                {{ card.pos }}
                            </SharedPill>
                        </div>
                        <p v-if="card.reading" class="break-words text-body text-on-plum-dim">
                            {{ card.reading }}
                        </p>
                        <button
                            v-if="card.audioUrl"
                            type="button"
                            @click.stop="playAudio"
                            class="inline-flex w-fit items-center gap-1.5 rounded-full border border-on-plum/25 px-3 py-1.5 text-small text-on-plum-dim transition-colors hover:border-on-plum/50 hover:text-on-plum"
                        >
                            <Volume2 class="size-4" /> {{ t('study.listen') }}
                        </button>
                    </div>
                    <div
                        class="area-meaning text-left"
                        :class="emphasizeWord ? answerClass : promptClass"
                    >
                        <p v-if="emphasizeWord" class="text-eyebrow uppercase text-on-plum-faint">
                            {{ t('study.meaning') }}
                        </p>
                        <p
                            class="whitespace-pre-line break-words text-on-plum"
                            :class="[
                                emphasizeWord ? 'mt-1' : '',
                                card.meaning.length > 300
                                    ? 'text-base'
                                    : emphasizeWord
                                      ? 'text-lg sm:text-xl'
                                      : card.meaning.length > 60
                                        ? 'font-display text-xl sm:text-2xl'
                                        : 'font-display text-2xl sm:text-4xl',
                            ]"
                        >
                            {{ card.meaning }}
                        </p>
                        <img
                            v-if="card.type !== 'image' && card.imageUrl"
                            :src="mediaUrl(card.imageUrl)"
                            :alt="card.word"
                            class="mt-3 max-h-56 max-w-full object-contain"
                        />
                    </div>
                    <div v-if="card.example" class="area-example text-left">
                        <p class="text-eyebrow uppercase text-on-plum-faint">
                            {{ t('study.inContext') }}
                        </p>
                        <p class="mt-1 italic text-on-plum-dim">{{ card.example }}</p>
                        <p class="mt-1 text-small text-on-plum-dim">
                            {{ card.exampleTranslation }}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Volume2 } from 'lucide-vue-next';
import { useT } from '@/composables/useT';
import { frontTextFor, type StudyCard } from '@/utils/studyCard';
import { mediaUrl } from '@/utils/media';
import { useFrontSide } from '@/composables/usePracticePreferences';

// reserveTopRight: the parent overlays a button in the card's top-right corner
// (the review page's "Tip" button) — keep the word / part-of-speech pill and
// the meaning column clear of it (QA (1) #1: the "noun" pill sat under it).
const props = defineProps<{ card: StudyCard; revealed: boolean; reserveTopRight?: boolean }>();
defineEmits<{ flip: [] }>();

const { t } = useT();
const { side: setting } = useFrontSide();
// 'random' flips a coin once per card (the card is re-mounted for each new one).
const coin = Math.random() < 0.5 ? 'term' : 'definition';
const side = computed(() => (setting.value === 'random' ? coin : setting.value));
const frontText = computed(() => frontTextFor(props.card, side.value));
// The back face makes the side NOT shown on the front the big heading, so the
// reveal surfaces the answer instead of repeating the prompt in a bigger font.
const emphasizeWord = computed(() => side.value === 'term');
// Left column: the prompt, split from the answer by a hairline. On mobile a long
// meaning drops below the Tip button instead of being squeezed beside it.
const promptClass = computed(() => [
    'sm:border-r sm:border-on-plum/20 sm:pr-6',
    !emphasizeWord.value && props.reserveTopRight ? 'pt-10 sm:pt-0' : '',
]);
// Right column: the answer; drops below the Tip button on desktop.
const answerClass = computed(() => (props.reserveTopRight ? 'sm:pt-9' : ''));
const toast = useToast();
let audio: HTMLAudioElement | null = null;
const playAudio = async () => {
    const url = mediaUrl(props.card.audioUrl);
    if (!url) return;
    audio?.pause();
    audio = new Audio(url);
    try {
        await audio.play();
    } catch {
        toast.error(t('practice.audioFailed'));
    }
};
watch(
    () => props.card.id,
    () => {
        audio?.pause();
        audio = null;
    },
);
onBeforeUnmount(() => audio?.pause());
</script>

<style scoped>
/* Mobile: prompt, answer, example stacked. Desktop: prompt on the left (both
   rows), answer then example on the right. Which block is the prompt follows
   the front-side setting (.word-first / .meaning-first). */
.back-grid {
    grid-template-areas: 'prompt' 'answer' 'example';
    grid-template-rows: auto auto 1fr;
}
@media (min-width: 640px) {
    .back-grid {
        grid-template-columns: 42% 1fr;
        grid-template-rows: auto 1fr;
        grid-template-areas: 'prompt answer' 'prompt example';
    }
}
.word-first .area-word,
.meaning-first .area-meaning {
    grid-area: prompt;
}
.word-first .area-meaning,
.meaning-first .area-word {
    grid-area: answer;
}
.area-example {
    grid-area: example;
}
.face {
    display: flex;
    flex-direction: column;
    grid-area: 1 / 1;
}
.fc {
    display: grid;
}
/*
 * The back is the in-flow height driver (position: relative) so the card grows
 * to fit its content and never clips on small screens. The front is the absolute
 * overlay that fades out as the back's gradient mask sweeps in.
 */
.front {
    position: relative;
    inset: auto;
    align-items: center;
    justify-content: center;
    gap: 18px;
    text-align: center;
    /* Front softly dissolves out as the back sweeps in. */
    transition: opacity 0.45s ease 0.1s;
}
.fc.flipped .front {
    opacity: 0;
}

/*
 * The back is unveiled by a soft diagonal gradient mask that sweeps across the
 * card — replacing the old 3D flip with a smooth gradient reveal. The opaque
 * band of the mask slides in from the right; its gentle edge is the "gradient".
 *
 * `#000` here is a MASK channel, not ink — it means "fully opaque" and is
 * theme-independent by definition. Deliberately not tokenised.
 */
.back {
    -webkit-mask-image: linear-gradient(115deg, #000 0 38%, transparent 62% 100%);
    mask-image: linear-gradient(115deg, #000 0 38%, transparent 62% 100%);
    -webkit-mask-size: 300% 100%;
    mask-size: 300% 100%;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-position: 110% 0;
    mask-position: 110% 0;
    transition:
        -webkit-mask-position 0.6s cubic-bezier(0.2, 0.8, 0.2, 1),
        mask-position 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.fc.flipped .back {
    -webkit-mask-position: 0 0;
    mask-position: 0 0;
}
.fc-word {
    font-size: clamp(26px, 6vw, 64px);
    line-height: 1.05;
    overflow-wrap: anywhere;
    hyphens: auto;
}
.fc-medium {
    font-size: clamp(22px, 4vw, 36px);
    line-height: 1.2;
}
.fc-long {
    font-size: clamp(16px, 2.5vw, 22px);
    line-height: 1.35;
}
.front {
    min-width: 0;
}
.back {
    overflow-wrap: anywhere;
    min-width: 0;
    pointer-events: none;
}
.fc.flipped .back {
    pointer-events: auto;
}
.fc.flipped .front {
    pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
    /* No sweep — fall back to a plain cross-fade. */
    .front {
        transition: opacity 0.2s ease;
    }
    .back {
        -webkit-mask-image: none;
        mask-image: none;
        opacity: 0;
        transition: opacity 0.2s ease;
    }
    .fc.flipped .back {
        opacity: 1;
    }
}
</style>
