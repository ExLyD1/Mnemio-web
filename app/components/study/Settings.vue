<template>
    <UiPopover align="right">
        <template #trigger="{ toggle }">
            <button
                type="button"
                :aria-label="t('study.settings')"
                :disabled="disabled"
                class="grid size-9 place-items-center rounded-full border border-line-strong text-brand-muted transition-colors hover:text-cream disabled:opacity-50"
                @click="toggle"
            >
                <Settings2 class="size-4" />
            </button>
        </template>
        <div class="flex w-72 flex-col gap-4 p-3 text-small text-cream">
            <label class="flex items-center justify-between gap-3">
                {{ t('study.shuffleBtn') }}
                <UiToggle :model-value="shuffle" @update:model-value="emit('toggle-shuffle')" />
            </label>
            <label v-if="track !== undefined" class="flex items-center justify-between gap-3">
                {{ t('study.trackProgress') }}
                <UiToggle :model-value="track" @update:model-value="emit('update:track', $event)" />
            </label>
            <div class="flex flex-col gap-2">
                <span>{{ t('study.frontSide') }}</span>
                <UiSegmentedControl
                    :model-value="front.side.value"
                    :options="frontOptions"
                    :fluid="true"
                    @update:model-value="changeFront"
                />
            </div>
            <div v-if="roundSizeShown" class="flex flex-col gap-2">
                <span>{{ t('study.newPerRound') }}</span>
                <UiSegmentedControl
                    :model-value="String(round.size.value)"
                    :options="roundOptions"
                    :fluid="true"
                    @update:model-value="changeRound"
                />
                <span class="text-cream-faint">{{ t('study.newPerRoundHint') }}</span>
            </div>
        </div>
    </UiPopover>
</template>

<script setup lang="ts">
import { Settings2 } from 'lucide-vue-next';
import {
    ROUND_SIZES,
    useFrontSide,
    useRoundSize,
    type FrontSetting,
} from '@/composables/usePracticePreferences';

withDefaults(
    defineProps<{
        shuffle: boolean;
        /** Know mode only; leave undefined to hide. */
        track?: boolean;
        roundSizeShown: boolean;
        disabled?: boolean;
    }>(),
    { track: undefined, disabled: false },
);
const emit = defineEmits<{ 'toggle-shuffle': []; 'update:track': [value: boolean] }>();

const { t } = useT();
const analytics = useAnalytics();
const front = useFrontSide();
const round = useRoundSize();
const frontOptions = computed(() => [
    { value: 'term', label: t('study.frontSideTerm') },
    { value: 'definition', label: t('study.frontSideDefinition') },
    { value: 'random', label: t('study.frontSideRandom') },
]);
const roundOptions = ROUND_SIZES.map((n) => ({ value: String(n), label: String(n) }));
const changeFront = (value: string) => {
    const side: FrontSetting = value === 'definition' || value === 'random' ? value : 'term';
    front.set(side);
    analytics.track('study_front_side_changed', { front_side: side });
};
const changeRound = (value: string) => {
    const size = ROUND_SIZES.find((n) => String(n) === value);
    if (size) round.set(size);
};
</script>
