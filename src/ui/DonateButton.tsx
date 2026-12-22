// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { PAYPAL_DONATION_URL } from '../config';
import { openExternal } from '../platform/updates';
import { useApp } from './app-state';

/** A short "Donate" button for the notices: it opens the PayPal page outside the app; nothing is contacted before the click. */
export function DonateButton() {
  const { t } = useApp();
  if (!PAYPAL_DONATION_URL) return null;
  return <button type="button" data-donate="true" onClick={() => openExternal(PAYPAL_DONATION_URL)}>{t('donate')}</button>;
}
