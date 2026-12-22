// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { PAYPAL_DONATION_URL } from '../config';
import paypalLogo from '../assets/paypal.svg';
import { isTauriApp, openExternal } from '../platform/updates';
import { useApp } from './app-state';

/** The voluntary donation: the PayPal logo and the text, as in the other projects of the author. */
export function PaypalButton() {
  const { t } = useApp();
  return (
    <a className="paypal-button" href={PAYPAL_DONATION_URL} target="_blank" rel="noopener noreferrer" onClick={(e) => { if (isTauriApp()) { e.preventDefault(); openExternal(PAYPAL_DONATION_URL); } }}>
      <img src={paypalLogo} alt="PayPal" width="64" height="16" />
      <span>{t('infoDonate')}</span>
    </a>
  );
}
