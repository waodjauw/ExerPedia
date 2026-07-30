import { createRouter, createWebHashHistory, type RouteLocationNormalizedLoaded } from 'vue-router'
import { i18n } from '@/i18n'

const titleKeys: Record<string, string> = {
  home: 'meta.home',
  explore: 'meta.explore',
  'exercise-detail': 'meta.detail',
  'not-found': 'meta.notFound',
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
    { path: '/explore', name: 'explore', component: () => import('@/views/ExploreView.vue') },
    {
      path: '/exercise/:id',
      name: 'exercise-detail',
      component: () => import('@/views/ExerciseDetailView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.name === 'explore' && from.name === 'exercise-detail') return false
    return { top: 0 }
  },
})

export function updateDocumentTitle(
  route: RouteLocationNormalizedLoaded = router.currentRoute.value,
) {
  const key = titleKeys[String(route.name)] ?? 'meta.notFound'
  document.title = `ExerPedia — ${i18n.global.t(key)}`
}

router.afterEach(updateDocumentTitle)

export default router
