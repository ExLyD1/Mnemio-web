<template>
    <aside class="flex h-full min-h-0 flex-col gap-1">
        <!-- A quiet row, same size as the history rows below it. -->
        <button
            type="button"
            class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm font-medium leading-5 text-cream transition-colors hover:bg-bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-bright"
            @click="$emit('new')"
        >
            <Plus class="size-4 shrink-0 text-brand-pale" /> {{ t('chat.newChat') }}
        </button>

        <p
            v-if="conversations.length"
            class="mt-3 px-2.5 pb-1 text-small font-medium text-brand-muted"
        >
            {{ t('chat.recent') }}
        </p>

        <!-- -mx/px: hover pills aren't clipped by the scrollbar edge. -->
        <div class="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            <div v-if="loading && !conversations.length" class="flex justify-center py-6">
                <UiSpinner size="sm" />
            </div>

            <p v-else-if="!conversations.length" class="px-2.5 py-2 text-sm text-brand-muted">
                {{ t('chat.noChats') }}
            </p>

            <ul v-else class="flex flex-col gap-px">
                <li v-for="c in conversations" :key="c.id" class="group relative">
                    <!-- Same height as a row (border + py-[5px] = py-1.5), so nothing jumps. -->
                    <input
                        v-if="editingId === c.id"
                        ref="editInput"
                        v-model="editTitle"
                        class="w-full rounded-lg border border-brand-pale/40 bg-bg-well px-2.5 py-[5px] text-sm leading-5 text-cream outline-none focus:border-brand-bright"
                        @keydown.enter="commitRename"
                        @keydown.esc="cancelRename"
                        @blur="commitRename"
                    />
                    <template v-else>
                        <!-- The menu button overlays the row's right edge; the title
                         only makes room for it (pr-8) while it's visible. -->
                        <button
                            type="button"
                            class="block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-sm leading-5 transition-colors group-focus-within:pr-8 group-hover:pr-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-bright"
                            :class="
                                c.id === activeId
                                    ? 'bg-purple/15 pr-8 font-medium text-cream'
                                    : 'text-brand-pale group-hover:bg-bg-muted group-hover:text-cream'
                            "
                            :title="displayTitle(c)"
                            :aria-current="c.id === activeId ? 'page' : undefined"
                            @click="$emit('select', c.id)"
                        >
                            {{ displayTitle(c) }}
                        </button>

                        <div class="absolute inset-y-0 right-1 flex items-center">
                            <UiPopover align="right">
                                <template #trigger="{ toggle }">
                                    <button
                                        type="button"
                                        class="flex rounded-md p-1 text-brand-muted opacity-0 transition-opacity hover:text-cream group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
                                        :class="{ 'opacity-100': c.id === activeId }"
                                        :aria-label="
                                            t('chat.menuFor').replace('{title}', displayTitle(c))
                                        "
                                        @click="toggle"
                                    >
                                        <MoreVertical class="size-4" />
                                    </button>
                                </template>
                                <template #default="{ close }">
                                    <button
                                        type="button"
                                        class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-body text-brand-pale transition-colors hover:bg-brand/20"
                                        @click="startRename(c, close)"
                                    >
                                        <Pencil class="size-4" /> {{ t('chat.rename') }}
                                    </button>
                                    <button
                                        type="button"
                                        class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-body text-error transition-colors hover:bg-error/10"
                                        @click="onDelete(c, close)"
                                    >
                                        <Trash2 class="size-4" /> {{ t('chat.delete') }}
                                    </button>
                                </template>
                            </UiPopover>
                        </div>
                    </template>
                </li>
            </ul>

            <!-- Older conversations were simply unreachable: the list stopped at
             one page and nothing loaded the rest. -->
            <div v-if="hasMore" ref="sentinel" class="py-3 text-center">
                <UiSpinner v-if="loadingMore" size="sm" />
                <button
                    v-else
                    type="button"
                    class="text-small text-brand-muted transition-colors hover:text-cream"
                    @click="$emit('loadMore')"
                >
                    {{ t('chat.loadMore') }}
                </button>
            </div>
        </div>

        <UiConfirmDialog
            v-model="confirmOpen"
            :title="t('chat.deleteTitle')"
            :message="t('chat.deleteConfirm')"
            :confirm-label="t('chat.delete')"
            destructive
            @confirm="confirmDelete"
        />
    </aside>
</template>

<script setup lang="ts">
import { Plus, MoreVertical, Pencil, Trash2 } from 'lucide-vue-next';
import { useT } from '@/composables/useT';
import type { Conversation } from '@/api/chat';

const props = defineProps<{
    conversations: Conversation[];
    activeId: string | null;
    loading?: boolean;
    loadingMore?: boolean;
    hasMore?: boolean;
}>();

const emit = defineEmits<{
    new: [];
    select: [id: string];
    rename: [id: string, title: string];
    delete: [id: string];
    loadMore: [];
}>();

const { t } = useT();
const displayTitle = (c: Conversation) => (c.title === 'New chat' ? t('chat.newChat') : c.title);

const editingId = ref<string | null>(null);
const editTitle = ref('');
const editInput = ref<HTMLInputElement[] | HTMLInputElement | null>(null);

const startRename = async (c: Conversation, close: () => void) => {
    close();
    editingId.value = c.id;
    editTitle.value = c.title;
    await nextTick();
    const el = Array.isArray(editInput.value) ? editInput.value[0] : editInput.value;
    el?.focus();
    el?.select();
};

const commitRename = () => {
    if (!editingId.value) {
        return;
    }
    const id = editingId.value;
    const title = editTitle.value.trim();
    const current = props.conversations.find((c) => c.id === id);
    editingId.value = null;
    if (title && current && title !== current.title) {
        emit('rename', id, title);
    }
};

const cancelRename = () => {
    editingId.value = null;
};

// The app's own dialog, matching deck deletion. window.confirm blocks the page
// and reads as a browser warning rather than part of the product.
const confirmOpen = ref(false);
const pendingDelete = ref<string | null>(null);

const onDelete = (c: Conversation, close: () => void) => {
    close();
    pendingDelete.value = c.id;
    confirmOpen.value = true;
};

const confirmDelete = () => {
    const id = pendingDelete.value;
    confirmOpen.value = false;
    pendingDelete.value = null;
    if (id) {
        emit('delete', id);
    }
};

// Auto-load the next page when the sentinel scrolls into view; the button
// stays as the fallback (and for keyboard users).
const sentinel = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;

const observe = () => {
    observer?.disconnect();
    if (!sentinel.value || typeof IntersectionObserver === 'undefined') {
        return;
    }
    observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting) && !props.loadingMore) {
            emit('loadMore');
        }
    });
    observer.observe(sentinel.value);
};

watch(sentinel, observe);
onMounted(observe);
onBeforeUnmount(() => observer?.disconnect());
</script>
