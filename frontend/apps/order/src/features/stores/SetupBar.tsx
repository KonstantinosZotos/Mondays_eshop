import type { Store } from '@mondays/api'
import { Dialog } from 'radix-ui'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type Fulfilment, useOrderSetup } from './orderSetup'
import { StoreSelector } from './StoreSelector'

/**
 * Above the menu: "Delivery to Ermou 10 · Change" or "Pickup from this store".
 * Visitors who arrive by a shared link haven't chosen yet, so they're asked.
 */
export function SetupBar({ store }: { store: Store }) {
  const { t } = useTranslation()
  const setup = useOrderSetup()
  const [dialogTab, setDialogTab] = useState<Fulfilment | null>(null)
  const chosenHere = setup.storeSlug === store.slug

  const button = 'font-semibold text-brand-700 underline'
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-stone-200">
      {chosenHere ? (
        <>
          <span>
            {setup.fulfilment === 'delivery'
              ? t('setup.deliveryTo', { address: setup.address?.label })
              : t('setup.pickupFromHere')}
          </span>
          <button type="button" className={button} onClick={() => setDialogTab(setup.fulfilment)}>
            {t('stores.change')}
          </button>
        </>
      ) : (
        <>
          <span className="font-semibold">{t('setup.title')}</span>
          <button type="button" className={button} onClick={() => setDialogTab('delivery')}>
            {t('setup.delivery')}
          </button>
          {store.offers_pickup && (
            <button
              type="button"
              className={button}
              onClick={() => setup.choose({ fulfilment: 'pickup', storeSlug: store.slug })}
            >
              {t('setup.pickupHere')}
            </button>
          )}
        </>
      )}

      <Dialog.Root open={dialogTab !== null} onOpenChange={(open) => !open && setDialogTab(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-black/40" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-40 max-h-[92dvh] overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <Dialog.Title className="text-lg font-bold">{t('setup.title')}</Dialog.Title>
              <Dialog.Close
                aria-label={t('menu.close')}
                className="grid size-9 place-items-center rounded-full bg-stone-100 text-xl text-stone-600"
              >
                ×
              </Dialog.Close>
            </div>
            {dialogTab && (
              <StoreSelector initialTab={dialogTab} onChosen={() => setDialogTab(null)} />
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
