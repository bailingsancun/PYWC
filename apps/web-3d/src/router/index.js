import { createRouter, createWebHistory } from 'vue-router'
import { isKnownHall } from '../features/halls/hallRegistry'

const GalleryExperience = () => import('../features/gallery/GalleryExperience.vue')
const HallExperience = () => import('../features/halls/HallExperience.vue')

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      redirect: '/gallery'
    },
    {
      path: '/gallery',
      name: 'gallery',
      component: GalleryExperience
    },
    {
      path: '/halls/:hallId',
      name: 'hall',
      component: HallExperience,
      beforeEnter: (to) => {
        return isKnownHall(to.params.hallId) ? true : { name: 'gallery' }
      }
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/gallery'
    }
  ],
  scrollBehavior() {
    return { top: 0, left: 0 }
  }
})
