import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api, problemMessage } from '../../api/request'
import { hasInternalPermission, useAuth } from '../../auth/AuthContext'
import { useInternalNoIndex } from '../../hooks/useInternalNoIndex'

export type Visibility = 'public' | 'internal'

export function useArchiveVisibility(): Visibility {
  const { user } = useAuth()
  const internalPreview = import.meta.env.VITE_CONTENT_ACCESS_MODE === 'internal_preview'
  const visibility: Visibility = internalPreview || hasInternalPermission(user) ? 'internal' : 'public'
  useInternalNoIndex(visibility === 'internal')
  return visibility
}

export function useDiscovery(visibility: Visibility) {
  return useQuery({
    queryKey: ['content-discovery', visibility],
    queryFn: async () => {
      const { data, error } = await api.GET('/content-discovery', { params: { query: { visibility } } })
      if (!data) throw new Error(problemMessage(error, '无法载入探索总览'))
      return data
    },
  })
}

export type EntityQuery = {
  type?: 'place' | 'tradition' | 'person' | 'organization' | 'play' | 'play_version' | 'cultural_character' | 'cultural_object' | 'craft_process' | 'historical_event' | 'heritage_project' | 'cultural_event'
  q?: string
  page?: number
  pageSize?: number
  sort?: 'name' | 'name-desc' | 'oldest' | 'newest'
  placeCode?: string
  traditionCode?: string
  periodCode?: string
}

export function useEntities(query: EntityQuery, visibility: Visibility) {
  return useQuery({
    queryKey: ['cultural-entities', visibility, query],
    queryFn: async () => {
      const { data, error } = await api.GET('/cultural-entities', {
        params: { query: { ...query, visibility } },
      })
      if (!data) throw new Error(problemMessage(error, '无法载入文化档案'))
      return data
    },
  })
}

export function useInfiniteEntities(query: Omit<EntityQuery, 'page'>, visibility: Visibility) {
  return useInfiniteQuery({
    queryKey: ['cultural-entities-infinite', visibility, query],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await api.GET('/cultural-entities', {
        params: { query: { ...query, page: pageParam, visibility } },
      })
      if (!data) throw new Error(problemMessage(error, '无法载入文化档案'))
      return data
    },
    getNextPageParam: (lastPage) => {
      const loaded = lastPage.page * lastPage.pageSize
      return loaded < lastPage.total ? lastPage.page + 1 : undefined
    },
  })
}

export function useEntity(entityId: string | undefined, visibility: Visibility) {
  return useQuery({
    queryKey: ['cultural-entity', entityId, visibility],
    enabled: Boolean(entityId),
    queryFn: async () => {
      if (!entityId) throw new Error('缺少档案标识')
      const { data, error } = await api.GET('/cultural-entities/{entityId}', {
        params: { path: { entityId }, query: { visibility } },
      })
      if (!data) throw new Error(problemMessage(error, '无法载入档案详情'))
      return data
    },
  })
}
