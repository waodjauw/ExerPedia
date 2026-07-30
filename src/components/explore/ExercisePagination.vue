<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { getPageTokens } from '@/utils/catalog'

const props = defineProps<{ current: number; total: number }>()
const emit = defineEmits<{ select: [page: number] }>()
const { t } = useI18n()
const tokens = computed(() => getPageTokens(props.current, props.total))
</script>

<template>
  <nav v-if="total > 1" class="pagination" :aria-label="t('pagination.label')">
    <button
      type="button"
      :disabled="current <= 1"
      :aria-label="t('pagination.previous')"
      @click="emit('select', current - 1)"
    >
      <span aria-hidden="true">←</span
      ><span class="pagination__word">{{ t('pagination.previous') }}</span>
    </button>
    <template v-for="token in tokens" :key="token">
      <span v-if="typeof token === 'string'" class="pagination__ellipsis" aria-hidden="true"
        >…</span
      >
      <button
        v-else
        type="button"
        :class="{ active: token === current }"
        :aria-current="token === current ? 'page' : undefined"
        :aria-label="
          token === current
            ? t('pagination.currentPage', { page: token })
            : t('pagination.page', { page: token })
        "
        @click="emit('select', token)"
      >
        {{ token }}
      </button>
    </template>
    <button
      type="button"
      :disabled="current >= total"
      :aria-label="t('pagination.next')"
      @click="emit('select', current + 1)"
    >
      <span class="pagination__word">{{ t('pagination.next') }}</span
      ><span aria-hidden="true">→</span>
    </button>
  </nav>
</template>

<style scoped lang="scss">
.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 48px;
}
.pagination button,
.pagination__ellipsis {
  min-width: 44px;
  min-height: 44px;
  display: inline-grid;
  place-items: center;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text-muted);
  font-size: 12px;
}
.pagination button {
  grid-auto-flow: column;
  gap: 8px;
  padding-inline: 14px;
  cursor: pointer;
}
.pagination button:hover:not(:disabled) {
  border-color: var(--color-border-strong);
  color: var(--color-text);
}
.pagination button.active {
  border-color: var(--color-text);
  background: var(--color-text);
  color: var(--color-bg);
  font-weight: 700;
}
.pagination button:disabled {
  cursor: not-allowed;
  opacity: 0.35;
}
.pagination__ellipsis {
  border-color: transparent;
}
@media (max-width: 820px) {
  .pagination__word {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
  }
}
</style>
