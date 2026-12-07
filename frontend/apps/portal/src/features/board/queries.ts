import { type PortalAction, unwrap } from '@mondays/api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../../lib/api'

/**
 * The orders board, asked for every 5 seconds, also while the tab is in the
 * background (the tablet may be showing another screen, or the stock page).
 */
export function useBoard(slug: string) {
  return useQuery({
    queryKey: ['board', slug],
    queryFn: async ({ signal }) => {
      const board = unwrap(
        await api.GET('/api/v1/portal/stores/{slug}/board/', {
          params: { path: { slug } },
          signal,
        }),
      )
      // How far the device's clock is from the server's, for exact countdowns.
      return { ...board, clockOffset: Date.parse(board.server_time) - Date.now() }
    },
    refetchInterval: 5_000,
    refetchIntervalInBackground: true,
  })
}

export function useOrderAction(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      publicId,
      action,
      minutes,
      reason,
    }: {
      publicId: string
      action: PortalAction
      minutes?: number
      reason?: string
    }) =>
      unwrap(
        await api.POST('/api/v1/portal/orders/{public_id}/actions/{action}/', {
          params: { path: { public_id: publicId, action } },
          body: { minutes, reason },
        }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['board', slug] }),
  })
}

export function usePause(slug: string) {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['board', slug] })
  return {
    pause: useMutation({
      mutationFn: async (minutes: number | null) =>
        unwrap(
          await api.POST('/api/v1/portal/stores/{slug}/pause/', {
            params: { path: { slug } },
            body: { minutes },
          }),
        ),
      onSuccess: refresh,
    }),
    resume: useMutation({
      mutationFn: async () =>
        unwrap(
          await api.POST('/api/v1/portal/stores/{slug}/resume/', { params: { path: { slug } } }),
        ),
      onSuccess: refresh,
    }),
  }
}

export type FulfilmentKind = 'pickup' | 'delivery'

/** Open or close pickup or delivery. It stays that way until changed again. */
export function useFulfilment(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ kind, open }: { kind: FulfilmentKind; open: boolean }) =>
      unwrap(
        await api.POST('/api/v1/portal/stores/{slug}/fulfilment/', {
          params: { path: { slug } },
          body: { [kind]: open },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['board', slug] }),
  })
}

/** Accept new orders automatically with the default time, or stop. */
export function useAutoAccept(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (enabled: boolean) =>
      unwrap(
        await api.POST('/api/v1/portal/stores/{slug}/auto-accept/', {
          params: { path: { slug } },
          body: { enabled },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['board', slug] }),
  })
}
